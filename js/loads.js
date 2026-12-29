/**
 * Movable terrace load system (paddy sacks, wooden crates, and water drums).
 * Loads sit on the terrace platforms and respond to:
 *   1. Inclinometer platform tilt (g * sin(tiltAngle))
 *   2. Real gravity down connected switchback ramps
 *   3. Free-fall gravity if sliding off an unconnected platform edge
 *   4. Gentle horizontal pushing from the player character
 */
class LoadManager {
  constructor(config) {
    this.config = config;
    this.cfg = config.TERRACE_LOADS;
    this.platforms = config.PLATFORMS || [];
    this.ramps = config.RAMPS || [];
    this.platformMap = new Map(this.platforms.map((p) => [p.id, p]));
    this.reset();
  }

  getLoadSpec(kind) {
    if (kind === "drum") {
      return { width: 22, height: 22, friction: 1.5, massFactor: 1.15 };
    }
    if (kind === "sack") {
      return { width: 24, height: 18, friction: 3.6, massFactor: 0.85 };
    }
    return { width: 24, height: 20, friction: 2.3, massFactor: 1.0 };
  }

  reset() {
    this.loads = [];
    this.droppedCount = 0;
    this.lastTiltAngle = 0;

    for (let i = 0; i < this.cfg.INITIAL.length; i += 1) {
      const def = this.cfg.INITIAL[i];
      this.loads.push(this.createLoad(def.kind, def.platformId, def.x, i));
    }
  }

  createLoad(kind, platformId, x, id) {
    const spec = this.getLoadSpec(kind);
    const platform = this.platformMap.get(platformId) || this.platforms[0];
    const safeX = Math.max(platform.x1 + 16, Math.min(platform.x2 - 16, x));

    return {
      id,
      kind,
      spawnPlatformId: platform.id,
      spawnX: safeX,
      width: spec.width,
      height: spec.height,
      friction: spec.friction,
      massFactor: spec.massFactor,
      mode: "platform", // "platform" | "ramp" | "falling"
      surfaceId: platform.id,
      x: safeX,
      y: platform.y,
      vx: 0,
      vy: 0,
      rot: 0,
      rotVel: 0,
      recoverTimer: 0,
    };
  }

  getDepthScale(y) {
    const t = Math.max(0, Math.min(1, (this.config.WORLD.PLATFORM_Y - y) / 180));
    return 1 - t * 0.2;
  }

  /**
   * Accurate world-space AABB matching the rendered depth-scaled load.
   */
  getLoadBounds(load) {
    const scale = this.getDepthScale(load.y);
    const w = load.width * scale;
    const h = load.height * scale;
    return {
      x: load.x - w * 0.5,
      y: load.y - h,
      width: w,
      height: h,
    };
  }

  /**
   * Update all terrace loads using the live inclinometer tilt angle and player.
   */
  update(dt, tiltAngleRad, player, conveyorSystem = null) {
    this.lastTiltAngle = tiltAngleRad;
    const tiltDegAbs = Math.abs((tiltAngleRad * 180) / Math.PI);

    for (let i = 0; i < this.loads.length; i += 1) {
      const load = this.loads[i];
      if (load.mode === "falling") {
        this.updateFalling(load, dt);
      } else if (load.mode === "ramp") {
        this.updateOnRamp(load, dt, tiltAngleRad);
      } else {
        this.updateOnPlatform(load, dt, tiltAngleRad, tiltDegAbs, player, conveyorSystem);
      }
    }
  }

