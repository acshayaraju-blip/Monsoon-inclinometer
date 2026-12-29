/**
 * Animated player character (monsoon paddy sluice keeper).
 * Handles smooth horizontal movement, safe navigation across multiple
 * terrace platforms and steep switchback ramps, AABB collision detection
 * against solid obstacles, and procedural idle/walk/climb/bump animations.
 */
class Player {
  constructor(config) {
    this.config = config;
    this.pCfg = config.PLAYER;
    this.platforms = config.PLATFORMS || [
      { id: "main-deck", label: "Main Deck", kind: "deck", x1: this.pCfg.MIN_X, x2: this.pCfg.MAX_X, y: config.WORLD.PLATFORM_Y },
    ];
    this.ramps = config.RAMPS || [];
    this.platformMap = new Map(this.platforms.map((p) => [p.id, p]));
    this.reset();
  }

  reset() {
    this.width = this.pCfg.WIDTH;
    this.height = this.pCfg.HEIGHT;
    this.x = this.pCfg.SPAWN_X;
    this.groundY = this.config.WORLD.PLATFORM_Y;
    this.y = this.groundY - this.height;
    this.vx = 0;
    this.facing = 1; // 1 = right, -1 = left
    this.state = "idle"; // "idle" | "walk" | "climb"
    this.surfaceType = "platform"; // "platform" | "ramp"
    this.currentSurface = this.platformMap.get("main-deck") || this.platforms[0];
    this.slopeAngle = 0;
    this.animTime = 0;
    this.idleTime = 0;
    this.blinkTimer = 0;
    this.stepTimer = 0;
    this.bumpTimer = 0;
    this.collidedSide = 0; // -1 left, 1 right, 0 none
    this.splashes = [];
  }

  getCenterX() {
    return this.x + this.width / 2;
  }

  getBounds() {
    return {
      x: this.x,
      y: this.y,
      width: this.width,
      height: this.height,
    };
  }

