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

    this.environment = new EnvironmentRenderer(config);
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

    // Rich hillside paddy sluice backdrop & water channels
    this.environment.drawBackgroundLayers(ctx, state);

    // Animated motorized conveyor belts bridging terrace gaps
    if (state.conveyorSystem) {
      state.conveyorSystem.draw(ctx);
    }

    // Optional debug alignment grid
    if (state.debugGrid) {
      this.drawDebugGrid();
    }

    // Rain falling in front of terraces and sluice gate
    this.drawRain(state.rainDrops);

    // Foreground weathered wooden platform & edge ferns
    this.environment.drawForegroundPlatform(ctx, state);

    // Interactive rotating terrace sluice inclinometer & balance beam
    if (state.inclinometer) {
      state.inclinometer.draw(ctx);
    }

    // Solid wooden crates & boundary stops sitting on the deck
    this.drawColliders(state.colliders);

    // Movable terrace loads (drums, crates, paddy sacks)
    if (state.loadManager) {
      state.loadManager.draw(ctx);
    }

    // Player character walking on the wooden platform
    if (state.player) {
      state.player.draw(ctx);
    }

    // Rising monsoon water, overflow surge, and terrace runoff jet hazards
    if (state.waterSystem) {
      state.waterSystem.draw(ctx);
      state.waterSystem.drawGauge(ctx);
    }

    // Optional debug AABB hitboxes when grid overlay is active
    if (state.debugGrid) {
      this.drawHitboxes(state);
    }

    // Compact easy balancing challenge tracker
    if (state.collisions) {
      state.collisions.drawOverlay(ctx, this.logicalWidth, state.elapsedTime);
    }

    // Minimal canvas HUD
    this.drawCanvasHUD(state);

    if (state.status === "paused") {
      this.drawPausedOverlay();
    }

    ctx.restore();
  }

  clear() {
    this.ctx.clearRect(0, 0, this.logicalWidth, this.logicalHeight);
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
    ctx.strokeStyle = "rgba(111, 199, 216, 0.35)";
    ctx.beginPath();
    ctx.moveTo(w / 2 + 0.5, 0);
    ctx.lineTo(w / 2 + 0.5, h);
    ctx.moveTo(0, h / 2 + 0.5);
    ctx.lineTo(w, h / 2 + 0.5);
    ctx.stroke();
    ctx.restore();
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
      ctx.lineTo(drop.x + drop.vx * 0.026, drop.y + drop.length);
    }

    ctx.stroke();
    ctx.restore();
  }

  /**
   * Compact inclinometer mounted on a wooden pedestal at the center of the
   * platform so the hillside paddy sluice remains clearly visible.
   */
  drawInclinometerPlaceholder(angleRad) {
    const { ctx, logicalWidth: w, config } = this;
    const cx = w / 2;
    const deckY = config.WORLD.PLATFORM_Y;
    const cy = deckY - 62;
    const radius = 48;

    ctx.save();

    // Timber mounting stand anchored to the wooden deck
    ctx.fillStyle = config.COLORS.WOOD_DARK;
    ctx.fillRect(cx - 10, cy + radius - 6, 20, deckY - (cy + radius - 6) + 2);
    ctx.fillStyle = config.COLORS.WOOD_MID;
    ctx.fillRect(cx - 7, cy + radius - 6, 8, deckY - (cy + radius - 6) + 2);
    ctx.fillStyle = config.COLORS.IRON;
    ctx.fillRect(cx - 18, deckY - 5, 36, 6);

    ctx.translate(cx, cy);

    // Outer instrument housing
    ctx.fillStyle = "rgba(18, 34, 42, 0.90)";
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = config.COLORS.INSTRUMENT_RING;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Degree tick marks (-60 to +60 degrees)
    ctx.strokeStyle = config.COLORS.INSTRUMENT_TICK;
    for (let deg = -60; deg <= 60; deg += 15) {
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 30 === 0;
      const inner = isMajor ? radius - 11 : radius - 7;
      const outer = radius - 3;

      ctx.lineWidth = isMajor ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(Math.sin(rad) * inner, Math.cos(rad) * inner);
      ctx.lineTo(Math.sin(rad) * outer, Math.cos(rad) * outer);
      ctx.stroke();
    }

    // Horizon reference line inside dial
    ctx.strokeStyle = "rgba(186, 224, 232, 0.25)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(-radius + 10, 0);
    ctx.lineTo(radius - 10, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating pendulum needle
    ctx.save();
    ctx.rotate(angleRad);
    ctx.strokeStyle = config.COLORS.NEEDLE;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, radius - 13);
    ctx.stroke();

    ctx.fillStyle = config.COLORS.NEEDLE;
    ctx.beginPath();
    ctx.arc(0, radius - 13, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Center pivot cap
    ctx.fillStyle = config.COLORS.TEXT_PRIMARY;
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Readout label
    const degValue = ((angleRad * 180) / Math.PI).toFixed(1);
    ctx.fillStyle = config.COLORS.TEXT_MUTED;
    ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = "center";
    ctx.fillText("TILT", 0, -24);

    ctx.fillStyle = config.COLORS.TEXT_PRIMARY;
    ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(`${degValue}°`, 0, -10);

    ctx.restore();
  }

  drawColliders(colliders) {
    if (!colliders || !colliders.length) {
      return;
    }

    const { ctx, config } = this;
    ctx.save();

    for (let i = 0; i < colliders.length; i += 1) {
      const box = colliders[i];
      if (box.kind !== "crate") {
        continue;
      }

      // Grounded shadow
      ctx.fillStyle = "rgba(10, 18, 20, 0.36)";
      ctx.fillRect(box.x + 2, box.y + box.height - 2, box.width - 2, 5);

      // Crate body
      ctx.fillStyle = config.COLORS.WOOD_DARK;
      ctx.fillRect(box.x, box.y, box.width, box.height);
      ctx.fillStyle = config.COLORS.WOOD_MID;
      ctx.fillRect(box.x + 3, box.y + 3, box.width - 6, box.height - 6);

      // Diagonal wooden brace slat
      ctx.strokeStyle = config.COLORS.WOOD_LIGHT;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(box.x + 4, box.y + box.height - 4);
      ctx.lineTo(box.x + box.width - 4, box.y + 4);
      ctx.stroke();

      // Top lid bevel highlight
      ctx.fillStyle = config.COLORS.WOOD_LIGHT;
      ctx.fillRect(box.x, box.y, box.width, 4);

      // Corner iron rivets
      ctx.fillStyle = config.COLORS.IRON;
      ctx.fillRect(box.x + 2, box.y + 2, 3, 3);
      ctx.fillRect(box.x + box.width - 5, box.y + 2, 3, 3);
      ctx.fillRect(box.x + 2, box.y + box.height - 5, 3, 3);
      ctx.fillRect(box.x + box.width - 5, box.y + box.height - 5, 3, 3);
    }

    ctx.restore();
  }

  drawHitboxes(state) {
    const { ctx, config } = this;
    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);

    // Solid obstacle hitboxes
    ctx.strokeStyle = config.COLORS.HITBOX_SOLID;
    for (let i = 0; i < state.colliders.length; i += 1) {
      const box = state.colliders[i];
      ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.width, box.height);
    }

    // Walkable terrace platform lines
    ctx.setLineDash([]);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = config.COLORS.PLATFORM_DEBUG;
    const platforms = config.PLATFORMS || [];
    for (let i = 0; i < platforms.length; i += 1) {
      const p = platforms[i];
      ctx.beginPath();
      ctx.moveTo(p.x1, p.y);
      ctx.lineTo(p.x2, p.y);
      ctx.stroke();
    }

    // Steep switchback ramp lines
    ctx.strokeStyle = config.COLORS.RAMP_DEBUG;
    const ramps = config.RAMPS || [];
    for (let i = 0; i < ramps.length; i += 1) {
      const r = ramps[i];
      ctx.beginPath();
      ctx.moveTo(r.x1, r.y1);
      ctx.lineTo(r.x2, r.y2);
      ctx.stroke();
    }

    // Terrace load hitboxes
    if (state.loadManager) {
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = "#f5c85b";
      const loads = state.loadManager.loads;
      for (let i = 0; i < loads.length; i += 1) {
        const lb = state.loadManager.getLoadBounds(loads[i]);
        ctx.strokeRect(lb.x + 0.5, lb.y + 0.5, lb.width, lb.height);
      }
    }

    // Player hitbox
    if (state.player) {
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.6;
      const pb = state.player.getBounds();
      ctx.strokeStyle = config.COLORS.HITBOX_PLAYER;
      ctx.strokeRect(pb.x + 0.5, pb.y + 0.5, pb.width, pb.height);
    }

    ctx.setLineDash([]);
    ctx.restore();
  }

  drawCanvasHUD(state) {
    const { ctx, config } = this;
    ctx.save();
    ctx.shadowColor = "rgba(8, 18, 22, 0.7)";
    ctx.shadowBlur = 4;
    ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = config.COLORS.TEXT_PRIMARY;
    ctx.textAlign = "left";
    ctx.fillText(`TIME: ${state.elapsedTime.toFixed(1)}s`, 18, 24);
    ctx.fillText(`FRAME: ${state.frameCount}`, 18, 42);
    if (state.player && state.player.currentSurface) {
      ctx.fillStyle = "#f5c85b";
      ctx.fillText(`PATH: ${state.player.currentSurface.label}`, 18, 60);
    }
    if (state.inclinometer) {
      const inc = state.inclinometer;
      const deg = inc.getAngleDegrees();
      ctx.fillStyle = inc.getStatusColor();
      ctx.fillText(
        `SLUICE: ${deg >= 0 ? "+" : ""}${deg.toFixed(1)}° [${inc.status}]`,
        18,
        78
      );
      ctx.fillStyle = config.COLORS.TEXT_PRIMARY;
      const drops = state.loadManager ? state.loadManager.droppedCount : 0;
      ctx.fillText(
        `BALANCE: ${inc.balanceStreak.toFixed(1)}s  BEST: ${inc.bestStreak.toFixed(1)}s  TIPS: ${inc.tipsCount + drops}`,
        18,
        96
      );
    }
    if (state.conveyorSystem) {
      ctx.fillStyle = state.conveyorSystem.getStatusColor();
      ctx.fillText(
        `BELT: ${state.conveyorSystem.getDirectionLabel()}`,
        18,
        114
      );
    }
    if (state.inclinometer) {
      const inc = state.inclinometer;
      ctx.fillStyle = inc.reverseFlashTimer > 0 ? "#f5c85b" : "#6fc7d8";
      ctx.fillText(
        `ACT: ${inc.activationCount} (rev in ${inc.getActivationsUntilReverse()})`,
        18,
        132
      );
    }
    if (state.waterSystem) {
      ctx.fillStyle = state.waterSystem.getStatusColor();
      ctx.fillText(
        `RUNOFF: ${state.waterSystem.status} (${state.waterSystem.hazardHits} hits)`,
        18,
        150
      );
    }
    if (state.debugGrid && state.player) {
      ctx.fillStyle = "#7ee787";
      ctx.fillText(
        `PLAYER: x=${Math.round(state.player.x)} y=${Math.round(state.player.groundY)} [${state.player.state}]`,
        18,
        168
      );
      ctx.fillStyle = config.COLORS.TEXT_PRIMARY;
    }

    ctx.textAlign = "right";
    ctx.fillText(
      `${this.logicalWidth}×${this.logicalHeight} @ ${this.dpr.toFixed(1)}x`,
      this.logicalWidth - 18,
      24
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
