/**
 * Motorized paddy conveyor belt system bridging terrace platforms across the
 * sluice channel. Supports forward (right), backward (left), and stopped modes.
 */
class ConveyorSystem {
  constructor(config) {
    this.config = config;
    this.cfg = config.CONVEYORS;
    this.belts = this.cfg.BELTS || [];
    this.beltIds = new Set(this.belts.map((b) => b.id));
    this.reset();
  }

  reset() {
    this.direction = this.cfg.DEFAULT_DIRECTION; // 1 = FWD, -1 = REV, 0 = STOP
    this.scrollOffset = 0;
    this.rollerAngle = 0;
    this.flashTimer = 0;
    this.reverseCount = 0;
  }

  setDirection(dir) {
    this.direction = Math.max(-1, Math.min(1, Math.sign(dir)));
  }

  /**
   * Reverse belt direction (FWD <-> REV; if stopped, starts in REV).
   * Triggers a brief visual highlight pulse along the belts.
   */
  reverseDirection() {
    this.direction = this.direction === 0 ? -1 : -this.direction;
    this.flashTimer = 0.65;
    this.reverseCount += 1;
  }

  cycleDirection() {
    // FWD (1) -> REV (-1) -> STOP (0) -> FWD (1)
    if (this.direction === 1) {
      this.direction = -1;
    } else if (this.direction === -1) {
      this.direction = 0;
    } else {
      this.direction = 1;
    }
  }

  getDirectionLabel() {
    if (this.direction > 0) {
      return "FWD →";
    }
    if (this.direction < 0) {
      return "REV ←";
    }
    return "STOP ■";
  }

  getStatusColor() {
    if (this.direction > 0) {
      return "#7ee787";
    }
    if (this.direction < 0) {
      return "#f5c85b";
    }
    return "#9aaeb5";
  }

  /**
   * Return the horizontal transport velocity (px/s) for a surface ID.
   */
  getBeltVelocityAt(surfaceId) {
    if (!this.beltIds.has(surfaceId)) {
      return 0;
    }
    return this.direction * this.cfg.BELT_SPEED;
  }

  update(dt) {
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
    }
    const speed = this.direction * this.cfg.BELT_SPEED;
    this.scrollOffset = (this.scrollOffset + speed * dt) % 24;
    this.rollerAngle += (speed * dt) / 7;
  }

  draw(ctx) {
    for (let i = 0; i < this.belts.length; i += 1) {
      this.drawBelt(ctx, this.belts[i]);
    }
  }

  drawBelt(ctx, belt) {
    const w = belt.x2 - belt.x1;
    const h = belt.height || 14;
    const y = belt.y;
    const r = h * 0.5;
    const color = this.getStatusColor();

    ctx.save();

    // Underside shadow
    ctx.fillStyle = "rgba(10, 18, 20, 0.36)";
    ctx.beginPath();
    ctx.roundRect(belt.x1 + 2, y + 4, w - 4, h + 2, r);
    ctx.fill();

    // Steel side frame rail (pulses bright when reversed by inclinometer)
    if (this.flashTimer > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(245, 200, 91, ${(this.flashTimer / 0.65) * 0.9})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(belt.x1 - 4, y - 3, w + 8, h + 6, r + 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = "#2b363b";
    ctx.beginPath();
    ctx.roundRect(belt.x1 - 2, y - 1, w + 4, h + 2, r);
    ctx.fill();

    // Rubber belt body
    ctx.fillStyle = "#1b2429";
    ctx.beginPath();
    ctx.roundRect(belt.x1, y, w, h, r - 1);
    ctx.fill();

    // Animated ribbed treads clipped inside belt
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(belt.x1 + r * 0.6, y + 1, w - r * 1.2, h - 2, 2);
    ctx.clip();

    const spacing = 24;
    const shift = ((this.scrollOffset % spacing) + spacing) % spacing;
    ctx.strokeStyle = this.direction === 0 ? "rgba(160, 180, 186, 0.24)" : "rgba(215, 232, 235, 0.42)";
    ctx.lineWidth = 2;

    for (let x = belt.x1 - spacing + shift; x < belt.x2 + spacing; x += spacing) {
      ctx.beginPath();
      if (this.direction > 0) {
        ctx.moveTo(x - 3, y + 2);
        ctx.lineTo(x + 2, y + h / 2);
        ctx.lineTo(x - 3, y + h - 2);
      } else if (this.direction < 0) {
        ctx.moveTo(x + 3, y + 2);
        ctx.lineTo(x - 2, y + h / 2);
        ctx.lineTo(x + 3, y + h - 2);
      } else {
        ctx.moveTo(x, y + 2);
        ctx.lineTo(x, y + h - 2);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Subtle top contact rim highlight
    ctx.strokeStyle = "rgba(200, 224, 228, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(belt.x1 + r, y);
    ctx.lineTo(belt.x2 - r, y);
    ctx.stroke();

    // Left & right rotating brass drive rollers
    this.drawRoller(ctx, belt.x1 + r * 0.6, y + r, r - 1.5);
    this.drawRoller(ctx, belt.x2 - r * 0.6, y + r, r - 1.5);

    // Tiny center direction indicator lamp
    const midX = (belt.x1 + belt.x2) / 2;
    ctx.fillStyle = "rgba(12, 22, 26, 0.85)";
    ctx.beginPath();
    ctx.roundRect(midX - 9, y + h / 2 - 4, 18, 8, 3);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(midX, y + h / 2, 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawRoller(ctx, cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.rollerAngle);

    ctx.fillStyle = "#b88d3a";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#4d3818";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r + 1, 0);
    ctx.lineTo(r - 1, 0);
    ctx.moveTo(0, -r + 1);
    ctx.lineTo(0, r - 1);
    ctx.stroke();

    ctx.fillStyle = "#222c30";
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
