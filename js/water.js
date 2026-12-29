/**
 * Monsoon water and runoff hazard system.
 * Features:
 *   1. Dynamic rising/draining sluice water level coupled to storm surges
 *      and inclinometer balance (BALANCED drains runoff faster).
 *   2. Main Deck overflow hazard when water level exceeds OVERFLOW_LEVEL.
 *   3. Periodic telegraphed runoff jet cascades down the West or East terrace
 *      edges that the player must avoid by moving or climbing switchbacks.
 */
class WaterSystem {
  constructor(config) {
    this.config = config;
    this.cfg = config.WATER;
    this.w = config.CANVAS.LOGICAL_WIDTH;
    this.h = config.CANVAS.LOGICAL_HEIGHT;
    this.deckY = config.WORLD.PLATFORM_Y;
    this.reset();
  }

  reset() {
    this.time = 0;
    this.level = this.cfg.BASE_LEVEL; // 0.0 (low) .. 1.0 (peak flood)
    this.waterY = this.computeWaterY();
    this.status = "LOW";              // "LOW" | "RISING" | "HIGH" | "OVERFLOW"
    this.hazardHits = 0;
    this.invulnTimer = 0;
    this.flashTimer = 0;

    // Periodic terrace runoff cascade hazard
    this.runoffCooldown = 4.5;
    this.runoff = {
      phase: "idle", // "idle" | "warn" | "active"
      side: "west",  // "west" | "east"
      x: 185,
      width: 58,
      timer: 0,
    };

    this.splashParticles = [];
  }

  computeWaterY() {
    return this.cfg.MAX_Y - this.level * (this.cfg.MAX_Y - this.cfg.MIN_Y);
  }

  getWaterY() {
    return this.waterY;
  }

  isOverflowing() {
    return this.level >= this.cfg.OVERFLOW_LEVEL;
  }

  getStatusColor() {
    if (this.status === "OVERFLOW") {
      return "#f07171";
    }
    if (this.status === "HIGH") {
      return "#f5c85b";
    }
    if (this.status === "RISING") {
      return "#6fc7d8";
    }
    return "#7ee787";
  }

  /**
   * Advance rising water, storm surges, runoff jets, and player hazard checks.
   */
  update(dt, inclinometer, player) {
    this.time += dt;
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
    }

    // 1. Rising water level driven by monsoon surge + inclinometer drainage
    const surgeWave = Math.sin((this.time / this.cfg.SURGE_PERIOD_SEC) * Math.PI * 2);
    const isBalanced = inclinometer && inclinometer.status === "BALANCED";
    const tiltFactor = inclinometer ? Math.abs(inclinometer.getNormalizedTilt()) : 0;

    // Balanced sluice drains runoff; steep/critical tilt backs up water faster!
    const netRate =
      this.cfg.BASE_RISE_RATE * (0.75 + 0.65 * Math.max(0, surgeWave) + tiltFactor * 0.9) -
      (isBalanced ? this.cfg.BALANCED_DRAIN : 0) -
      (surgeWave < -0.35 ? 0.025 : 0);

    this.level = Math.max(0.08, Math.min(1.0, this.level + netRate * dt));
    this.waterY = this.computeWaterY();

    // Update water status band
    if (this.level >= this.cfg.OVERFLOW_LEVEL) {
      this.status = "OVERFLOW";
    } else if (this.level >= 0.56) {
      this.status = "HIGH";
    } else if (this.level >= 0.34) {
      this.status = "RISING";
    } else {
      this.status = "LOW";
    }

    // 2. Periodic side runoff jet hazard
    this.updateRunoffHazard(dt);

    // 3. Check player collisions with active overflow / runoff hazards
    if (player && this.invulnTimer <= 0) {
      this.checkPlayerHazards(player);
    }

