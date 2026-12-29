/**
 * Terrace sluice inclinometer, rotating balance beam, movable plumb-bob
 * counterweights, and sliding load-balancing mechanism.
 *
 * Controls:
 *   - Q / E (hold Shift for fine precision) : adjust beam torque/angle
 *   - Mouse drag on beam/dial or Wheel      : adjust beam angle directly
 *   - 1 / 2 + J / L or drag brass bobs      : slide plumb-bob counterweights
 *
 * Physics:
 *   - Moving either plumb bob changes its lever arm torque:
 *       torque_bob = (r_right - r_left) * TORQUE_FACTOR * cos(theta)
 *   - The paddy water-crate load slides along the tilted beam under gravity
 *     and imparts real tipping torque back onto the beam:
 *       torque_load = (load.x / MAX_OFFSET) * LOAD.TORQUE_FACTOR
 *   - If the load slides beyond MAX_OFFSET, it tumbles off and recovers.
 */
class Inclinometer {
  constructor(config) {
    this.config = config;
    this.cfg = config.INCLINOMETER;
    this.bobCfg = config.PLUMB_BOB;
    this.loadCfg = config.LOAD;
    this.deckY = config.WORLD.PLATFORM_Y;
    this.maxAngleRad = (this.cfg.MAX_ANGLE_DEG * Math.PI) / 180;
    this.reset();
  }

  reset() {
    this.angle = 0;           // radians (negative = left, positive = right)
    this.angularVelocity = 0; // rad/s
    this.prevAngularVelocity = 0;
    this.inputTorque = 0;
    this.playerTorque = 0;
    this.bobTorque = 0;
    this.loadTorque = 0;
    this.flowBias = 0;        // -1 (west heavy) .. +1 (east heavy)
    this.status = "BALANCED"; // "BALANCED" | "TILTING" | "CRITICAL"

    // Two movable brass plumb bobs mounted on the left (-1) and right (+1) arms
    const def = this.bobCfg.DEFAULT_OFFSET;
    this.bobs = [
      { id: "west", label: "W", side: -1, offset: def, swingAngle: 0, swingVel: 0 },
      { id: "east", label: "E", side: 1, offset: def, swingAngle: 0, swingVel: 0 },
    ];
    this.selectedBobIndex = 0; // 0 = west, 1 = east
    this.draggingBobIndex = -1;
    this.draggingBeam = false;
    this.beamDragTargetAngle = 0;

    // Sliding load crate balanced on the beam rail
    this.resetLoad();
    this.balanceStreak = 0;
    this.bestStreak = 0;
    this.tipsCount = 0;

    // Phase 11: Activation counter (every 3rd activation reverses adjacent conveyor belts)
    this.activationCount = 0;
    this.reverseFlashTimer = 0;
    this.pulseRingTimer = 0;
  }

  /**
   * Register an inclinometer activation. On every 3rd activation, reverse the
   * direction of adjacent conveyor belts. Returns true if a reversal occurred.
   */
  registerActivation(conveyorSystem = null) {
    this.activationCount += 1;
    this.pulseRingTimer = 0.4;

    if (this.activationCount % 3 === 0) {
      this.reverseFlashTimer = 0.9;
      if (conveyorSystem && typeof conveyorSystem.reverseDirection === "function") {
        conveyorSystem.reverseDirection();
      }
      return true;
    }

    return false;
  }

  getActivationsUntilReverse() {
    const mod = this.activationCount % 3;
    return mod === 0 ? 3 : 3 - mod;
  }

  resetLoad() {
    this.load = {
      offset: 0,       // px along beam from pivot
      vel: 0,          // px/s along beam
      tipped: false,
      wx: this.cfg.PIVOT_X,
      wy: this.cfg.PIVOT_Y - 10,
      wvx: 0,
      wvy: 0,
      rot: 0,
      rotVel: 0,
      recoverTimer: 0,
    };
  }

  getAngleDegrees() {
    return (this.angle * 180) / Math.PI;
  }

  getNormalizedTilt() {
    return Math.max(-1, Math.min(1, this.angle / this.maxAngleRad));
  }