  updateOnPlatform(load, dt, tiltAngleRad, tiltDegAbs, player, conveyorSystem) {
    const platform = this.platformMap.get(load.surfaceId);
    if (!platform) {
      load.mode = "falling";
      return;
    }

    // Conveyor belt transport velocity when riding on a motorized belt
    const beltVel = conveyorSystem ? conveyorSystem.getBeltVelocityAt(platform.id) : 0;
    if (platform.kind === "conveyor") {
      // Blend load speed toward the belt's forward/backward speed + gentle tilt influence
      const targetVx = beltVel + Math.sin(tiltAngleRad) * 45 * load.massFactor;
      load.vx += (targetVx - load.vx) * Math.min(1, 8.5 * dt);
    } else if (tiltDegAbs <= this.cfg.STATIC_ANGLE_DEG && Math.abs(load.vx) < 12) {
      // Tilt acceleration from the inclinometer angle
      load.vx *= Math.max(0, 1 - 10 * dt);
    } else {
      const accel = this.cfg.TILT_GRAVITY * Math.sin(tiltAngleRad) * load.massFactor;
      const drag = -load.friction * load.vx;
      load.vx += (accel + drag) * dt;
    }

    // Gentle push interaction with player walking on the same terrace level
    if (player && player.surfaceType === "platform" && Math.abs(player.groundY - platform.y) <= 4) {
      const pCx = player.getCenterX();
      const dist = pCx - load.x;
      const contactDist = player.width * 0.42 + load.width * 0.5;
      if (Math.abs(dist) < contactDist && Math.abs(player.vx) > 20) {
        const pushDir = Math.sign(-dist) || Math.sign(player.vx);
        load.vx = pushDir * Math.max(Math.abs(load.vx), this.cfg.PUSH_IMPULSE * 0.72);
      }
    }

    // Clamp velocity
    if (Math.abs(load.vx) > this.cfg.MAX_SPEED) {
      load.vx = Math.sign(load.vx) * this.cfg.MAX_SPEED;
    }

    load.x += load.vx * dt;
    load.y = platform.y;

    // Drums roll proportionally to horizontal travel; crates/sacks settle flat
    if (load.kind === "drum") {
      load.rot += (load.vx * dt) / (load.width * 0.5);
    } else {
      load.rot *= Math.max(0, 1 - 8 * dt);
    }

    // Automatically slide onto a downward switchback ramp when passing its top entry
    if (Math.abs(load.vx) > 24) {
      const rampDown = this.findDownwardRampAt(platform.id, load.x, 14);
      if (rampDown) {
        const slopeDirX = Math.sign(rampDown.x1 - rampDown.x2);
        if (Math.sign(load.vx) === slopeDirX || Math.abs(tiltAngleRad) > 0.08) {
          load.mode = "ramp";
          load.surfaceId = rampDown.id;
          load.x = rampDown.x2;
          load.y = rampDown.y2;
          return;
        }
      }
    }

    // Check horizontal transfer to an adjacent same-level platform (e.g. Terrace <-> Sluice Bridge)
    if (load.x < platform.x1) {
      const leftNeighbor = this.findAdjacentPlatform(platform, "left");
      if (leftNeighbor) {
        load.surfaceId = leftNeighbor.id;
        return;
      }
    } else if (load.x > platform.x2) {
      const rightNeighbor = this.findAdjacentPlatform(platform, "right");
      if (rightNeighbor) {
        load.surfaceId = rightNeighbor.id;
        return;
      }
    }

    // On Main Deck, bounce gently off outer deck crates so main deck stays navigable
    if (platform.kind === "deck") {
      const minX = 76;
      const maxX = 884;
      if (load.x < minX) {
        load.x = minX;
        load.vx = Math.abs(load.vx) * 0.35;
      } else if (load.x > maxX) {
        load.x = maxX;
        load.vx = -Math.abs(load.vx) * 0.35;
      }
      return;
    }

    // If a terrace load rolls off an unconnected edge, let gravity drop it!
    if (load.x < platform.x1 - 4 || load.x > platform.x2 + 4) {
      load.mode = "falling";
      load.vy = -25;
      load.rotVel = Math.sign(load.vx || 1) * 3.8;
      load.recoverTimer = 1.9;
      this.droppedCount += 1;
    }
  }

  updateOnRamp(load, dt, tiltAngleRad) {
    const ramp = this.ramps.find((r) => r.id === load.surfaceId);
    if (!ramp) {
      load.mode = "falling";
      return;
    }

    // Vector points from lower endpoint (x1, y1) to upper endpoint (x2, y2)
    const dx = ramp.x1 - ramp.x2; // downhill vector X
    const dy = ramp.y1 - ramp.y2; // downhill vector Y (positive)
    const length = Math.hypot(dx, dy);
    const rampAngle = Math.atan2(dy, Math.abs(dx));

    // Gravity pulls down the ramp; inclinometer tilt slightly modulates speed
    const downAccel =
      this.cfg.RAMP_GRAVITY * Math.sin(rampAngle) * load.massFactor +
      this.cfg.TILT_GRAVITY * 0.25 * Math.sin(tiltAngleRad) * Math.sign(dx);

    const speed = Math.hypot(load.vx, load.vy);
    const newSpeed = Math.min(this.cfg.MAX_SPEED * 1.15, speed + (downAccel - load.friction * 0.65 * speed) * dt);

    const ux = dx / length;
    const uy = dy / length;
    load.vx = ux * newSpeed;
    load.vy = uy * newSpeed;
    load.x += load.vx * dt;
    load.y += load.vy * dt;

    if (load.kind === "drum") {
      load.rot += (load.vx * dt) / (load.width * 0.5);
    } else {
      load.rot = Math.atan2(dy, dx) > Math.PI / 2 ? Math.atan2(dy, dx) - Math.PI : Math.atan2(dy, dx);
    }

    // Check arrival at the lower connected platform
    const reachedBottom = dx >= 0 ? load.x >= ramp.x1 : load.x <= ramp.x1;
    if (reachedBottom) {
      const target = this.platformMap.get(ramp.fromId);
      if (target) {
        load.mode = "platform";
        load.surfaceId = target.id;
        load.x = ramp.x1;
        load.y = target.y;
        load.vy = 0;
        load.vx = Math.sign(dx) * Math.min(this.cfg.MAX_SPEED, newSpeed * 0.85);
        load.rot = 0;
      } else {
        load.mode = "falling";
        load.recoverTimer = 1.9;
      }
    }
  }

