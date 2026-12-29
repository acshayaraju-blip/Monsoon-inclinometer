/**
 * Terrace sluice inclinometer & rotating balance mechanism.
 * Responds to direct player tilt input (Q / E) as well as subtle weight
 * torque when the player walks across the Main Deck or Sluice Bridge.
 * Driven by damped rotational spring physics with hard angle limit stops.
 */
class Inclinometer {
  constructor(config) {
    this.config = config;
    this.cfg = config.INCLINOMETER;
    this.deckY = config.WORLD.PLATFORM_Y;
    this.maxAngleRad = (this.cfg.MAX_ANGLE_DEG * Math.PI) / 180;
    this.reset();
  }

  reset() {
    this.angle = 0;           // radians (negative = left, positive = right)
    this.angularVelocity = 0; // rad/s
    this.inputTorque = 0;
    this.playerTorque = 0;
    this.flowBias = 0;        // -1 (west heavy) .. +1 (east heavy)
    this.status = "BALANCED"; // "BALANCED" | "TILTING" | "CRITICAL"
    this.bobSwing = 0;        // secondary pendulum sway for suspended weights
  }

  getAngleDegrees() {
    return (this.angle * 180) / Math.PI;
  }

  getNormalizedTilt() {
    return Math.max(-1, Math.min(1, this.angle / this.maxAngleRad));
  }

  /**
   * Step rotational physics from player input and player position on deck/bridge.
   */
  update(dt, input, player) {
    const tiltInput = (input.tiltRight ? 1 : 0) - (input.tiltLeft ? 1 : 0);
    this.inputTorque = tiltInput * this.cfg.INPUT_TORQUE;

    // Subtle mechanical weight coupling when standing on Main Deck or Sluice Bridge
    this.playerTorque = 0;
    if (player && player.surfaceType === "platform") {
      const sid = player.currentSurface ? player.currentSurface.id : "";
      if (sid === "main-deck" || sid === "sluice-bridge") {
        const offset = (player.getCenterX() - this.cfg.PIVOT_X) / 220;
        const clampedOffset = Math.max(-1, Math.min(1, offset));
        this.playerTorque = clampedOffset * this.cfg.PLAYER_WEIGHT_TORQUE;
      }
    }

    // Restoring spring toward 0 deg + angular velocity damping
    const restoring = -this.cfg.RESTORING_K * this.angle;
    const damping = -this.cfg.DAMPING * this.angularVelocity;
    const angularAccel = this.inputTorque + this.playerTorque + restoring + damping;

    this.angularVelocity += angularAccel * dt;
    this.angle += this.angularVelocity * dt;

    // Soft/hard rotational limit stops at +/- MAX_ANGLE_DEG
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

    // Secondary swing lag for hanging sluice counterweights
    this.bobSwing += (-this.angularVelocity * 0.25 - this.bobSwing * 6) * dt;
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
   * Draw the timber mounting pedestal, rotating balance beam with suspended
   * vertical counterweights, and central brass inclinometer dial.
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
    // Iron base collar
    ctx.fillStyle = c.IRON;
    ctx.fillRect(cx - 22, this.deckY - 6, 44, 7);

    // 2. Rotating Balance Beam & Hanging Counterweight Bobs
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

    // Brass reinforcement end caps
    ctx.fillStyle = "#c89b3c";
    ctx.fillRect(-armLen, -7, 10, 14);
    ctx.fillRect(armLen - 10, -7, 10, 14);

    // Left & right hanging water-level weights (counter-rotate so they hang vertically)
    this.drawSuspendedWeight(ctx, -armLen + 5, 6, -this.angle + this.bobSwing, this.flowBias < -0.15);
    this.drawSuspendedWeight(ctx, armLen - 5, 6, -this.angle + this.bobSwing, this.flowBias > 0.15);

    ctx.restore();

    // 3. Central Inclinometer Dial Housing
    ctx.save();
    ctx.translate(cx, cy);

    // Outer metallic ring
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

    // Center brass pivot cap
    ctx.fillStyle = "#e6eef0";
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Degree readout & state label
    const degStr = `${this.getAngleDegrees() >= 0 ? "+" : ""}${this.getAngleDegrees().toFixed(1)}°`;
    ctx.textAlign = "center";
    ctx.fillStyle = statusColor;
    ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(this.status, 0, -21);

    ctx.fillStyle = c.TEXT_PRIMARY;
    ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(degStr, 0, -8);

    ctx.restore();

    // 4. Compact horizontal Flow Balance meter just beneath the dial
    const barW = 104;
    const barH = 5;
    const bx = cx - barW / 2;
    const by = cy - r - 14;
    ctx.fillStyle = "rgba(12, 24, 28, 0.72)";
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, barH, 3);
    ctx.fill();

    const midX = cx;
    const indicatorX = midX + this.flowBias * (barW / 2 - 4);
    ctx.fillStyle = "rgba(220, 238, 240, 0.35)";
    ctx.fillRect(midX - 1, by - 1, 2, barH + 2);
    ctx.fillStyle = statusColor;
    ctx.beginPath();
    ctx.arc(indicatorX, by + barH / 2, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawSuspendedWeight(ctx, anchorX, anchorY, counterAngle, active) {
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.rotate(counterAngle);

    // Chain rod
    ctx.strokeStyle = "#8a999e";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 16);
    ctx.stroke();

    // Brass sluice weight / bucket bob
    ctx.fillStyle = active ? "#f5c85b" : "#9c7b3b";
    ctx.beginPath();
    ctx.moveTo(-8, 16);
    ctx.lineTo(8, 16);
    ctx.lineTo(6, 26);
    ctx.lineTo(-6, 26);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#4d3818";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  }
}