  clampAngle(rad) {
    return Math.max(-this.maxAngleRad, Math.min(this.maxAngleRad, rad));
  }

  nudgeAngle(deltaRad) {
    this.angle = this.clampAngle(this.angle + deltaRad);
    this.angularVelocity *= 0.4;
  }

  selectBob(index) {
    if (index === 0 || index === 1) {
      this.selectedBobIndex = index;
    }
  }

  clampOffset(value) {
    return Math.max(this.bobCfg.MIN_OFFSET, Math.min(this.bobCfg.MAX_OFFSET, value));
  }

  /**
   * Compute world-space anchor (collar on beam) and bob center for hit testing.
   */
  getBobWorldCoords(index) {
    const bob = this.bobs[index];
    const r = bob.side * bob.offset * this.cfg.ARM_LENGTH;
    const cosA = Math.cos(this.angle);
    const sinA = Math.sin(this.angle);
    const anchorX = this.cfg.PIVOT_X + r * cosA;
    const anchorY = this.cfg.PIVOT_Y + r * sinA;
    const hangAngle = bob.swingAngle;
    const bobX = anchorX + Math.sin(hangAngle) * this.bobCfg.CHAIN_LENGTH;
    const bobY = anchorY + Math.cos(hangAngle) * this.bobCfg.CHAIN_LENGTH;
    return { anchorX, anchorY, bobX, bobY };
  }

  hitTestBob(wx, wy) {
    const radius = this.bobCfg.GRAB_RADIUS;
    for (let i = 0; i < this.bobs.length; i += 1) {
      const { anchorX, anchorY, bobX, bobY } = this.getBobWorldCoords(i);
      if (Math.hypot(wx - bobX, wy - bobY) <= radius || Math.hypot(wx - anchorX, wy - anchorY) <= radius * 0.8) {
        return i;
      }
    }
    return -1;
  }

  /**
   * Hit-test the rotating balance beam or outer dial rim for direct angle drag.
   */
  hitTestBeam(wx, wy) {
    const dx = wx - this.cfg.PIVOT_X;
    const dy = wy - this.cfg.PIVOT_Y;
    const dist = Math.hypot(dx, dy);

    // Dial ring grab area
    if (dist <= this.cfg.DIAL_RADIUS + 8 && dist >= 10) {
      return true;
    }

    // Distance to the rotated beam line segment
    const cosA = Math.cos(-this.angle);
    const sinA = Math.sin(-this.angle);
    const localX = dx * cosA - dy * sinA;
    const localY = dx * sinA + dy * cosA;
    return Math.abs(localX) <= this.cfg.ARM_LENGTH + 10 && Math.abs(localY) <= 18;
  }

  /**
   * Compute target beam angle directly from pointer position relative to pivot.
   */
  setAngleFromPointer(wx, wy) {
    const dx = wx - this.cfg.PIVOT_X;
    const dy = wy - this.cfg.PIVOT_Y;
    if (Math.hypot(dx, dy) < 12) {
      return;
    }

    // Measure angle along the horizontal axis (flip left side so dragging either arm feels natural)
    const rawAngle = dx >= 0 ? Math.atan2(dy, dx) : Math.atan2(-dy, -dx);
    this.beamDragTargetAngle = this.clampAngle(rawAngle);
  }

  /**
   * Project a world pointer coordinate onto the dragged bob's beam arm.
   */
  setBobPositionFromWorld(index, wx, wy) {
    const bob = this.bobs[index];
    if (!bob) {
      return;
    }
    const dx = wx - this.cfg.PIVOT_X;
    const dy = wy - this.cfg.PIVOT_Y;
    const projAlongBeam = dx * Math.cos(this.angle) + dy * Math.sin(this.angle);
    const signedOffset = (projAlongBeam / this.cfg.ARM_LENGTH) * bob.side;
    const prevOffset = bob.offset;
    bob.offset = this.clampOffset(signedOffset);
    bob.swingVel += (prevOffset - bob.offset) * bob.side * 6.5;
  }