  updateFalling(load, dt) {
    load.vy += this.cfg.FALL_GRAVITY * dt;
    load.x += load.vx * dt;
    load.y += load.vy * dt;
    load.rot += load.rotVel * dt;

    // Catch landing on the Main Deck if falling above it
    const deck = this.platformMap.get("main-deck");
    if (deck && load.y >= deck.y && load.y - load.vy * dt <= deck.y + 10 && load.x >= 76 && load.x <= 884) {
      load.mode = "platform";
      load.surfaceId = deck.id;
      load.y = deck.y;
      load.vy = 0;
      load.vx *= 0.45;
      load.rot = 0;
      load.rotVel = 0;
      this.droppedCount = Math.max(0, this.droppedCount - 1);
      return;
    }

    load.recoverTimer -= dt;
    if (load.recoverTimer <= 0 || load.y > this.config.CANVAS.LOGICAL_HEIGHT + 80) {
      // Respawn cleanly on its original upper terrace
      const respawned = this.createLoad(load.kind, load.spawnPlatformId, load.spawnX, load.id);
      Object.assign(load, respawned);
    }
  }

  findAdjacentPlatform(platform, side) {
    for (let i = 0; i < this.platforms.length; i += 1) {
      const p = this.platforms[i];
      if (p.id === platform.id || Math.abs(p.y - platform.y) > 2) {
        continue;
      }
      if (side === "left" && Math.abs(p.x2 - platform.x1) <= 4) {
        return p;
      }
      if (side === "right" && Math.abs(p.x1 - platform.x2) <= 4) {
        return p;
      }
    }
    return null;
  }

  findDownwardRampAt(platformId, x, threshold) {
    for (let i = 0; i < this.ramps.length; i += 1) {
      const r = this.ramps[i];
      if (r.toId === platformId && Math.abs(x - r.x2) <= threshold) {
        return r;
      }
    }
    return null;
  }

  /**
   * Draw all movable terrace loads with subtle depth scaling and contact shadows.
   */
  draw(ctx) {
    for (let i = 0; i < this.loads.length; i += 1) {
      const load = this.loads[i];
      const scale = this.getDepthScale(load.y);
      const hw = (load.width * 0.5) * scale;
      const h = load.height * scale;

      ctx.save();
      // Contact shadow when grounded
      if (load.mode !== "falling") {
        ctx.fillStyle = "rgba(10, 18, 20, 0.34)";
        ctx.beginPath();
        ctx.ellipse(load.x, load.y + 1, hw + 2, 3.2 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.translate(load.x, load.y - h * 0.5);
      ctx.rotate(load.rot);

      if (load.kind === "drum") {
        this.drawDrum(ctx, hw, h * 0.5);
      } else if (load.kind === "sack") {
        this.drawSack(ctx, hw, h * 0.5);
      } else {
        this.drawCrate(ctx, hw, h * 0.5);
      }

      ctx.restore();
    }
  }

  drawDrum(ctx, rx, ry) {
    const r = Math.min(rx, ry);
    ctx.fillStyle = "#2b6f7d";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#183e47";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner brass lid ring + spoke so rolling rotation is clearly visible
    ctx.strokeStyle = "#d9b04c";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.moveTo(-r * 0.78, 0);
    ctx.lineTo(r * 0.78, 0);
    ctx.stroke();

    ctx.fillStyle = "#e6eef0";
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCrate(ctx, hw, hh) {
    ctx.fillStyle = "#5a3d24";
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    ctx.fillStyle = "#916741";
    ctx.fillRect(-hw + 2, -hh + 2, hw * 2 - 4, hh * 2 - 4);

    ctx.strokeStyle = "#472f1b";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-hw + 2, -hh + 2);
    ctx.lineTo(hw - 2, hh - 2);
    ctx.moveTo(hw - 2, -hh + 2);
    ctx.lineTo(-hw + 2, hh - 2);
    ctx.stroke();
  }

  drawSack(ctx, hw, hh) {
    // Tied burlap paddy sack
    ctx.fillStyle = "#9a7c4f";
    ctx.beginPath();
    ctx.ellipse(0, 1, hw, hh * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#bea06f";
    ctx.beginPath();
    ctx.ellipse(-2, -1, hw * 0.72, hh * 0.58, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Twine tie tuft at top
    ctx.fillStyle = "#6b4e2e";
    ctx.fillRect(-4, -hh - 2, 8, 4);
  }
}
