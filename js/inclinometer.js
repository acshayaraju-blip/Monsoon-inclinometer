/**
 * Terrace sluice inclinometer, rotating balance beam, and movable plumb-bob
 * counterweight system.
 *
 * Physics:
 *   - Moving either plumb bob along the beam changes its lever arm r:
 *       torque_bob = (r_right - r_left) * TORQUE_FACTOR * cos(theta)
 *   - Each plumb bob swings as a damped gravity pendulum reacting to the
 *     beam's angular acceleration.
 *   - Direct tilt input (Q / E) and subtle player weight torque on the
 *     Main Deck / Sluice Bridge also act on the balance beam.
 */
class Inclinometer {
  constructor(config) {
    this.config = config;
    this.cfg = config.INCLINOMETER;
    this.bobCfg = config.PLUMB_BOB;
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
  }

  getAngleDegrees() {
    return (this.angle * 180) / Math.PI;
  }

  getNormalizedTilt() {
    return Math.max(-1, Math.min(1, this.angle / this.maxAngleRad));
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
   * Compute the world-space anchor (collar on beam) and bob center for hit testing.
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
      const distBob = Math.hypot(wx - bobX, wy - bobY);
      const distAnchor = Math.hypot(wx - anchorX, wy - anchorY);
      if (distBob <= radius || distAnchor <= radius * 0.8) {
        return i;
      }
    }
    return -1;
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
    // Give a gentle physical swing kick when sliding a bob quickly
    bob.swingVel += (prevOffset - bob.offset) * bob.side * 6.5;
  }

  /**
   * Step plumb-bob sliding, rotational balance physics, and pendulum swing.
   */
  update(dt, input, player) {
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

    // 2. Direct tilt input (Q / E)
    const tiltInput = (input.tiltRight ? 1 : 0) - (input.tiltLeft ? 1 : 0);
    this.inputTorque = tiltInput * this.cfg.INPUT_TORQUE;

    // 3. Lever-arm torque from the two movable plumb bobs
    const westBob = this.bobs[0];
    const eastBob = this.bobs[1];
    this.bobTorque =
      (eastBob.offset - westBob.offset) *
      this.bobCfg.TORQUE_FACTOR *
      Math.cos(this.angle);

    // 4. Subtle mechanical weight coupling from player position on deck/bridge
    this.playerTorque = 0;
    if (player && player.surfaceType === "platform") {
      const sid = player.currentSurface ? player.currentSurface.id : "";
      if (sid === "main-deck" || sid === "sluice-bridge") {
        const offset = (player.getCenterX() - this.cfg.PIVOT_X) / 220;
        const clampedOffset = Math.max(-1, Math.min(1, offset));
        this.playerTorque = clampedOffset * this.cfg.PLAYER_WEIGHT_TORQUE;
      }
    }

    // 5. Rotational spring + damping integration
    const restoring = -this.cfg.RESTORING_K * this.angle;
    const damping = -this.cfg.DAMPING * this.angularVelocity;
    const angularAccel =
      this.inputTorque + this.bobTorque + this.playerTorque + restoring + damping;

    this.prevAngularVelocity = this.angularVelocity;
    this.angularVelocity += angularAccel * dt;
    this.angle += this.angularVelocity * dt;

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

    // 6. Pendulum swing physics for each suspended brass plumb bob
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
    if (absDeg <= this.cfg.SAFE_DEG) {
      this.status = "BALANCED";
    } else if (absDeg <= this.cfg.WARNING_DEG) {
      this.status = "TILTING";
    } else {
      this.status = "CRITICAL";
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
   * Draw the timber pedestal, calibrated rotating balance beam, movable
   * brass plumb bobs with sliding collars, and central inclinometer dial.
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

    // 2. Rotating Balance Beam & Scale Notches
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.angle);

    // Beam shadow
    ctx.fillStyle = "rgba(10, 18, 20, 0.35)";
    ctx.beginPath();
    ctx.roundRect(-armLen - 4, -5, (armLen + 4) * 2, 13, 4);
    ctx.fill();

    // Timber-and-brass main balance crossbeam
    ctx.fillStyle = c.WOOD_DARK;
    ctx.beginPath();
    ctx.roundRect(-armLen, -7, armLen * 2, 14, 4);
    ctx.fill();
    ctx.fillStyle = c.WOOD_LIGHT;
    ctx.beginPath();
    ctx.roundRect(-armLen + 2, -5, armLen * 2 - 4, 5, 2);
    ctx.fill();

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

    // Draw both movable sliding collars & brass plumb bobs
    for (let i = 0; i < this.bobs.length; i += 1) {
      this.drawPlumbBob(ctx, this.bobs[i], i === this.selectedBobIndex, i === this.draggingBobIndex);
    }

    ctx.restore();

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

    ctx.restore();
  }

  /**
   * Draw an individual sliding collar + hanging pointed brass plumb bob.
   * Called in the rotated beam coordinate frame, so the chain counter-rotates
   * by (-this.angle + bob.swingAngle) to hang vertically under gravity.
   */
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

    // Selection / drag halo ring
    if (isSelected || isDragging) {
      ctx.strokeStyle = isDragging ? "rgba(255, 232, 140, 0.95)" : "rgba(111, 199, 216, 0.72)";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, chainLen + 4, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Subtle vertical plumb line extending down
    ctx.strokeStyle = "#b8c7cc";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, chainLen);
    ctx.stroke();

    // Pointed conical brass plumb bob
    ctx.fillStyle = isDragging ? "#ffe07d" : isSelected ? "#f0b429" : "#b8903e";
    ctx.beginPath();
    ctx.moveTo(-7.5, chainLen);
    ctx.lineTo(7.5, chainLen);
    ctx.lineTo(5.5, chainLen + 7);
    ctx.lineTo(0, chainLen + 16);
    ctx.lineTo(-5.5, chainLen + 7);
    ctx.closePath();
    ctx.fill();

    // Specular edge highlight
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

    // Draw upright bob label above collar in world orientation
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