  /**
   * Step plumb-bob sliding, rotational balance physics, sliding load crate,
   * and pendulum swing animations.
   */
  update(dt, input, player) {
    if (this.reverseFlashTimer > 0) {
      this.reverseFlashTimer = Math.max(0, this.reverseFlashTimer - dt);
    }
    if (this.pulseRingTimer > 0) {
      this.pulseRingTimer = Math.max(0, this.pulseRingTimer - dt);
    }

    // 1. Keyboard sliding for the currently selected plumb bob (J = left, L = right)
    const slideInput = (input.bobRight ? 1 : 0) - (input.bobLeft ? 1 : 0);
    if (slideInput !== 0 && this.draggingBobIndex === -1) {
      const bob = this.bobs[this.selectedBobIndex];
      const deltaOffset = slideInput * bob.side * this.bobCfg.SLIDE_SPEED * dt;
      const prev = bob.offset;
      bob.offset = this.clampOffset(bob.offset + deltaOffset);
      if (bob.offset !== prev) {
        bob.swingVel -= slideInput * 2.2 * dt;
      }
    }

    // 2. Direct tilt input (Q / E, Shift for fine precision)
    const tiltInput = (input.tiltRight ? 1 : 0) - (input.tiltLeft ? 1 : 0);
    const fineMult = input.fineTilt ? this.loadCfg.FINE_TILT_SCALE : 1.0;
    this.inputTorque = tiltInput * this.cfg.INPUT_TORQUE * fineMult;

    // 3. Lever-arm torque from the two movable plumb bobs
    const westBob = this.bobs[0];
    const eastBob = this.bobs[1];
    this.bobTorque =
      (eastBob.offset - westBob.offset) *
      this.bobCfg.TORQUE_FACTOR *
      Math.cos(this.angle);

    // 4. Tipping torque from the sliding paddy load crate
    this.loadTorque = this.load.tipped
      ? 0
      : (this.load.offset / this.loadCfg.MAX_OFFSET) * this.loadCfg.TORQUE_FACTOR;

    // 5. Subtle mechanical weight coupling from player position on deck/bridge
    this.playerTorque = 0;
    if (player && player.surfaceType === "platform") {
      const sid = player.currentSurface ? player.currentSurface.id : "";
      if (sid === "main-deck" || sid === "sluice-bridge") {
        const offset = (player.getCenterX() - this.cfg.PIVOT_X) / 220;
        this.playerTorque = Math.max(-1, Math.min(1, offset)) * this.cfg.PLAYER_WEIGHT_TORQUE;
      }
    }

    // 6. Rotational spring + damping (or responsive tracking while mouse-dragging beam)
    this.prevAngularVelocity = this.angularVelocity;
    if (this.draggingBeam) {
      const error = this.beamDragTargetAngle - this.angle;
      const stiffness = 24.0;
      const dragDamp = 8.5;
      const accel = error * stiffness - this.angularVelocity * dragDamp;
      this.angularVelocity += accel * dt;
      this.angle += this.angularVelocity * dt;
    } else {
      const restoring = -this.cfg.RESTORING_K * this.angle;
      const damping = -this.cfg.DAMPING * this.angularVelocity;
      const angularAccel =
        this.inputTorque + this.bobTorque + this.loadTorque + this.playerTorque + restoring + damping;

      this.angularVelocity += angularAccel * dt;
      this.angle += this.angularVelocity * dt;
    }

    // Limit stops at +/- MAX_ANGLE_DEG
    if (this.angle > this.maxAngleRad) {
      this.angle = this.maxAngleRad;
      if (this.angularVelocity > 0) {
        this.angularVelocity *= -0.22;
      }
    } else if (this.angle < -this.maxAngleRad) {
      this.angle = -this.maxAngleRad;
      if (this.angularVelocity < 0) {
        this.angularVelocity *= -0.22;
      }
    }

    // 7. Update sliding load crate on top of the balance beam
    this.updateLoad(dt);

    // 8. Pendulum swing physics for each suspended brass plumb bob
    const beamAccel = dt > 0 ? (this.angularVelocity - this.prevAngularVelocity) / dt : 0;
    for (let i = 0; i < this.bobs.length; i += 1) {
      const bob = this.bobs[i];
      const gravityRestore = -this.bobCfg.PENDULUM_G * Math.sin(bob.swingAngle);
      const airDamp = -this.bobCfg.PENDULUM_DAMPING * bob.swingVel;
      const inertiaKick = -beamAccel * bob.offset * 0.28;
      bob.swingVel += (gravityRestore + airDamp + inertiaKick) * dt;
      bob.swingAngle += bob.swingVel * dt;
      bob.swingAngle = Math.max(-0.58, Math.min(0.58, bob.swingAngle));
    }

    this.flowBias = this.getNormalizedTilt();

    const absDeg = Math.abs(this.getAngleDegrees());
    if (this.load.tipped) {
      this.status = "TIPPED";
    } else if (absDeg <= this.cfg.SAFE_DEG) {
      this.status = "BALANCED";
    } else if (absDeg <= this.cfg.WARNING_DEG) {
      this.status = "TILTING";
    } else {
      this.status = "CRITICAL";
    }

    // Track continuous safe balance streak while load stays on the beam
    if (!this.load.tipped && absDeg <= this.cfg.SAFE_DEG) {
      this.balanceStreak += dt;
      if (this.balanceStreak > this.bestStreak) {
        this.bestStreak = this.balanceStreak;
      }
    } else if (this.load.tipped || absDeg > this.cfg.WARNING_DEG) {
      this.balanceStreak = 0;
    }
  }

