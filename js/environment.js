/**
 * Procedural 2D Canvas renderer for the hillside paddy sluice environment.
 * Layers back-to-front:
 *   1. Monsoon sky & drifting clouds
 *   2. Distant mountains, valley mist, and forested ridge silhouettes
 *   3. Stepped green rice terraces (earthen bunds, reflective water, swaying rice)
 *   4. Side feeder channels & central carved-stone water channel with animated flow
 *   5. Timber & stone sluice gate structure
 *   6. Weathered foreground wooden platform, pilings, and railings
 *   7. Natural bank foliage, mossy boulders, and raindrop ripples
 */
class EnvironmentRenderer {
  constructor(config) {
    this.config = config;
    this.w = config.CANVAS.LOGICAL_WIDTH;
    this.h = config.CANVAS.LOGICAL_HEIGHT;

    // Pre-generate deterministic terrace geometry and foliage clusters so
    // nothing jitters from frame to frame.
    this.leftTrees = this.buildTreeCluster(18, 340, 212, 16, 1.0);
    this.rightTrees = this.buildTreeCluster(615, 948, 210, 17, 1.0);
    this.terraceLayers = this.buildTerraces();
    this.channelStones = this.buildChannelStones();
    this.ferns = this.buildFerns();
  }

  seededRandom(seed) {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  buildTreeCluster(startX, endX, baseY, count, scale) {
    const trees = [];
    for (let i = 0; i < count; i += 1) {
      const t = count > 1 ? i / (count - 1) : 0.5;
      const r1 = this.seededRandom(i * 7.3 + startX);
      const r2 = this.seededRandom(i * 13.1 + endX);
      const x = startX + t * (endX - startX) + (r1 - 0.5) * 20;
      const height = (22 + r2 * 26) * scale;
      const width = (14 + r1 * 14) * scale;
      const isPalm = r2 > 0.72;
      trees.push({ x, y: baseY + (r1 - 0.5) * 14, height, width, isPalm, seed: r1 });
    }
    return trees;
  }

  /**
   * Sculpted hillside terraces cascading down both sides of the central channel.
   * Each tier stores its vertical span, curve profile, and color tint.
   */
  buildTerraces() {
    return [
      {
        side: "left",
        yTop: 214,
        yBot: 256,
        innerTop: 432,
        innerBot: 416,
        bulge: -14,
        shade: 0.0,
        stalkRows: 2,
        stalkLen: 8,
        feederY: 244,
      },
      {
        side: "right",
        yTop: 212,
        yBot: 254,
        innerTop: 528,
        innerBot: 546,
        bulge: -12,
        shade: 0.05,
        stalkRows: 2,
        stalkLen: 8,
        feederY: 242,
      },
      {
        side: "left",
        yTop: 252,
        yBot: 302,
        innerTop: 418,
        innerBot: 398,
        bulge: -18,
        shade: 0.25,
        stalkRows: 3,
        stalkLen: 10,
        feederY: 290,
      },
      {
        side: "right",
        yTop: 250,
        yBot: 300,
        innerTop: 544,
        innerBot: 564,
        bulge: -16,
        shade: 0.22,
        stalkRows: 3,
        stalkLen: 10,
        feederY: 288,
      },
      {
        side: "left",
        yTop: 298,
        yBot: 356,
        innerTop: 396,
        innerBot: 368,
        bulge: -22,
        shade: 0.55,
        stalkRows: 3,
        stalkLen: 13,
        feederY: 342,
      },
      {
        side: "right",
        yTop: 296,
        yBot: 356,
        innerTop: 566,
        innerBot: 594,
        bulge: -20,
        shade: 0.52,
        stalkRows: 3,
        stalkLen: 13,
        feederY: 342,
      },
      {
        side: "left",
        yTop: 352,
        yBot: 422,
        innerTop: 366,
        innerBot: 326,
        bulge: -24,
        shade: 0.88,
        stalkRows: 4,
        stalkLen: 16,
        feederY: 400,
      },
      {
        side: "right",
        yTop: 352,
        yBot: 422,
        innerTop: 596,
        innerBot: 636,
        bulge: -22,
        shade: 0.85,
        stalkRows: 4,
        stalkLen: 16,
        feederY: 400,
      },
    ];
  }

  buildChannelStones() {
    const stones = [];
    for (let i = 0; i < 14; i += 1) {
      const t = i / 13;
      const y = 240 + t * 188;
      const halfWidth = 34 + t * 124;
      const r = this.seededRandom(i * 19.7 + 3.1);
      stones.push({
        side: -1,
        x: this.w / 2 - halfWidth - 6 - r * 8,
        y,
        rx: 10 + t * 10 + r * 6,
        ry: 6 + t * 5 + r * 3,
        rot: (r - 0.5) * 0.35,
      });
      const r2 = this.seededRandom(i * 23.3 + 9.4);
      stones.push({
        side: 1,
        x: this.w / 2 + halfWidth + 6 + r2 * 8,
        y,
        rx: 10 + t * 10 + r2 * 6,
        ry: 6 + t * 5 + r2 * 3,
        rot: (r2 - 0.5) * 0.35,
      });
    }
    return stones;
  }

  buildFerns() {
    return [
      { x: 42, y: 426, scale: 1.15, side: 1 },
      { x: 104, y: 430, scale: 0.85, side: -1 },
      { x: 256, y: 428, scale: 0.9, side: 1 },
      { x: 710, y: 428, scale: 0.92, side: -1 },
      { x: 860, y: 430, scale: 0.95, side: 1 },
      { x: 922, y: 426, scale: 1.18, side: -1 },
    ];
  }

  /**
   * Render all background and midground environment layers.
   */
  drawBackgroundLayers(ctx, state) {
    const t = state.elapsedTime;
    this.drawSky(ctx);
    this.drawClouds(ctx, state.clouds);
    this.drawMountains(ctx, t);
    this.drawMistBand(ctx, 188, 44, t * 8, this.config.COLORS.MIST);
    this.drawValleySlopeBackdrop(ctx);
    this.drawTerraces(ctx, t);
    this.drawFeederSpills(ctx, t);
    this.drawMainChannel(ctx, t, state.ripples);
    this.drawSluiceGate(ctx, t);
    this.drawWalkableTerraceStructures(ctx, t);
    this.drawForegroundBanks(ctx, t);
  }

  /**
   * Draw walkable stone-and-timber terrace platforms, the upper sluice
   * footbridge, and the steep zigzag switchback stair-ramps connecting them.
   */
  drawWalkableTerraceStructures(ctx, t) {
    const { config } = this;
    const platforms = config.PLATFORMS || [];
    const ramps = config.RAMPS || [];

    // Draw horizontal terrace ledges & central footbridge first
    for (let i = 0; i < platforms.length; i += 1) {
      const p = platforms[i];
      if (p.kind === "deck" || p.kind === "conveyor") {
        continue; // Rendered by foreground / ConveyorSystem
      }
      if (p.kind === "bridge") {
        this.drawSluiceBridge(ctx, p);
      } else {
        this.drawTerraceLedge(ctx, p);
      }
    }

    // Draw steep switchback ramps connecting each tier
    for (let i = 0; i < ramps.length; i += 1) {
      this.drawSwitchbackRamp(ctx, ramps[i], t);
    }
  }

  drawTerraceLedge(ctx, p) {
    const { config } = this;
    const width = p.x2 - p.x1;
    const lipH = 10;

    ctx.save();
    // Subtle underside shadow grounding the terrace walkway on the slope
    ctx.fillStyle = "rgba(18, 28, 20, 0.34)";
    ctx.fillRect(p.x1, p.y + lipH - 1, width, 6);

    // Timber retaining face
    ctx.fillStyle = config.COLORS.WOOD_DARK;
    ctx.fillRect(p.x1, p.y + 3, width, lipH - 2);
    ctx.fillStyle = config.COLORS.WOOD_MID;
    ctx.fillRect(p.x1 + 2, p.y + 1, width - 4, 5);

    // Top walkable plank edge highlight
    ctx.fillStyle = config.COLORS.WOOD_LIGHT;
    ctx.fillRect(p.x1, p.y - 2, width, 4);

    // Vertical support stakes & low rope posts
    const stakeSpacing = 62;
    for (let x = p.x1 + 12; x <= p.x2 - 12; x += stakeSpacing) {
      ctx.fillStyle = config.COLORS.WOOD_DARK;
      ctx.fillRect(x - 3, p.y - 12, 6, 22);
      ctx.fillStyle = config.COLORS.WOOD_MID;
      ctx.fillRect(x - 2, p.y - 12, 3, 18);
    }

    // Thin wet safety rope connecting stakes along the back edge
    ctx.strokeStyle = "rgba(196, 168, 120, 0.55)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(p.x1 + 12, p.y - 10);
    ctx.lineTo(p.x2 - 12, p.y - 10);
    ctx.stroke();

    // Small wooden plank seams
    ctx.strokeStyle = config.COLORS.WOOD_GRAIN;
    ctx.lineWidth = 1;
    for (let x = p.x1 + 28; x < p.x2; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, p.y - 2);
      ctx.lineTo(x, p.y + lipH);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawSluiceBridge(ctx, p) {
    const { config } = this;
    const width = p.x2 - p.x1;

    ctx.save();
    // Bridge shadow cast over the sluice channel
    ctx.fillStyle = "rgba(12, 24, 28, 0.36)";
    ctx.fillRect(p.x1, p.y + 8, width, 10);

    // Structural arch/beam beneath the crossing deck
    ctx.fillStyle = config.COLORS.WOOD_DARK;
    ctx.fillRect(p.x1, p.y + 2, width, 10);
    ctx.fillStyle = config.COLORS.WOOD_MID;
    ctx.fillRect(p.x1, p.y, width, 6);
    ctx.fillStyle = config.COLORS.WOOD_LIGHT;
    ctx.fillRect(p.x1, p.y - 2, width, 3);

    // Side safety rope handrail across the sluice
    const postCount = 5;
    for (let i = 0; i < postCount; i += 1) {
      const px = p.x1 + (i / (postCount - 1)) * width;
      ctx.fillStyle = config.COLORS.WOOD_DARK;
      ctx.fillRect(px - 3, p.y - 22, 6, 26);
      ctx.fillStyle = config.COLORS.WOOD_MID;
      ctx.fillRect(px - 2, p.y - 22, 3, 22);
    }

    ctx.strokeStyle = "rgba(212, 184, 134, 0.72)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x1, p.y - 18);
    ctx.quadraticCurveTo((p.x1 + p.x2) / 2, p.y - 13, p.x2, p.y - 18);
    ctx.stroke();

    // Vertical slats/spindles along top beam
    ctx.strokeStyle = config.COLORS.WOOD_GRAIN;
    ctx.lineWidth = 1.2;
    for (let x = p.x1 + 16; x < p.x2; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, p.y - 2);
      ctx.lineTo(x, p.y + 11);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawSwitchbackRamp(ctx, ramp, t) {
    const { config } = this;
    const dx = ramp.x2 - ramp.x1;
    const dy = ramp.y2 - ramp.y1;
    const stepCount = 9;

    ctx.save();

    // Soft cast shadow under sloped ramp stringer
    ctx.strokeStyle = "rgba(15, 22, 18, 0.38)";
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ramp.x1, ramp.y1 + 5);
    ctx.lineTo(ramp.x2, ramp.y2 + 5);
    ctx.stroke();

    // Main sloped wooden stringer beam
    ctx.strokeStyle = config.COLORS.WOOD_DARK;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(ramp.x1, ramp.y1 + 2);
    ctx.lineTo(ramp.x2, ramp.y2 + 2);
    ctx.stroke();

    ctx.strokeStyle = config.COLORS.WOOD_MID;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(ramp.x1, ramp.y1);
    ctx.lineTo(ramp.x2, ramp.y2);
    ctx.stroke();

    // Stepped stone-and-timber tread slats for clear switchback readability
    for (let i = 0; i <= stepCount; i += 1) {
      const f = i / stepCount;
      const sx = ramp.x1 + dx * f;
      const sy = ramp.y1 + dy * f;

      ctx.fillStyle = i % 2 === 0 ? config.COLORS.WOOD_LIGHT : "#a07a52";
      ctx.fillRect(sx - 8, sy - 3, 16, 4);
      ctx.fillStyle = config.COLORS.WOOD_DARK;
      ctx.fillRect(sx - 8, sy + 1, 16, 2);
    }

    // Rustic diagonal rope handrail posts
    ctx.fillStyle = config.COLORS.WOOD_DARK;
    ctx.fillRect(ramp.x1 - 3, ramp.y1 - 24, 6, 26);
    ctx.fillRect(ramp.x2 - 3, ramp.y2 - 24, 6, 26);
    ctx.strokeStyle = "rgba(212, 184, 134, 0.72)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(ramp.x1, ramp.y1 - 20);
    ctx.lineTo(ramp.x2, ramp.y2 - 20);
    ctx.stroke();

    // Subtle pulsing amber chevron marker at bottom entry & top exit
    const pulse = 0.55 + 0.35 * Math.sin(t * 3.8 + ramp.x1 * 0.05);
    ctx.save();
    ctx.strokeStyle = config.COLORS.MARKER_GLOW;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Up chevron near bottom entry
    const upY = ramp.y1 - 12 - Math.sin(t * 3.8) * 2;
    ctx.beginPath();
    ctx.moveTo(ramp.x1 - 5, upY + 3);
    ctx.lineTo(ramp.x1, upY - 2);
    ctx.lineTo(ramp.x1 + 5, upY + 3);
    ctx.stroke();

    // Down chevron near top entry
    const dnY = ramp.y2 - 12 + Math.sin(t * 3.8) * 2;
    ctx.beginPath();
    ctx.moveTo(ramp.x2 - 5, dnY - 3);
    ctx.lineTo(ramp.x2, dnY + 2);
    ctx.lineTo(ramp.x2 + 5, dnY - 3);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  /**
   * Render foreground wooden deck, pilings, railings, and edge foliage
   * that sit closest to the viewer.
   */
  drawForegroundPlatform(ctx, state) {
    const t = state.elapsedTime;
    this.drawWoodenPlatform(ctx, t);
    this.drawBankFerns(ctx, t);
  }

  drawSky(ctx) {
    const { w, h, config } = this;
    const grad = ctx.createLinearGradient(0, 0, 0, 260);
    grad.addColorStop(0, config.COLORS.SKY_TOP);
    grad.addColorStop(0.55, config.COLORS.SKY_MID);
    grad.addColorStop(1, config.COLORS.SKY_HORIZON);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Soft diffuse glow peeking through monsoon overcast behind the saddle
    const glow = ctx.createRadialGradient(w * 0.5, 195, 20, w * 0.5, 195, 340);
    glow.addColorStop(0, config.COLORS.SKY_GLOW);
    glow.addColorStop(1, "rgba(218, 233, 224, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, 300);
  }

  drawClouds(ctx, clouds) {
    if (!clouds || !clouds.length) {
      return;
    }

    const { config } = this;
    ctx.save();
    for (let i = 0; i < clouds.length; i += 1) {
      const c = clouds[i];
      ctx.fillStyle = config.COLORS.CLOUD_DARK;
      this.drawCloudShape(ctx, c.x, c.y + 6, c.width, c.height);
      ctx.fillStyle = config.COLORS.CLOUD_LIGHT;
      this.drawCloudShape(ctx, c.x - 4, c.y, c.width * 0.96, c.height * 0.88);
    }
    ctx.restore();
  }

  drawCloudShape(ctx, x, y, width, height) {
    ctx.beginPath();
    ctx.ellipse(x, y, width * 0.42, height * 0.48, 0, 0, Math.PI * 2);
    ctx.ellipse(x - width * 0.25, y + height * 0.12, width * 0.28, height * 0.36, 0, 0, Math.PI * 2);
    ctx.ellipse(x + width * 0.26, y + height * 0.1, width * 0.3, height * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawMountains(ctx, t) {
    const { w, h, config } = this;

    // Far hazy Western Ghats range
    ctx.fillStyle = config.COLORS.MOUNTAIN_FAR;
    ctx.beginPath();
    ctx.moveTo(0, 210);
    ctx.quadraticCurveTo(95, 118, 215, 148);
    ctx.quadraticCurveTo(310, 174, 395, 110);
    ctx.quadraticCurveTo(485, 62, 575, 128);
    ctx.quadraticCurveTo(665, 168, 765, 108);
    ctx.quadraticCurveTo(865, 68, w, 152);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Soft mist separating far and mid peaks
    this.drawMistBand(ctx, 158, 38, -t * 5, config.COLORS.MIST_SOFT);

    // Mid forested mountain ridge
    ctx.fillStyle = config.COLORS.MOUNTAIN_MID;
    ctx.beginPath();
    ctx.moveTo(0, 224);
    ctx.quadraticCurveTo(110, 134, 240, 176);
    ctx.quadraticCurveTo(355, 206, 448, 166);
    ctx.quadraticCurveTo(510, 146, 568, 174);
    ctx.quadraticCurveTo(680, 218, 800, 148);
    ctx.quadraticCurveTo(890, 118, w, 172);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Near lush hillside crest cradling the paddy saddle
    ctx.fillStyle = config.COLORS.MOUNTAIN_NEAR;
    ctx.beginPath();
    ctx.moveTo(0, 212);
    ctx.quadraticCurveTo(160, 168, 345, 208);
    ctx.quadraticCurveTo(480, 232, 620, 206);
    ctx.quadraticCurveTo(790, 166, w, 208);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Subtle tree & coconut palm silhouettes on left and right crests
    this.drawTrees(ctx, this.leftTrees, t);
    this.drawTrees(ctx, this.rightTrees, t);
  }

  drawTrees(ctx, trees, t) {
    ctx.save();
    ctx.fillStyle = this.config.COLORS.TREE_SILHOUETTE;
    ctx.strokeStyle = this.config.COLORS.TREE_SILHOUETTE;

    for (let i = 0; i < trees.length; i += 1) {
      const tr = trees[i];
      const sway = Math.sin(t * 0.9 + tr.seed * 6.28) * 1.6;

      if (tr.isPalm) {
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(tr.x, tr.y + 8);
        ctx.quadraticCurveTo(tr.x + sway * 0.6, tr.y - tr.height * 0.55, tr.x + sway * 1.5, tr.y - tr.height);
        ctx.stroke();

        const tx = tr.x + sway * 1.5;
        const ty = tr.y - tr.height;
        ctx.lineWidth = 1.8;
        for (let f = -2; f <= 2; f += 1) {
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.quadraticCurveTo(tx + f * 9, ty - 6 + Math.abs(f) * 2, tx + f * 15, ty + 6 + Math.abs(f) * 3);
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.ellipse(tr.x + sway * 0.4, tr.y - tr.height * 0.35, tr.width * 0.62, tr.height * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawMistBand(ctx, centerY, thickness, offset, color) {
    const { w } = this;
    ctx.save();
    const grad = ctx.createLinearGradient(0, centerY - thickness, 0, centerY + thickness);
    grad.addColorStop(0, "rgba(186, 212, 210, 0)");
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, "rgba(186, 212, 210, 0)");
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(-40, centerY + thickness);
    for (let x = -40; x <= w + 60; x += 120) {
      const wave = Math.sin((x + offset) * 0.012) * 10;
      ctx.lineTo(x, centerY - thickness * 0.5 + wave);
    }
    ctx.lineTo(w + 60, centerY + thickness);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawValleySlopeBackdrop(ctx) {
    const { w, h, config } = this;
    const grad = ctx.createLinearGradient(0, 210, 0, 440);
    grad.addColorStop(0, config.COLORS.TERRACE_GRASS_DEEP);
    grad.addColorStop(1, "#254b27");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 215, w, h - 215);
  }

  drawTerraces(ctx, t) {
    const { w, config } = this;

    for (let i = 0; i < this.terraceLayers.length; i += 1) {
      const tier = this.terraceLayers[i];
      const isLeft = tier.side === "left";
      const outerX = isLeft ? -10 : w + 10;
      const midX = isLeft ? tier.innerTop * 0.52 : w - (w - tier.innerTop) * 0.52;

      ctx.save();

      // Build paddy basin surface path
      ctx.beginPath();
      ctx.moveTo(outerX, tier.yTop);
      ctx.quadraticCurveTo(midX, tier.yTop + tier.bulge, tier.innerTop, tier.yTop + 8);
      ctx.lineTo(tier.innerBot, tier.yBot + 8);
      ctx.quadraticCurveTo(midX, tier.yBot + tier.bulge + 4, outerX, tier.yBot);
      ctx.closePath();

      // Base wet terrace grass gradient
      const fillGrad = ctx.createLinearGradient(0, tier.yTop, 0, tier.yBot);
      fillGrad.addColorStop(0, tier.shade > 0.4 ? config.COLORS.TERRACE_GRASS_TOP : config.COLORS.TERRACE_GRASS_MID);
      fillGrad.addColorStop(1, config.COLORS.TERRACE_GRASS_DEEP);
      ctx.fillStyle = fillGrad;
      ctx.fill();

      // Reflective monsoon water sheen inside each paddy terrace
      ctx.save();
      ctx.clip();
      const waterGrad = ctx.createLinearGradient(0, tier.yTop - 6, 0, tier.yBot + 6);
      waterGrad.addColorStop(0, config.COLORS.TERRACE_WATER_LIGHT);
      waterGrad.addColorStop(0.55, config.COLORS.TERRACE_WATER_DARK);
      waterGrad.addColorStop(1, "rgba(28, 60, 48, 0.25)");
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, tier.yTop - 20, w, tier.yBot - tier.yTop + 40);

      // Gentle breeze shimmer bands
      ctx.strokeStyle = "rgba(220, 240, 238, 0.14)";
      ctx.lineWidth = 1.4;
      for (let s = 0; s < 3; s += 1) {
        const sy = tier.yTop + 10 + s * ((tier.yBot - tier.yTop) / 3.4);
        const shift = Math.sin(t * 1.4 + i + s * 1.7) * 14;
        const sxStart = isLeft ? 40 + shift : tier.innerTop + 30 + shift;
        ctx.beginPath();
        ctx.moveTo(sxStart, sy);
        ctx.lineTo(sxStart + 80, sy + 2);
        ctx.stroke();
      }

      // Lush swaying green rice stalk rows
      this.drawRiceStalks(ctx, tier, i, t);
      ctx.restore();

      // Earthen terrace bund wall (retaining lip)
      ctx.strokeStyle = config.COLORS.BUND_SHADOW;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(outerX, tier.yBot + 3);
      ctx.quadraticCurveTo(midX, tier.yBot + tier.bulge + 7, tier.innerBot, tier.yBot + 11);
      ctx.stroke();

      ctx.strokeStyle = config.COLORS.BUND_SIDE;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(outerX, tier.yBot + 1);
      ctx.quadraticCurveTo(midX, tier.yBot + tier.bulge + 5, tier.innerBot, tier.yBot + 9);
      ctx.stroke();

      ctx.strokeStyle = config.COLORS.BUND_TOP;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(outerX, tier.yBot - 2);
      ctx.quadraticCurveTo(midX, tier.yBot + tier.bulge + 2, tier.innerBot, tier.yBot + 6);
      ctx.stroke();

      ctx.restore();
    }
  }

  drawRiceStalks(ctx, tier, tierIdx, t) {
    const { w, config } = this;
    const isLeft = tier.side === "left";
    const startX = isLeft ? 10 : tier.innerBot + 12;
    const endX = isLeft ? tier.innerBot - 12 : w - 10;
    const span = Math.max(40, endX - startX);
    const stepX = 11 - Math.min(3, tierIdx * 0.25);

    ctx.lineCap = "round";
    for (let row = 0; row < tier.stalkRows; row += 1) {
      const rowT = (row + 0.5) / tier.stalkRows;
      const baseY = tier.yTop + rowT * (tier.yBot - tier.yTop - 6);
      ctx.strokeStyle = row % 2 === 0 ? config.COLORS.STALK_BRIGHT : config.COLORS.STALK_MID;
      ctx.lineWidth = 1.4 + rowT * 0.7;

      ctx.beginPath();
      for (let x = startX; x <= endX; x += stepX) {
        const u = (x - startX) / span;
        const curveY = Math.sin(u * Math.PI) * tier.bulge * 0.55;
        const sway = Math.sin(t * 2.2 + x * 0.045 + tierIdx * 0.9) * (2.2 + rowT * 2.4);
        const h = tier.stalkLen * (0.85 + 0.28 * ((x + row * 7) % 3) / 2);
        const y = baseY + curveY;

        ctx.moveTo(x, y + 4);
        ctx.quadraticCurveTo(x + sway * 0.4, y - h * 0.45, x + sway, y - h);
      }
      ctx.stroke();
    }
  }

  /**
   * Small water spills cascading from the rice terrace bunds into the
   * central stone sluice channel.
   */
  drawFeederSpills(ctx, t) {
    const { config } = this;
    ctx.save();
    for (let i = 0; i < this.terraceLayers.length; i += 1) {
      const tier = this.terraceLayers[i];
      const isLeft = tier.side === "left";
      const x = isLeft ? tier.innerBot - 2 : tier.innerBot + 2;
      const dir = isLeft ? 1 : -1;
      const y = tier.feederY;
      const pulse = 0.7 + 0.3 * Math.sin(t * 5 + i * 1.3);

      // Narrow channel notch cutting through bund
      ctx.strokeStyle = config.COLORS.WATER_LIGHT;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x - dir * 10, y);
      ctx.quadraticCurveTo(x + dir * 6, y + 2, x + dir * 18, y + 14);
      ctx.stroke();

      // Whitewater foam splash where spill enters main channel
      ctx.fillStyle = config.COLORS.FOAM;
      ctx.globalAlpha = 0.45 * pulse;
      ctx.beginPath();
      ctx.ellipse(x + dir * 18, y + 15, 7 + pulse * 3, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  drawMainChannel(ctx, t, ripples) {
    const { w, config } = this;
    const cx = w / 2;
    const topY = config.WORLD.CHANNEL_TOP_Y;
    const botY = config.WORLD.CHANNEL_BOTTOM_Y;
    const topHalf = 34;
    const botHalf = 212;

    ctx.save();

    // Stone outer channel walls
    ctx.fillStyle = config.COLORS.BANK_STONE_DARK;
    ctx.beginPath();
    ctx.moveTo(cx - topHalf - 16, topY);
    ctx.lineTo(cx + topHalf + 16, topY);
    ctx.lineTo(cx + botHalf + 34, botY);
    ctx.lineTo(cx - botHalf - 34, botY);
    ctx.closePath();
    ctx.fill();

    // Flowing water body
    const waterGrad = ctx.createLinearGradient(0, topY, 0, botY);
    waterGrad.addColorStop(0, config.COLORS.WATER_LIGHT);
    waterGrad.addColorStop(0.28, config.COLORS.WATER_MID);
    waterGrad.addColorStop(1, config.COLORS.WATER_DEEP);
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.moveTo(cx - topHalf, topY);
    ctx.lineTo(cx + topHalf, topY);
    ctx.lineTo(cx + botHalf, botY);
    ctx.lineTo(cx - botHalf, botY);
    ctx.closePath();
    ctx.fill();

    // Clip animated streaks & ripples strictly inside the channel
    ctx.save();
    ctx.clip();

    // Animated downstream current lines
    ctx.lineCap = "round";
    for (let i = 0; i < 16; i += 1) {
      const lane = (i / 15) * 2 - 1;
      const speed = 0.28 + (i % 4) * 0.06;
      const progress = (t * speed + i * 0.19) % 1;
      const pEnd = Math.min(1, progress + 0.13);

      const y1 = topY + progress * (botY - topY);
      const y2 = topY + pEnd * (botY - topY);
      const hw1 = topHalf + progress * (botHalf - topHalf);
      const hw2 = topHalf + pEnd * (botHalf - topHalf);

      ctx.strokeStyle = i % 3 === 0 ? "rgba(220, 244, 246, 0.34)" : "rgba(130, 198, 204, 0.28)";
      ctx.lineWidth = 1.2 + progress * 2.2;
      ctx.beginPath();
      ctx.moveTo(cx + lane * hw1 * 0.82, y1);
      ctx.lineTo(cx + lane * hw2 * 0.82, y2);
      ctx.stroke();
    }

    // Stepped weir whitewater bands across the sluice chute
    const weirLevels = [282, 336, 392];
    for (let i = 0; i < weirLevels.length; i += 1) {
      const wy = weirLevels[i];
      const frac = (wy - topY) / (botY - topY);
      const hw = topHalf + frac * (botHalf - topHalf);
      const shimmer = Math.sin(t * 6.5 + i * 2.1) * 4;

      ctx.strokeStyle = config.COLORS.FOAM;
      ctx.lineWidth = 2.5 + frac * 3.5;
      ctx.beginPath();
      ctx.moveTo(cx - hw, wy);
      ctx.quadraticCurveTo(cx + shimmer, wy + 5 + frac * 4, cx + hw, wy);
      ctx.stroke();
    }

    // Subtle raindrop ripple rings in the lower channel basin
    if (ripples && ripples.length) {
      ctx.strokeStyle = config.COLORS.RIPPLE;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < ripples.length; i += 1) {
        const rp = ripples[i];
        const alpha = Math.max(0, 1 - rp.age / rp.maxAge) * 0.55;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rp.radius, rp.radius * 0.36, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // Stone bank borders lining both sides of the sluice channel
    for (let i = 0; i < this.channelStones.length; i += 1) {
      const st = this.channelStones[i];
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.rotate(st.rot);
      ctx.fillStyle = config.COLORS.BANK_STONE_DARK;
      ctx.beginPath();
      ctx.ellipse(0, 3, st.rx, st.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = config.COLORS.BANK_STONE;
      ctx.beginPath();
      ctx.ellipse(0, 0, st.rx * 0.94, st.ry * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Rustic stone-and-timber sluice gate straddling the central hillside channel.
   */
  drawSluiceGate(ctx, t) {
    const { w, config } = this;
    const cx = w / 2;
    const gateY = 330;
    const halfSpan = 88;
    const postW = 18;
    const postH = 82;

    ctx.save();

    // Stone abutments anchoring the timber sluice
    ctx.fillStyle = config.COLORS.BANK_STONE_DARK;
    ctx.fillRect(cx - halfSpan - 24, gateY - 6, 30, 44);
    ctx.fillRect(cx + halfSpan - 6, gateY - 6, 30, 44);
    ctx.fillStyle = config.COLORS.BANK_STONE;
    ctx.fillRect(cx - halfSpan - 22, gateY - 8, 26, 38);
    ctx.fillRect(cx + halfSpan - 4, gateY - 8, 26, 38);

    // Partially raised wooden sluice shutter slats
    const shutterTop = gateY - 26;
    const shutterH = 38;
    ctx.fillStyle = config.COLORS.WOOD_DARK;
    ctx.fillRect(cx - halfSpan + 10, shutterTop, (halfSpan - 10) * 2, shutterH);
    ctx.strokeStyle = config.COLORS.WOOD_GRAIN;
    ctx.lineWidth = 2;
    for (let sy = shutterTop + 9; sy < shutterTop + shutterH; sy += 9) {
      ctx.beginPath();
      ctx.moveTo(cx - halfSpan + 10, sy);
      ctx.lineTo(cx + halfSpan - 10, sy);
      ctx.stroke();
    }

    // Water rushing beneath the raised sluice shutter
    ctx.fillStyle = config.COLORS.FOAM;
    ctx.globalAlpha = 0.65 + 0.15 * Math.sin(t * 7);
    ctx.fillRect(cx - halfSpan + 16, shutterTop + shutterH - 2, (halfSpan - 16) * 2, 6);
    ctx.globalAlpha = 1;

    // Left & right vertical timber posts
    const drawPost = (px) => {
      ctx.fillStyle = config.COLORS.WOOD_DARK;
      ctx.fillRect(px, gateY - postH + 28, postW, postH);
      ctx.fillStyle = config.COLORS.WOOD_MID;
      ctx.fillRect(px + 2, gateY - postH + 28, postW - 6, postH);
      // Iron tie band
      ctx.fillStyle = config.COLORS.IRON;
      ctx.fillRect(px - 1, gateY - 38, postW + 2, 5);
    };
    drawPost(cx - halfSpan);
    drawPost(cx + halfSpan - postW);

    // Top crossbeam
    ctx.fillStyle = config.COLORS.WOOD_DARK;
    ctx.fillRect(cx - halfSpan - 14, gateY - 58, halfSpan * 2 + 28, 18);
    ctx.fillStyle = config.COLORS.WOOD_LIGHT;
    ctx.fillRect(cx - halfSpan - 14, gateY - 58, halfSpan * 2 + 28, 7);

    // Center lift rod
    ctx.fillStyle = config.COLORS.IRON;
    ctx.fillRect(cx - 3, gateY - 76, 6, 54);
    ctx.fillRect(cx - 14, gateY - 78, 28, 5);

    ctx.restore();
  }

  drawForegroundBanks(ctx, t) {
    const { w, config } = this;
    ctx.save();

    // Subtle grassy tufts along the edges right behind the wooden deck
    ctx.strokeStyle = config.COLORS.FERN_DARK;
    ctx.lineWidth = 2;
    for (let x = 20; x < w; x += 28) {
      if (x > 330 && x < 630) {
        continue; // Keep central water channel open
      }
      const sway = Math.sin(t * 2 + x * 0.08) * 2.5;
      ctx.beginPath();
      ctx.moveTo(x, 424);
      ctx.quadraticCurveTo(x + sway * 0.5, 412, x + sway - 4, 405);
      ctx.moveTo(x, 424);
      ctx.quadraticCurveTo(x + sway * 0.5, 410, x + sway + 5, 407);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Weathered foreground wooden walkway / operator platform spanning the sluice.
   */
  drawWoodenPlatform(ctx, t) {
    const { w, h, config } = this;
    const deckY = config.WORLD.PLATFORM_Y;
    const deckH = 26;

    ctx.save();

    // Soft cast shadow on the water/bank below the platform
    ctx.fillStyle = "rgba(10, 20, 22, 0.42)";
    ctx.fillRect(0, deckY + deckH, w, 24);

    // Vertical support pilings sunk into the channel & muddy banks
    const pilings = [64, 210, 355, 605, 750, 896];
    for (let i = 0; i < pilings.length; i += 1) {
      const px = pilings[i];
      ctx.fillStyle = config.COLORS.WOOD_DARK;
      ctx.fillRect(px - 11, deckY + deckH - 4, 22, h - (deckY + deckH - 4));
      ctx.fillStyle = config.COLORS.WOOD_WET;
      ctx.fillRect(px - 11, h - 42, 22, 42);
      ctx.fillStyle = config.COLORS.WOOD_MID;
      ctx.fillRect(px - 9, deckY + deckH - 4, 8, h - (deckY + deckH - 4) - 38);
    }

    // Diagonal cross-bracing beneath the deck flanking the central channel
    ctx.strokeStyle = config.COLORS.WOOD_DARK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(64, deckY + deckH + 4);
    ctx.lineTo(210, h - 18);
    ctx.moveTo(210, deckY + deckH + 4);
    ctx.lineTo(355, h - 18);
    ctx.moveTo(605, deckY + deckH + 4);
    ctx.lineTo(750, h - 18);
    ctx.moveTo(750, deckY + deckH + 4);
    ctx.lineTo(896, h - 18);
    ctx.stroke();

    // Lower deck apron/skirt
    ctx.fillStyle = config.COLORS.WOOD_DARK;
    ctx.fillRect(0, deckY + deckH - 4, w, h - (deckY + deckH - 4) - 66);

    // Platform top plank surface
    const plankGrad = ctx.createLinearGradient(0, deckY, 0, deckY + deckH);
    plankGrad.addColorStop(0, config.COLORS.WOOD_LIGHT);
    plankGrad.addColorStop(0.55, config.COLORS.WOOD_MID);
    plankGrad.addColorStop(1, config.COLORS.WOOD_DARK);
    ctx.fillStyle = plankGrad;
    ctx.fillRect(0, deckY, w, deckH);

    // Individual vertical plank seams, grain highlights, and iron nail heads
    const plankCount = 16;
    const plankW = w / plankCount;
    for (let i = 0; i < plankCount; i += 1) {
      const x = i * plankW;
      ctx.strokeStyle = config.COLORS.WOOD_GRAIN;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, deckY);
      ctx.lineTo(x, deckY + deckH);
      ctx.stroke();

      // Subtle damp grain lines
      ctx.strokeStyle = "rgba(255, 240, 215, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 8, deckY + 6);
      ctx.lineTo(x + plankW - 10, deckY + 6);
      ctx.moveTo(x + 12, deckY + 14);
      ctx.lineTo(x + plankW - 14, deckY + 14);
      ctx.stroke();

      // Iron nail heads
      ctx.fillStyle = config.COLORS.IRON;
      ctx.beginPath();
      ctx.arc(x + 9, deckY + 7, 1.8, 0, Math.PI * 2);
      ctx.arc(x + plankW - 9, deckY + 7, 1.8, 0, Math.PI * 2);
      ctx.arc(x + 9, deckY + deckH - 8, 1.8, 0, Math.PI * 2);
      ctx.arc(x + plankW - 9, deckY + deckH - 8, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wet sheen highlight running along front lip of the wooden deck
    ctx.strokeStyle = "rgba(220, 238, 236, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, deckY + 1);
    ctx.lineTo(w, deckY + 1);
    ctx.stroke();

    // Subtle rain splash sparkles along deck top edge
    ctx.fillStyle = "rgba(225, 244, 245, 0.35)";
    for (let i = 0; i < 6; i += 1) {
      const sx = ((i * 173 + Math.floor(t * 2.5) * 97) % w);
      const pulse = Math.abs(Math.sin(t * 8 + i * 2.3));
      if (pulse > 0.72) {
        ctx.beginPath();
        ctx.arc(sx, deckY + 1, 2.2, Math.PI, 0);
        ctx.fill();
      }
    }

    // Rustic left and right wooden railings (center left open for gameplay)
    this.drawRailing(ctx, 18, 292, deckY);
    this.drawRailing(ctx, 668, 942, deckY);

    ctx.restore();
  }

  drawRailing(ctx, xStart, xEnd, deckY) {
    const { config } = this;
    const postH = 44;
    const posts = [xStart, (xStart + xEnd) / 2, xEnd];

    ctx.save();
    // Horizontal rails
    ctx.fillStyle = config.COLORS.WOOD_DARK;
    ctx.fillRect(xStart - 6, deckY - postH + 8, xEnd - xStart + 12, 8);
    ctx.fillRect(xStart - 4, deckY - 19, xEnd - xStart + 8, 6);
    ctx.fillStyle = config.COLORS.WOOD_LIGHT;
    ctx.fillRect(xStart - 6, deckY - postH + 8, xEnd - xStart + 12, 3);

    // Upright posts
    for (let i = 0; i < posts.length; i += 1) {
      const px = posts[i];
      ctx.fillStyle = config.COLORS.WOOD_DARK;
      ctx.fillRect(px - 6, deckY - postH, 12, postH + 2);
      ctx.fillStyle = config.COLORS.WOOD_MID;
      ctx.fillRect(px - 4, deckY - postH, 5, postH);
    }
    ctx.restore();
  }

  drawBankFerns(ctx, t) {
    const { config } = this;
    ctx.save();
    for (let i = 0; i < this.ferns.length; i += 1) {
      const f = this.ferns[i];
      const sway = Math.sin(t * 2.1 + i * 1.4) * 3;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(f.side * f.scale, f.scale);

      for (let frond = 0; frond < 4; frond += 1) {
        const angle = -0.35 - frond * 0.34;
        ctx.save();
        ctx.rotate(angle + sway * 0.015);
        ctx.strokeStyle = frond % 2 === 0 ? config.COLORS.FERN_LIGHT : config.COLORS.FERN_DARK;
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(18, -8, 34, 4);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
  }
}
