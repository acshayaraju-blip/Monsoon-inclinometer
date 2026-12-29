/**
 * Basic 2D Canvas rendering system.
 * Uses a fixed logical coordinate space (960 x 540) scaled cleanly for
 * responsive layouts and HiDPI displays via devicePixelRatio.
 */
class Renderer {
  constructor(canvas, config) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.config = config;
    this.logicalWidth = config.CANVAS.LOGICAL_WIDTH;
    this.logicalHeight = config.CANVAS.LOGICAL_HEIGHT;
    this.scale = 1;
    this.dpr = 1;

    this.resize();
  }

  /**
   * Synchronize the backing store resolution with the rendered CSS box
   * and display pixel ratio.
   */
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const cssWidth = Math.max(1, rect.width || this.logicalWidth);
    const cssHeight = Math.max(1, rect.height || this.logicalHeight);
    this.dpr = window.devicePixelRatio || 1;

    this.canvas.width = Math.round(cssWidth * this.dpr);
    this.canvas.height = Math.round(cssHeight * this.dpr);
    this.scale = cssWidth / this.logicalWidth;
  }

  /**
   * Render a complete frame from the current game state.
   */
  render(state) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(
      this.scale * this.dpr,
      0,
      0,
      this.scale * this.dpr,
      0,
      0
    );

    this.clear();
    this.drawBackground();
    if (state.debugGrid) {
      this.drawDebugGrid();
    }
    this.drawTerrain();
    this.drawRain(state.rainDrops);
    this.drawInclinometerPlaceholder(state.inclinometerAngle);
    this.drawCanvasHUD(state);

    if (state.status === "paused") {
      this.drawPausedOverlay();
    }

    ctx.restore();
  }

  clear() {
    this.ctx.clearRect(0, 0, this.logicalWidth, this.logicalHeight);
  }

  drawBackground() {
    const { ctx, logicalWidth: w, logicalHeight: h, config } = this;
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, config.COLORS.SKY_TOP);
    gradient.addColorStop(0.6, config.COLORS.SKY_MID);
    gradient.addColorStop(1, config.COLORS.SKY_BOTTOM);

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }

  drawDebugGrid() {
    const { ctx, logicalWidth: w, logicalHeight: h, config } = this;
    const step = 40;

    ctx.save();
    ctx.strokeStyle = config.COLORS.GRID;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let x = step; x < w; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = step; y < h; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }

    ctx.stroke();

    // Center crosshair
    ctx.strokeStyle = "rgba(91, 192, 222, 0.25)";
    ctx.beginPath();
    ctx.moveTo(w / 2 + 0.5, 0);
    ctx.lineTo(w / 2 + 0.5, h);
    ctx.moveTo(0, h / 2 + 0.5);
    ctx.lineTo(w, h / 2 + 0.5);
    ctx.stroke();
    ctx.restore();
  }

  drawTerrain() {
    const { ctx, logicalWidth: w, logicalHeight: h, config } = this;
    const horizonY = config.WORLD.HORIZON_Y;

    // Distant ridge
    ctx.fillStyle = config.COLORS.RIDGE_FAR;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(140, horizonY - 48);
    ctx.lineTo(290, horizonY - 14);
    ctx.lineTo(480, horizonY - 76);
    ctx.lineTo(660, horizonY - 26);
    ctx.lineTo(830, horizonY - 60);
    ctx.lineTo(w, horizonY - 18);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Near slope / ground base
    ctx.fillStyle = config.COLORS.RIDGE_NEAR;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 26);
    ctx.lineTo(240, horizonY + 6);
    ctx.lineTo(520, horizonY + 34);
    ctx.lineTo(760, horizonY + 12);
    ctx.lineTo(w, horizonY + 38);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Ground platform
    ctx.fillStyle = config.COLORS.GROUND;
    ctx.fillRect(0, config.WORLD.GROUND_Y, w, h - config.WORLD.GROUND_Y);

    // Subtle ground highlight rule
    ctx.strokeStyle = "rgba(148, 210, 224, 0.22)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, config.WORLD.GROUND_Y + 0.5);
    ctx.lineTo(w, config.WORLD.GROUND_Y + 0.5);
    ctx.stroke();
  }

  drawRain(rainDrops) {
    const { ctx, config } = this;
    ctx.save();
    ctx.strokeStyle = config.COLORS.RAIN;
    ctx.lineWidth = 1.25;
    ctx.beginPath();

    for (let i = 0; i < rainDrops.length; i += 1) {
      const drop = rainDrops[i];
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x + drop.vx * 0.028, drop.y + drop.length);
    }

    ctx.stroke();
    ctx.restore();
  }

  /**
   * Placeholder central entity for Phase 1 to verify pivot transforms,
   * rotation rendering, and continuous frame updates.
   */
  drawInclinometerPlaceholder(angleRad) {
    const { ctx, logicalWidth: w, config } = this;
    const cx = w / 2;
    const cy = 248;
    const radius = 84;

    ctx.save();
    ctx.translate(cx, cy);

    // Outer instrument housing
    ctx.fillStyle = config.COLORS.INSTRUMENT_BODY;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = config.COLORS.INSTRUMENT_RING;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Degree tick marks (-60 to +60 degrees)
    ctx.strokeStyle = config.COLORS.INSTRUMENT_TICK;
    for (let deg = -60; deg <= 60; deg += 15) {
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 30 === 0;
      const inner = isMajor ? radius - 18 : radius - 12;
      const outer = radius - 6;

      ctx.lineWidth = isMajor ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.sin(rad) * inner, Math.cos(rad) * inner);
      ctx.lineTo(Math.sin(rad) * outer, Math.cos(rad) * outer);
      ctx.stroke();
    }

    // Horizon reference line inside dial
    ctx.strokeStyle = "rgba(148, 210, 224, 0.25)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(-radius + 16, 0);
    ctx.lineTo(radius - 16, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating pendulum needle
    ctx.save();
    ctx.rotate(angleRad);
    ctx.strokeStyle = config.COLORS.NEEDLE;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(0, radius - 22);
    ctx.stroke();

    ctx.fillStyle = config.COLORS.NEEDLE;
    ctx.beginPath();
    ctx.arc(0, radius - 22, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Center pivot cap
    ctx.fillStyle = config.COLORS.TEXT_PRIMARY;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    // Readout label
    const degValue = ((angleRad * 180) / Math.PI).toFixed(1);
    ctx.fillStyle = config.COLORS.TEXT_MUTED;
    ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = "center";
    ctx.fillText("TILT", 0, -34);

    ctx.fillStyle = config.COLORS.TEXT_PRIMARY;
    ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(`${degValue}°`, 0, -14);

    ctx.restore();
  }

  drawCanvasHUD(state) {
    const { ctx, config } = this;
    ctx.save();
    ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = config.COLORS.TEXT_MUTED;
    ctx.textAlign = "left";
    ctx.fillText(`TIME: ${state.elapsedTime.toFixed(1)}s`, 20, 28);
    ctx.fillText(`FRAME: ${state.frameCount}`, 20, 48);

    ctx.textAlign = "right";
    ctx.fillText(
      `${this.logicalWidth}×${this.logicalHeight} @ ${this.dpr.toFixed(1)}x`,
      this.logicalWidth - 20,
      28
    );
    ctx.restore();
  }

  drawPausedOverlay() {
    const { ctx, logicalWidth: w, logicalHeight: h, config } = this;
    ctx.save();
    ctx.fillStyle = config.COLORS.OVERLAY_BG;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = config.COLORS.TEXT_PRIMARY;
    ctx.font = '600 32px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("PAUSED", w / 2, h / 2 - 8);

    ctx.fillStyle = config.COLORS.TEXT_MUTED;
    ctx.font = '400 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText("Press SPACE or P to resume", w / 2, h / 2 + 24);
    ctx.restore();
  }
}