  updateLoad(dt) {
    const L = this.load;
    const lc = this.loadCfg;

    if (L.tipped) {
      // Falling/tumbling load crate physics
      L.wvy += 540 * dt;
      L.wx += L.wvx * dt;
      L.wy += L.wvy * dt;
      L.rot += L.rotVel * dt;
      L.recoverTimer -= dt;
      if (L.recoverTimer <= 0) {
        this.resetLoad();
      }
      return;
    }

    const degAbs = Math.abs(this.getAngleDegrees());
    if (degAbs <= lc.STATIC_ANGLE_DEG && Math.abs(L.vel) < 12) {
      // Gentle static hold so small angles feel controllable
      L.vel *= Math.max(0, 1 - 10 * dt);
    } else {
      const slopeAccel = lc.GRAVITY * Math.sin(this.angle);
      const friction = -lc.FRICTION * L.vel;
      L.vel += (slopeAccel + friction) * dt;
    }

    L.offset += L.vel * dt;

    // Check if load slides past the end of the balance beam -> tip off!
    if (Math.abs(L.offset) > lc.MAX_OFFSET) {
      const side = Math.sign(L.offset);
      const cosA = Math.cos(this.angle);
      const sinA = Math.sin(this.angle);
      const r = L.offset;
      L.tipped = true;
      L.wx = this.cfg.PIVOT_X + r * cosA;
      L.wy = this.cfg.PIVOT_Y + r * sinA - lc.HEIGHT * 0.5;
      L.wvx = side * Math.max(60, Math.abs(L.vel)) * cosA;
      L.wvy = -65 + Math.abs(L.vel) * sinA * 0.4;
      L.rot = this.angle;
      L.rotVel = side * 4.2;
      L.recoverTimer = lc.RECOVERY_SEC;
      this.tipsCount += 1;
      this.balanceStreak = 0;
    }
  }

  getStatusColor() {
    if (this.status === "BALANCED") {
      return "#7ee787";
    }
    if (this.status === "TILTING") {
      return "#f5c85b";
    }
    return "#f07171";
  }