    // 4. Update splash spray particles
    this.updateSplashes(dt);
  }

  updateRunoffHazard(dt) {
    const r = this.runoff;
    if (r.phase === "idle") {
      this.runoffCooldown -= dt;
      if (this.runoffCooldown <= 0) {
        r.phase = "warn";
        r.side = Math.random() < 0.5 ? "west" : "east";
        r.x = r.side === "west" ? 210 : 750;
        r.timer = this.cfg.RUNOFF_WARN_SEC;
      }
      return;
    }

    r.timer -= dt;
    if (r.phase === "warn" && r.timer <= 0) {
      r.phase = "active";
      r.timer = this.cfg.RUNOFF_ACTIVE_SEC;
    } else if (r.phase === "active") {
      // Spawn frothy runoff spray droplets at deck impact
      if (Math.random() < 0.55) {
        this.spawnSplash(r.x + (Math.random() - 0.5) * r.width, this.deckY - 2, (Math.random() - 0.5) * 90);
      }
      if (r.timer <= 0) {
        r.phase = "idle";
        this.runoffCooldown = this.cfg.RUNOFF_INTERVAL;
      }
    }
  }

  checkPlayerHazards(player) {
    const pCx = player.getCenterX();
    const pFootY = player.groundY;
    let hit = false;
    let pushDir = 0;

    // Hazard A: Main Deck overflow floodwater washing across the central sluice
    if (this.isOverflowing() && pFootY >= this.deckY - 4) {
      const floodLeft = 290;
      const floodRight = 670;
      if (pCx >= floodLeft && pCx <= floodRight) {
        hit = true;
        pushDir = pCx < this.w / 2 ? -1 : 1;
      }
    }

    // Hazard B: Active terrace runoff jet rushing down West or East slope
    if (!hit && this.runoff.phase === "active") {
      const r = this.runoff;
      const insideX = Math.abs(pCx - r.x) <= r.width * 0.5 + player.width * 0.28;
      const insideY = pFootY >= 242 && pFootY <= this.deckY + 2;
      if (insideX && insideY) {
        hit = true;
        pushDir = pCx < r.x ? -1 : 1;
      }
    }

    if (hit) {
      this.hazardHits += 1;
      this.invulnTimer = 1.25;
      this.flashTimer = 0.28;
      player.vx = pushDir * 190;
      player.triggerBump(pushDir);
      for (let i = 0; i < 8; i += 1) {
        this.spawnSplash(pCx, pFootY - 8, pushDir * (40 + Math.random() * 80));
      }
    }
  }

  spawnSplash(x, y, vx) {
    this.splashParticles.push({
      x,
      y,
      vx,
      vy: -80 - Math.random() * 90,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.25,
      r: 2 + Math.random() * 2.4,
    });
  }

  updateSplashes(dt) {
    for (let i = this.splashParticles.length - 1; i >= 0; i -= 1) {
      const p = this.splashParticles[i];
      p.life += dt;
      p.vy += 320 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life >= p.maxLife || p.y > this.h + 10) {
        this.splashParticles.splice(i, 1);
      }
    }
  }

  /**
   * Draw active runoff jet cascades, rising floodwater waves, splash spray,
   * and overflow warning overlays.
   */
  draw(ctx) {
    this.drawFlowingChannels(ctx);
    this.drawRunoffJet(ctx);
    this.drawRisingWater(ctx);
    this.drawSplashes(ctx);

    // Subtle red-cyan warning flash when player gets caught by runoff
    if (this.flashTimer > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(91, 192, 222, ${(this.flashTimer / 0.28) * 0.26})`;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.restore();
    }

    // Overflow alert banner along top center when water floods Main Deck
    if (this.isOverflowing()) {
      const pulse = 0.65 + 0.35 * Math.sin(this.time * 7);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = "rgba(38, 14, 16, 0.78)";
      ctx.beginPath();
      ctx.roundRect(this.w / 2 - 122, 12, 244, 24, 6);
      ctx.fill();
      ctx.strokeStyle = "#f07171";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#ffe0e0";
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.fillText("⚠ HIGH WATER — CLIMB TERRACES!", this.w / 2, 28);
      ctx.restore();
    }
  }

  /**
   * Animated flowing monsoon runoff channels spilling across the terrace tiers
   * into the central sluice. Flow speed and brightness intensify with water level.
   */
  drawFlowingChannels(ctx) {
    const flowSpeed = 48 + this.level * 120;
    const alpha = 0.24 + this.level * 0.42;
    const channels = [
      { y: 244, x1: 68, x2: 394, dir: 1 },
      { y: 244, x1: 892, x2: 566, dir: -1 },
      { y: 300, x1: 38, x2: 374, dir: 1 },
      { y: 300, x1: 922, x2: 586, dir: -1 },
      { y: 360, x1: 38, x2: 346, dir: 1 },
      { y: 360, x1: 922, x2: 614, dir: -1 },
    ];

    ctx.save();
    for (let i = 0; i < channels.length; i += 1) {
      const ch = channels[i];
      const left = Math.min(ch.x1, ch.x2);
      const right = Math.max(ch.x1, ch.x2);
      const width = right - left;

      // Wet runoff trough film along terrace lip
      ctx.fillStyle = `rgba(58, 152, 168, ${alpha * 0.65})`;
      ctx.fillRect(left, ch.y - 2, width, 4 + this.level * 2);

      // Animated current streaks moving toward the central sluice channel
      ctx.strokeStyle = `rgba(218, 245, 248, ${alpha})`;
      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      const segSpacing = 44;
      const shift = (this.time * flowSpeed * ch.dir) % segSpacing;

      for (let x = left - segSpacing; x < right + segSpacing; x += segSpacing) {
        const sx = x + ((shift + segSpacing) % segSpacing);
        if (sx < left || sx + 14 > right) {
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(sx, ch.y);
        ctx.lineTo(sx + 14, ch.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawRunoffJet(ctx) {
    const r = this.runoff;
    if (r.phase === "idle") {
      return;
    }

    ctx.save();
    const topY = 236;
    const botY = this.deckY + 6;
    const hw = r.width * 0.5;

    if (r.phase === "warn") {
      const pulse = 0.35 + 0.45 * Math.abs(Math.sin(this.time * 10));
      ctx.fillStyle = `rgba(245, 200, 91, ${pulse * 0.22})`;
      ctx.fillRect(r.x - hw, topY, r.width, botY - topY);

      ctx.strokeStyle = `rgba(245, 200, 91, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(r.x - hw, topY);
      ctx.lineTo(r.x - hw, botY);
      ctx.moveTo(r.x + hw, topY);
      ctx.lineTo(r.x + hw, botY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#f5c85b";
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.fillText("▼ RUNOFF ▼", r.x, topY + 14);
    } else {
      // Active rushing monsoon runoff cascade
      const grad = ctx.createLinearGradient(r.x - hw, 0, r.x + hw, 0);
      grad.addColorStop(0, "rgba(76, 168, 184, 0.15)");
      grad.addColorStop(0.25, "rgba(86, 184, 198, 0.68)");
      grad.addColorStop(0.5, "rgba(218, 245, 248, 0.78)");
      grad.addColorStop(0.75, "rgba(86, 184, 198, 0.68)");
      grad.addColorStop(1, "rgba(76, 168, 184, 0.15)");
      ctx.fillStyle = grad;
      ctx.fillRect(r.x - hw, topY, r.width, botY - topY);

      // Animated falling whitewater streaks
      ctx.strokeStyle = "rgba(235, 250, 252, 0.68)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const sx = r.x - hw + 8 + i * ((r.width - 16) / 5);
        const offset = (this.time * 280 + i * 47) % (botY - topY);
        ctx.beginPath();
        ctx.moveTo(sx, topY + offset);
        ctx.lineTo(sx, Math.min(botY, topY + offset + 28));
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  drawRisingWater(ctx) {
    const wy = this.waterY;
    const isOver = this.isOverflowing();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-20, this.h + 10);
    ctx.lineTo(-20, wy);

    // Undulating monsoon wave crest across the entire lower sluice
    for (let x = -20; x <= this.w + 20; x += 28) {
      const wave =
        Math.sin(x * 0.022 + this.time * 3.4) * (isOver ? 5.5 : 3.2) +
        Math.sin(x * 0.055 - this.time * 2.1) * 2;
      ctx.lineTo(x, wy + wave);
    }

    ctx.lineTo(this.w + 20, this.h + 10);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, wy, 0, this.h);
    if (isOver) {
      grad.addColorStop(0, "rgba(74, 168, 182, 0.72)");
      grad.addColorStop(0.28, "rgba(38, 110, 126, 0.76)");
      grad.addColorStop(1, "rgba(16, 56, 68, 0.88)");
    } else {
      grad.addColorStop(0, "rgba(62, 152, 166, 0.56)");
      grad.addColorStop(0.35, "rgba(30, 92, 108, 0.66)");
      grad.addColorStop(1, "rgba(14, 48, 58, 0.82)");
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp foamy whitewater crest along the rising waterline
    ctx.strokeStyle = isOver ? "rgba(232, 248, 250, 0.88)" : "rgba(205, 236, 240, 0.62)";
    ctx.lineWidth = isOver ? 3.2 : 2.2;
    ctx.beginPath();
    for (let x = -20; x <= this.w + 20; x += 28) {
      const wave =
        Math.sin(x * 0.022 + this.time * 3.4) * (isOver ? 5.5 : 3.2) +
        Math.sin(x * 0.055 - this.time * 2.1) * 2;
      if (x === -20) {
        ctx.moveTo(x, wy + wave);
      } else {
        ctx.lineTo(x, wy + wave);
      }
    }
    ctx.stroke();

    // Extra glowing overflow caution wash on the central Main Deck when flooding
    if (isOver) {
      ctx.fillStyle = "rgba(240, 113, 113, 0.16)";
      ctx.fillRect(290, this.deckY - 6, 380, 12);
    }

    ctx.restore();
  }

  drawSplashes(ctx) {
    ctx.save();
    ctx.fillStyle = "rgba(225, 246, 248, 0.8)";
    for (let i = 0; i < this.splashParticles.length; i += 1) {
      const p = this.splashParticles[i];
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Compact vertical monsoon runoff water gauge on the right edge of the canvas.
   */
  drawGauge(ctx) {
    const gx = this.w - 30;
    const gy = 54;
    const gw = 14;
    const gh = 110;
    const fillH = Math.round(this.level * gh);
    const color = this.getStatusColor();

    ctx.save();
    // Housing
    ctx.fillStyle = "rgba(12, 24, 28, 0.78)";
    ctx.beginPath();
    ctx.roundRect(gx, gy, gw, gh, 4);
    ctx.fill();

    // Water fill rising from bottom
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(gx + 2, gy + gh - fillH + 2, gw - 4, Math.max(0, fillH - 4), 2);
    ctx.fill();

    // Overflow threshold tick line
    const threshY = gy + gh * (1 - this.cfg.OVERFLOW_LEVEL);
    ctx.strokeStyle = "#f07171";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx - 3, threshY);
    ctx.lineTo(gx + gw + 3, threshY);
    ctx.stroke();

    // Outer border
    ctx.strokeStyle = "rgba(210, 232, 236, 0.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(gx, gy, gw, gh, 4);
    ctx.stroke();

    ctx.fillStyle = this.config.COLORS.TEXT_PRIMARY;
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = "right";
    ctx.fillText(`H2O ${Math.round(this.level * 100)}%`, gx - 6, gy + 12);
    ctx.fillStyle = color;
    ctx.fillText(this.status, gx - 6, gy + 24);
    ctx.restore();
  }
}