  static intersects(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  /**
   * Subtle perspective scale so the keeper fits naturally on higher terraces.
   */
  getDepthScale() {
    const t = Math.max(0, Math.min(1, (this.config.WORLD.PLATFORM_Y - this.groundY) / 180));
    return 1 - t * 0.22;
  }

  /**
   * Advance player movement along terraces or steep switchback ramps.
   */
  update(dt, input, colliders = []) {
    if (this.surfaceType === "ramp") {
      this.updateOnRamp(dt, input);
    } else {
      this.updateOnPlatform(dt, input, colliders);
    }

    // Animation state & timers
    const speedRatio = Math.abs(this.vx) / this.pCfg.MAX_SPEED;
    this.idleTime += dt;
    this.blinkTimer = (this.blinkTimer + dt) % 4.2;

    if (this.bumpTimer > 0) {
      this.bumpTimer = Math.max(0, this.bumpTimer - dt);
    }

    if (speedRatio > 0.06) {
      this.state = this.surfaceType === "ramp" ? "climb" : "walk";
      this.animTime += dt * (this.pCfg.ANIM_SPEED * (0.45 + 0.65 * speedRatio));

      // Subtle wet-deck step splashes while moving
      this.stepTimer += dt * (0.6 + speedRatio);
      if (this.stepTimer >= 0.24) {
        this.stepTimer = 0;
        this.spawnStepSplash();
      }
    } else {
      this.state = "idle";
      this.stepTimer = 0.16;
    }

    this.updateSplashes(dt);
  }

  updateOnPlatform(dt, input, colliders) {
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const centerX = this.getCenterX();
    const cur = this.currentSurface;

    // Allow entering a connected switchback ramp with Up (W/↑) or Down (S/↓)
    if (input.up) {
      const rampUp = this.findNearestRamp(cur.id, "up", centerX, 22);
      if (rampUp) {
        this.enterRamp(rampUp, "bottom");
        return;
      }
    } else if (input.down) {
      const rampDown = this.findNearestRamp(cur.id, "down", centerX, 22);
      if (rampDown) {
        this.enterRamp(rampDown, "top");
        return;
      }
    }

    // Smooth horizontal acceleration & friction
    if (moveDir !== 0) {
      this.facing = moveDir;
      this.vx += moveDir * this.pCfg.ACCEL * dt;
      if (Math.abs(this.vx) > this.pCfg.MAX_SPEED) {
        this.vx = Math.sign(this.vx) * this.pCfg.MAX_SPEED;
      }
    } else {
      const decel = this.pCfg.FRICTION * dt;
      if (Math.abs(this.vx) <= decel) {
        this.vx = 0;
      } else {
        this.vx -= Math.sign(this.vx) * decel;
      }
    }

    const prevX = this.x;
    this.x += this.vx * dt;
    this.collidedSide = 0;
    this.slopeAngle = 0;

    // Seamlessly walk across connected same-level platforms (e.g. Terrace <-> Sluice Bridge)
    const nextCenterX = this.getCenterX();
    if (nextCenterX < cur.x1) {
      const neighbor = this.findAdjacentPlatform(cur, "left");
      if (neighbor) {
        this.currentSurface = neighbor;
      }
    } else if (nextCenterX > cur.x2) {
      const neighbor = this.findAdjacentPlatform(cur, "right");
      if (neighbor) {
        this.currentSurface = neighbor;
      }
    }

    // Safely clamp player inside current platform's edges so they never fall off
    const active = this.currentSurface;
    const minLeft = active.x1;
    const maxLeft = active.x2 - this.width;
    const hasLeftNeighbor = Boolean(this.findAdjacentPlatform(active, "left"));
    const hasRightNeighbor = Boolean(this.findAdjacentPlatform(active, "right"));

    if (!hasLeftNeighbor && this.x < minLeft) {
      this.x = minLeft;
      if (this.vx < -20) {
        this.triggerBump(-1);
      }
      this.vx = 0;
    } else if (!hasRightNeighbor && this.x > maxLeft) {
      this.x = maxLeft;
      if (this.vx > 20) {
        this.triggerBump(1);
      }
      this.vx = 0;
    }

    // Check solid obstacle AABBs on the main deck
    if (active.kind === "deck") {
      for (let i = 0; i < colliders.length; i += 1) {
        const box = colliders[i];
        if (!Player.intersects(this.getBounds(), box)) {
          continue;
        }

        if (prevX + this.width <= box.x + 2) {
          this.x = box.x - this.width;
          if (this.vx > 20) {
            this.triggerBump(1);
          }
          this.vx = 0;
        } else if (prevX >= box.x + box.width - 2) {
          this.x = box.x + box.width;
          if (this.vx < -20) {
            this.triggerBump(-1);
          }
          this.vx = 0;
        } else if (this.vx >= 0) {
          this.x = box.x - this.width;
          this.triggerBump(1);
          this.vx = 0;
        } else {
          this.x = box.x + box.width;
          this.triggerBump(-1);
          this.vx = 0;
        }
      }
    }

    this.groundY = this.currentSurface.y;
    this.y = this.groundY - this.height;
  }

  enterRamp(ramp, entryEnd) {
    this.surfaceType = "ramp";
    this.currentSurface = ramp;
    const isBottom = entryEnd === "bottom";
    const startX = isBottom ? ramp.x1 : ramp.x2;
    const startY = isBottom ? ramp.y1 : ramp.y2;
    this.x = startX - this.width / 2;
    this.groundY = startY;
    this.y = this.groundY - this.height;
    this.facing = (isBottom ? ramp.x2 - ramp.x1 : ramp.x1 - ramp.x2) >= 0 ? 1 : -1;
    this.vx = 0;
  }

  /**
   * Move safely along a sloped switchback ramp using either Up/Down or Left/Right.
   * Exits cleanly onto the connected terrace platform at either endpoint.
   */
  updateOnRamp(dt, input) {
    const ramp = this.currentSurface;
    const dx = ramp.x2 - ramp.x1;
    const dy = ramp.y2 - ramp.y1; // negative because y2 < y1 (going up)
    const length = Math.hypot(dx, dy);
    const dirSignX = dx >= 0 ? 1 : -1;

    // Progress t: 0 = lower end (fromId), 1 = upper end (toId)
    const currentCenter = this.getCenterX();
    let t = (currentCenter - ramp.x1) / dx;

    // Drive intent along ramp: Up/Down moves cleanly up/down the switchback,
    // while Left/Right also works naturally along the ramp's horizontal direction.
    let intent = 0;
    if (input.up) {
      intent = 1;
    } else if (input.down) {
      intent = -1;
    } else if (input.right) {
      intent = dirSignX;
    } else if (input.left) {
      intent = -dirSignX;
    }

    // Uphill is slightly steeper/slower, downhill is a bit brisker
    const rampSpeed = intent > 0 ? this.pCfg.MAX_SPEED * 0.72 : this.pCfg.MAX_SPEED * 0.88;

    if (intent !== 0) {
      t += (intent * rampSpeed * dt) / length;
      this.vx = intent * dirSignX * rampSpeed;
      this.facing = intent * dirSignX >= 0 ? 1 : -1;
      // Subtle tilt matching uphill/downhill lean
      this.slopeAngle = intent > 0 ? 0.14 : -0.08;
    } else {
      this.vx = 0;
      this.slopeAngle = 0;
    }

    // Transition seamlessly onto connected platform at either end of the switchback
    if (t >= 1) {
      const target = this.platformMap.get(ramp.toId);
      this.surfaceType = "platform";
      this.currentSurface = target;
      this.x = Math.max(target.x1, Math.min(target.x2 - this.width, ramp.x2 - this.width / 2));
      this.groundY = target.y;
      this.y = this.groundY - this.height;
      this.slopeAngle = 0;
      return;
    }

    if (t <= 0) {
      const target = this.platformMap.get(ramp.fromId);
      this.surfaceType = "platform";
      this.currentSurface = target;
      this.x = Math.max(target.x1, Math.min(target.x2 - this.width, ramp.x1 - this.width / 2));
      this.groundY = target.y;
      this.y = this.groundY - this.height;
      this.slopeAngle = 0;
      return;
    }

    const nextX = ramp.x1 + dx * t;
    const nextY = ramp.y1 + dy * t;
    this.x = nextX - this.width / 2;
    this.groundY = nextY;
    this.y = this.groundY - this.height;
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

  findNearestRamp(platformId, direction, centerX, threshold) {
    let best = null;
    let bestDist = threshold;

    for (let i = 0; i < this.ramps.length; i += 1) {
      const r = this.ramps[i];
      if (direction === "up" && r.fromId === platformId) {
        const d = Math.abs(centerX - r.x1);
        if (d <= bestDist) {
          bestDist = d;
          best = r;
        }
      } else if (direction === "down" && r.toId === platformId) {
        const d = Math.abs(centerX - r.x2);
        if (d <= bestDist) {
          bestDist = d;
          best = r;
        }
      }
    }

    return best;
  }

  triggerBump(side) {
    this.collidedSide = side;
    if (this.bumpTimer <= 0.04) {
      this.bumpTimer = 0.18;
      const impactX = side > 0 ? this.x + this.width : this.x;
      for (let i = 0; i < 4; i += 1) {
        this.splashes.push({
          x: impactX,
          y: this.groundY - 4 - Math.random() * 14,
          vx: -side * (24 + Math.random() * 44),
          vy: -35 - Math.random() * 45,
          life: 0,
          maxLife: 0.25 + Math.random() * 0.12,
          radius: 2 + Math.random() * 1.4,
        });
      }
    }
  }

  spawnStepSplash() {
    const footX = this.x + this.width / 2 - this.facing * 6;
    for (let i = 0; i < 3; i += 1) {
      this.splashes.push({
        x: footX + (Math.random() - 0.5) * 8,
        y: this.groundY - 1,
        vx: -this.facing * (28 + Math.random() * 42),
        vy: -38 - Math.random() * 42,
        life: 0,
        maxLife: 0.24 + Math.random() * 0.14,
        radius: 1.5 + Math.random() * 1.4,
      });
    }
  }

  updateSplashes(dt) {
    for (let i = this.splashes.length - 1; i >= 0; i -= 1) {
      const p = this.splashes[i];
      p.life += dt;
      p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life >= p.maxLife || p.y > this.groundY + 6) {
        this.splashes.splice(i, 1);
      }
    }
  }

  /**
   * Draw the sluice keeper character with perspective scaling, idle breathing,
   * walk/climb cycles, swaying raincoat/hat, and wet plank footstep splashes.
   */
  draw(ctx) {
    const c = this.config.COLORS;
    const cx = this.x + this.width / 2;
    const footY = this.groundY;
    const speedRatio = Math.abs(this.vx) / this.pCfg.MAX_SPEED;
    const depthScale = this.getDepthScale();

    ctx.save();
    // Grounded contact shadow on active terrace / ramp
    ctx.fillStyle = "rgba(12, 20, 22, 0.36)";
    ctx.beginPath();
    ctx.ellipse(cx, footY + 1, (16 + speedRatio * 3) * depthScale, 4.5 * depthScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wet footstep splashes (drawn in world coordinates)
    ctx.fillStyle = "rgba(218, 242, 244, 0.72)";
    for (let i = 0; i < this.splashes.length; i += 1) {
      const p = this.splashes[i];
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = alpha * 0.75;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Animation poses
    const isMoving = this.state === "walk" || this.state === "climb";
    const walkWave = Math.sin(this.animTime);
    const walkOpp = Math.sin(this.animTime + Math.PI);
    const bob = isMoving
      ? Math.abs(Math.sin(this.animTime)) * (this.state === "climb" ? 4.8 : 3.8)
      : Math.sin(this.idleTime * 2.6) * 1.4;
    const stride = isMoving ? walkWave * 9.5 * (0.45 + 0.55 * speedRatio) : 0;
    const armSwing = isMoving ? walkOpp * 0.55 * (0.4 + 0.6 * speedRatio) : Math.sin(this.idleTime * 2.1) * 0.05;
    const lean = isMoving
      ? 0.06 * speedRatio + this.slopeAngle
      : this.bumpTimer > 0
        ? -0.09 * Math.sin((this.bumpTimer / 0.18) * Math.PI)
        : 0;
    const coatTrail = isMoving ? -4 * speedRatio : Math.sin(this.idleTime * 3.2) * 1.4;

    ctx.translate(cx, footY);
    ctx.scale(this.facing * depthScale, depthScale);

    // Subtle squash on collision bump
    if (this.bumpTimer > 0) {
      const k = Math.sin((this.bumpTimer / 0.18) * Math.PI);
      ctx.scale(1 - k * 0.08, 1 + k * 0.05);
    }

    ctx.rotate(lean);

    // Back leg & boot
    this.drawLeg(ctx, -stride * 0.9, -18, c.PLAYER_PANTS, c.PLAYER_BOOTS, isMoving && walkWave < -0.1 ? -2 : 0);

    // Back arm
    this.drawArm(ctx, -2, -41 - bob, -armSwing, c.PLAYER_COAT_DARK, c.PLAYER_SKIN);

    // Front leg & boot
    this.drawLeg(ctx, stride, -18, c.PLAYER_PANTS, c.PLAYER_BOOTS, isMoving && walkWave > 0.1 ? -2.5 : 0);

    // Raincoat torso & flared hem
    ctx.fillStyle = c.PLAYER_COAT_DARK;
    ctx.beginPath();
    ctx.moveTo(-10, -45 - bob);
    ctx.lineTo(10, -45 - bob);
    ctx.lineTo(15, -16 - bob * 0.65);
    ctx.quadraticCurveTo(coatTrail, -13 - bob * 0.65, -16 + coatTrail * 0.6, -16 - bob * 0.65);
    ctx.closePath();
    ctx.fill();

    // Main yellow raincoat body
    ctx.fillStyle = c.PLAYER_COAT;
    ctx.beginPath();
    ctx.moveTo(-9, -45 - bob);
    ctx.lineTo(9, -45 - bob);
    ctx.lineTo(13, -17 - bob * 0.65);
    ctx.quadraticCurveTo(coatTrail * 0.5, -14 - bob * 0.65, -14 + coatTrail * 0.5, -17 - bob * 0.65);
    ctx.closePath();
    ctx.fill();

    // Raincoat wet shoulder highlight
    ctx.fillStyle = c.PLAYER_COAT_LIGHT;
    ctx.beginPath();
    ctx.moveTo(-6, -44 - bob);
    ctx.lineTo(8, -44 - bob);
    ctx.lineTo(6, -34 - bob);
    ctx.lineTo(-4, -36 - bob);
    ctx.closePath();
    ctx.fill();

    // Leather satchel strap & pouch
    ctx.strokeStyle = c.PLAYER_SATCHEL;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-7, -43 - bob);
    ctx.lineTo(7, -26 - bob * 0.8);
    ctx.stroke();

    ctx.fillStyle = c.PLAYER_SATCHEL;
    ctx.beginPath();
    ctx.roundRect(-12, -30 - bob * 0.8, 10, 11, 2);
    ctx.fill();

    // Head
    ctx.fillStyle = c.PLAYER_SKIN;
    ctx.beginPath();
    ctx.arc(1, -52 - bob, 8.2, 0, Math.PI * 2);
    ctx.fill();

    // Eye (with occasional blink)
    const isBlinking = this.blinkTimer > 4.05;
    ctx.fillStyle = "#1c2224";
    if (isBlinking) {
      ctx.fillRect(3.2, -52.5 - bob, 3.6, 1.4);
    } else {
      ctx.beginPath();
      ctx.arc(4.8, -52.5 - bob, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Raincoat collar
    ctx.fillStyle = c.PLAYER_COAT_LIGHT;
    ctx.beginPath();
    ctx.roundRect(-9, -47 - bob, 20, 5.5, 2.5);
    ctx.fill();

    // Woven conical bamboo rain hat (kudai)
    const hatTilt = isMoving ? -0.05 * speedRatio : Math.sin(this.idleTime * 2.1) * 0.02;
    ctx.save();
    ctx.translate(0, -56 - bob);
    ctx.rotate(hatTilt);

    ctx.fillStyle = c.PLAYER_HAT_DARK;
    ctx.beginPath();
    ctx.ellipse(0, 1, 21, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = c.PLAYER_HAT;
    ctx.beginPath();
    ctx.moveTo(-21, 1);
    ctx.quadraticCurveTo(0, -21, 21, 1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = c.PLAYER_HAT_LIGHT;
    ctx.beginPath();
    ctx.moveTo(-1, -13);
    ctx.lineTo(14, 0);
    ctx.lineTo(2, 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(110, 82, 42, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-15, -3);
    ctx.quadraticCurveTo(0, -7, 15, -3);
    ctx.moveTo(-9, -8);
    ctx.quadraticCurveTo(0, -11, 9, -8);
    ctx.stroke();
    ctx.restore();

    // Front swinging arm
    this.drawArm(ctx, 2, -40 - bob, armSwing, c.PLAYER_COAT, c.PLAYER_SKIN);

    ctx.restore();
  }

  drawLeg(ctx, offsetX, topY, pantsColor, bootColor, liftY) {
    ctx.save();
    ctx.strokeStyle = pantsColor;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(offsetX * 0.25, topY);
    ctx.lineTo(offsetX, -5 + liftY);
    ctx.stroke();

    ctx.fillStyle = bootColor;
    ctx.beginPath();
    ctx.roundRect(offsetX - 4.5, -8 + liftY, 11, 8, 2.5);
    ctx.fill();
    ctx.restore();
  }

  drawArm(ctx, shoulderX, shoulderY, swingRad, sleeveColor, skinColor) {
    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(swingRad);

    ctx.strokeStyle = sleeveColor;
    ctx.lineWidth = 6.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(2, 16);
    ctx.stroke();

    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.arc(2, 18, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