  /**
   * Draw the timber pedestal, calibrated rotating balance beam, sliding paddy
   * load crate, movable brass plumb bobs, and central inclinometer dial.
   */
  draw(ctx) {
    const c = this.config.COLORS;
    const cx = this.cfg.PIVOT_X;
    const cy = this.cfg.PIVOT_Y;
    const r = this.cfg.DIAL_RADIUS;
    const armLen = this.cfg.ARM_LENGTH;
    const statusColor = this.getStatusColor();

    ctx.save();

    // 1. Timber mounting pedestal anchored to the Main Deck
    ctx.fillStyle = c.WOOD_DARK;
    ctx.fillRect(cx - 12, cy + 16, 24, this.deckY - (cy + 16) + 2);
    ctx.fillStyle = c.WOOD_MID;
    ctx.fillRect(cx - 8, cy + 16, 9, this.deckY - (cy + 16) + 2);
    ctx.fillStyle = c.IRON;
    ctx.fillRect(cx - 22, this.deckY - 6, 44, 7);

    // 2. Rotating Balance Beam, Sliding Load & Plumb Bobs
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.angle);

    // Beam shadow
    ctx.fillStyle = "rgba(10, 18, 20, 0.35)";
    ctx.beginPath();
    ctx.roundRect(-armLen - 4, -5, (armLen + 4) * 2, 13, 4);
    ctx.fill();

    // Timber-and-brass main balance crossbeam
    ctx.fillStyle = this.draggingBeam ? "#6a4c32" : c.WOOD_DARK;
    ctx.beginPath();
    ctx.roundRect(-armLen, -7, armLen * 2, 14, 4);
    ctx.fill();
    ctx.fillStyle = this.draggingBeam ? "#b3875b" : c.WOOD_LIGHT;
    ctx.beginPath();
    ctx.roundRect(-armLen + 2, -5, armLen * 2 - 4, 5, 2);
    ctx.fill();

    // Subtle safe-zone rails on top of beam for the sliding load
    ctx.fillStyle = "rgba(126, 231, 135, 0.28)";
    ctx.fillRect(-16, -9, 32, 3);

    // Calibration notches along both arms
    ctx.strokeStyle = "rgba(25, 18, 12, 0.55)";
    ctx.lineWidth = 1.2;
    for (let f = 0.35; f <= 0.96; f += 0.15) {
      const nx = f * armLen;
      ctx.beginPath();
      ctx.moveTo(-nx, -6);
      ctx.lineTo(-nx, 5);
      ctx.moveTo(nx, -6);
      ctx.lineTo(nx, 5);
      ctx.stroke();
    }

    // Brass reinforcement end caps
    ctx.fillStyle = "#c89b3c";
    ctx.fillRect(-armLen, -7, 8, 14);
    ctx.fillRect(armLen - 8, -7, 8, 14);

    // Sliding load crate sitting on top of the beam (if not tipped)
    if (!this.load.tipped) {
      this.drawLoadCrate(ctx, this.load.offset, -7);
    }

    // Draw both movable sliding collars & brass plumb bobs
    for (let i = 0; i < this.bobs.length; i += 1) {
      this.drawPlumbBob(ctx, this.bobs[i], i === this.selectedBobIndex, i === this.draggingBobIndex);
    }

    ctx.restore();

    // Draw tipped/falling load crate in world coordinates
    if (this.load.tipped) {
      ctx.save();
      ctx.translate(this.load.wx, this.load.wy);
      ctx.rotate(this.load.rot);
      this.drawLoadCrate(ctx, 0, this.loadCfg.HEIGHT * 0.5);
      ctx.restore();
    }

    // 3. Central Inclinometer Dial Housing
    ctx.save();
    ctx.translate(cx, cy);

    ctx.fillStyle = "rgba(16, 30, 38, 0.94)";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = statusColor;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Safe / warning / critical arc bands along bottom half
    const arcR = r - 6;
    const degToCanvas = (deg) => Math.PI / 2 + (deg * Math.PI) / 180;
    ctx.lineWidth = 4;

    ctx.strokeStyle = "rgba(240, 113, 113, 0.55)";
    ctx.beginPath();
    ctx.arc(0, 0, arcR, degToCanvas(-40), degToCanvas(-22));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, arcR, degToCanvas(22), degToCanvas(40));
    ctx.stroke();

    ctx.strokeStyle = "rgba(245, 200, 91, 0.55)";
    ctx.beginPath();
    ctx.arc(0, 0, arcR, degToCanvas(-22), degToCanvas(-6));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, arcR, degToCanvas(6), degToCanvas(22));
    ctx.stroke();

    ctx.strokeStyle = "rgba(126, 231, 135, 0.72)";
    ctx.beginPath();
    ctx.arc(0, 0, arcR, degToCanvas(-6), degToCanvas(6));
    ctx.stroke();

    // Tick marks (-40 to +40 deg)
    ctx.strokeStyle = c.INSTRUMENT_TICK;
    for (let deg = -40; deg <= 40; deg += 10) {
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 20 === 0;
      const inner = isMajor ? r - 12 : r - 8;
      const outer = r - 3;
      ctx.lineWidth = isMajor ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.moveTo(Math.sin(rad) * inner, Math.cos(rad) * inner);
      ctx.lineTo(Math.sin(rad) * outer, Math.cos(rad) * outer);
      ctx.stroke();
    }

    // Horizon reference dash
    ctx.strokeStyle = "rgba(186, 224, 232, 0.28)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(-r + 9, 0);
    ctx.lineTo(r - 9, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating pendulum needle
    ctx.save();
    ctx.rotate(this.angle);
    ctx.strokeStyle = c.NEEDLE;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, r - 11);
    ctx.stroke();

    ctx.fillStyle = c.NEEDLE;
    ctx.beginPath();
    ctx.arc(0, r - 11, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Center pivot cap
    ctx.fillStyle = "#e6eef0";
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Degree readout & status
    const degStr = `${this.getAngleDegrees() >= 0 ? "+" : ""}${this.getAngleDegrees().toFixed(1)}°`;
    ctx.textAlign = "center";
    ctx.fillStyle = statusColor;
    ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(this.status, 0, -21);

    ctx.fillStyle = c.TEXT_PRIMARY;
    ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(degStr, 0, -8);

    ctx.restore();

    // 4. Compact horizontal Flow Balance meter above the dial
    const barW = 104;
    const barH = 5;
    const bx = cx - barW / 2;
    const by = cy - r - 14;
    ctx.fillStyle = "rgba(12, 24, 28, 0.72)";
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, barH, 3);
    ctx.fill();

    const indicatorX = cx + this.flowBias * (barW / 2 - 4);
    ctx.fillStyle = "rgba(220, 238, 240, 0.35)";
    ctx.fillRect(cx - 1, by - 1, 2, barH + 2);
    ctx.fillStyle = statusColor;
    ctx.beginPath();
    ctx.arc(indicatorX, by + barH / 2, 4, 0, Math.PI * 2);
    ctx.fill();

    // 5. Phase 11: Expanding pulse ring on activation / reversal
    if (this.pulseRingTimer > 0 || this.reverseFlashTimer > 0) {
      const isRev = this.reverseFlashTimer > 0;
      const frac = isRev ? 1 - this.reverseFlashTimer / 0.9 : 1 - this.pulseRingTimer / 0.4;
      ctx.strokeStyle = isRev
        ? `rgba(245, 200, 91, ${(1 - frac) * 0.9})`
        : `rgba(111, 199, 216, ${(1 - frac) * 0.65})`;
      ctx.lineWidth = isRev ? 3.2 : 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + frac * (isRev ? 38 : 20), 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Compact 3-pip Activation Counter mounted beneath the dial
    const pipY = cy + r + 13;
    const pipCount = 3;
    const pipGap = 14;
    const activePips = this.activationCount === 0 ? 0 : (this.activationCount % 3 === 0 ? 3 : this.activationCount % 3);

    ctx.fillStyle = "rgba(12, 24, 28, 0.80)";
    ctx.beginPath();
    ctx.roundRect(cx - 28, pipY - 8, 56, 16, 8);
    ctx.fill();

    for (let i = 0; i < pipCount; i += 1) {
      const px = cx + (i - 1) * pipGap;
      const lit = i < activePips;
      ctx.fillStyle = lit
        ? (activePips === 3 ? "#f5c85b" : "#6fc7d8")
        : "rgba(140, 168, 174, 0.28)";
      ctx.beginPath();
      ctx.arc(px, pipY, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.reverseFlashTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.reverseFlashTimer / 0.45);
      ctx.fillStyle = "#f5c85b";
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.fillText("⇄ BELTS REVERSED!", cx, by - 8);
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Draw the rustic weighted paddy water-crate sliding on the beam top rail.
   */
  drawLoadCrate(ctx, x, bottomY) {
    const hw = this.loadCfg.HALF_WIDTH;
    const h = this.loadCfg.HEIGHT;
    const dangerRatio = Math.min(1, Math.abs(this.load.offset) / this.loadCfg.MAX_OFFSET);

    ctx.save();
    ctx.translate(x, bottomY);

    // Subtle warning rim when approaching beam edge
    if (!this.load.tipped && dangerRatio > 0.65) {
      ctx.strokeStyle = `rgba(240, 113, 113, ${(dangerRatio - 0.55) * 1.8})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(-hw - 2, -h - 2, hw * 2 + 4, h + 4);
    }

    // Crate body
    ctx.fillStyle = "#593b22";
    ctx.fillRect(-hw, -h, hw * 2, h);
    ctx.fillStyle = "#8a603a";
    ctx.fillRect(-hw + 2, -h + 2, hw * 2 - 4, h - 4);

    // Cross slats
    ctx.strokeStyle = "#4d321c";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hw + 3, -h + 3);
    ctx.lineTo(hw - 3, -3);
    ctx.moveTo(hw - 3, -h + 3);
    ctx.lineTo(-hw + 3, -3);
    ctx.stroke();

    // Small blue water-jar rim peeking from top of load crate
    ctx.fillStyle = "#3a8fa3";
    ctx.beginPath();
    ctx.roundRect(-hw + 5, -h - 4, hw * 2 - 10, 5, 2);
    ctx.fill();

    ctx.restore();
  }

  drawPlumbBob(ctx, bob, isSelected, isDragging) {
    const x = bob.side * bob.offset * this.cfg.ARM_LENGTH;
    const chainLen = this.bobCfg.CHAIN_LENGTH;

    ctx.save();
    ctx.translate(x, 0);

    // Sliding brass collar around the beam
    ctx.fillStyle = isDragging ? "#ffe07d" : isSelected ? "#f5c85b" : "#9c7b3b";
    ctx.beginPath();
    ctx.roundRect(-6, -9, 12, 18, 3);
    ctx.fill();
    ctx.strokeStyle = "#3f2e12";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Counter-rotate so the plumb line & weighted cone hang vertically
    ctx.rotate(-this.angle + bob.swingAngle);

    if (isSelected || isDragging) {
      ctx.strokeStyle = isDragging ? "rgba(255, 232, 140, 0.95)" : "rgba(111, 199, 216, 0.72)";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, chainLen + 4, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = "#b8c7cc";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, chainLen);
    ctx.stroke();

    ctx.fillStyle = isDragging ? "#ffe07d" : isSelected ? "#f0b429" : "#b8903e";
    ctx.beginPath();
    ctx.moveTo(-7.5, chainLen);
    ctx.lineTo(7.5, chainLen);
    ctx.lineTo(5.5, chainLen + 7);
    ctx.lineTo(0, chainLen + 16);
    ctx.lineTo(-5.5, chainLen + 7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(255, 248, 214, 0.45)";
    ctx.beginPath();
    ctx.moveTo(-3.5, chainLen + 1);
    ctx.lineTo(1.5, chainLen + 1);
    ctx.lineTo(0, chainLen + 14);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#4d3818";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-7.5, chainLen);
    ctx.lineTo(7.5, chainLen);
    ctx.lineTo(5.5, chainLen + 7);
    ctx.lineTo(0, chainLen + 16);
    ctx.lineTo(-5.5, chainLen + 7);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Upright bob label above collar
    ctx.save();
    ctx.translate(x, -16);
    ctx.rotate(-this.angle);
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = isSelected ? "#f5c85b" : "rgba(230, 241, 245, 0.72)";
    ctx.fillText(bob.label, 0, 0);
    ctx.restore();
  }
}
