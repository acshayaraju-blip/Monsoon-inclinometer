/**
 * Animated player character (monsoon paddy sluice keeper).
 * Handles horizontal movement, acceleration/friction, AABB collision
 * detection/resolution against solid platform colliders, and procedural
 * idle/walk/bump animations.
 */
class Player {
  constructor(config) {
    this.config = config;
    this.pCfg = config.PLAYER;
    this.groundY = config.WORLD.PLATFORM_Y;
    this.reset();
  }

  reset() {
    this.width = this.pCfg.WIDTH;
    this.height = this.pCfg.HEIGHT;
    this.x = this.pCfg.SPAWN_X;
    this.y = this.groundY - this.height;
    this.vx = 0;
    this.facing = 1; // 1 = right, -1 = left
    this.state = "idle"; // "idle" | "walk"
    this.animTime = 0;
    this.idleTime = 0;
    this.blinkTimer = 0;
    this.stepTimer = 0;
    this.bumpTimer = 0;
    this.collidedSide = 0; // -1 left, 1 right, 0 none
    this.splashes = [];
  }

  /**
   * Axis-aligned bounding box used for collision detection and debug rendering.
   */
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
   * Update horizontal velocity, resolve collisions, and advance animations.
   */
  update(dt, input, colliders = []) {
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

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

    // Move horizontally and resolve AABB collisions
    const prevX = this.x;
    this.x += this.vx * dt;
    this.collidedSide = 0;

    // Platform hard outer bounds fallback
    if (this.x < this.pCfg.MIN_X) {
      this.x = this.pCfg.MIN_X;
      if (this.vx < -20) {
        this.triggerBump(-1);
      }
      this.vx = 0;
    } else if (this.x + this.width > this.pCfg.MAX_X) {
      this.x = this.pCfg.MAX_X - this.width;
      if (this.vx > 20) {
        this.triggerBump(1);
      }
      this.vx = 0;
    }

    // Solid obstacle AABB collision checks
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

    // Keep player grounded on the wooden platform
    this.y = this.groundY - this.height;

    // Animation state & timers
    const speedRatio = Math.abs(this.vx) / this.pCfg.MAX_SPEED;
    this.idleTime += dt;
    this.blinkTimer = (this.blinkTimer + dt) % 4.2;

    if (this.bumpTimer > 0) {
      this.bumpTimer = Math.max(0, this.bumpTimer - dt);
    }

    if (speedRatio > 0.06) {
      this.state = "walk";
      this.animTime += dt * (this.pCfg.ANIM_SPEED * (0.45 + 0.65 * speedRatio));

      // Spawn subtle wet-deck step splashes while walking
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

  triggerBump(side) {
    this.collidedSide = side;
    if (this.bumpTimer <= 0.04) {
      this.bumpTimer = 0.18;
      // Small splash puff at impact edge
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
      if (p.life >= p.maxLife || p.y > this.groundY + 4) {
        this.splashes.splice(i, 1);
      }
    }
  }

  /**
   * Draw the sluice keeper character with idle breathing, walk cycle,
   * swaying raincoat/hat, and wet plank footstep splashes.
   */
  draw(ctx) {
    const c = this.config.COLORS;
    const cx = this.x + this.width / 2;
    const footY = this.y + this.height;
    const speedRatio = Math.abs(this.vx) / this.pCfg.MAX_SPEED;

    // Grounded contact shadow on wooden deck
    ctx.save();
    ctx.fillStyle = "rgba(12, 20, 22, 0.36)";
    ctx.beginPath();
    ctx.ellipse(cx, footY + 1, 16 + speedRatio * 3, 4.5, 0, 0, Math.PI * 2);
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

    // Compute animation poses
    const isWalking = this.state === "walk";
    const walkWave = Math.sin(this.animTime);
    const walkOpp = Math.sin(this.animTime + Math.PI);
    const bob = isWalking
      ? Math.abs(Math.sin(this.animTime)) * 3.8
      : Math.sin(this.idleTime * 2.6) * 1.4;
    const stride = isWalking ? walkWave * 9.5 * (0.45 + 0.55 * speedRatio) : 0;
    const armSwing = isWalking ? walkOpp * 0.55 * (0.4 + 0.6 * speedRatio) : Math.sin(this.idleTime * 2.1) * 0.05;
    const lean = isWalking
      ? 0.06 * speedRatio
      : this.bumpTimer > 0
        ? -0.09 * Math.sin((this.bumpTimer / 0.18) * Math.PI)
        : 0;
    const coatTrail = isWalking ? -4 * speedRatio : Math.sin(this.idleTime * 3.2) * 1.4;

    ctx.translate(cx, footY);
    ctx.scale(this.facing, 1);

    // Subtle squash on collision bump
    if (this.bumpTimer > 0) {
      const k = Math.sin((this.bumpTimer / 0.18) * Math.PI);
      ctx.scale(1 - k * 0.08, 1 + k * 0.05);
    }

    ctx.rotate(lean);

    // Back leg & boot
    this.drawLeg(ctx, -stride * 0.9, -18, c.PLAYER_PANTS, c.PLAYER_BOOTS, isWalking && walkWave < -0.1 ? -2 : 0);

    // Back arm (partially hidden behind raincoat)
    this.drawArm(ctx, -2, -41 - bob, -armSwing, c.PLAYER_COAT_DARK, c.PLAYER_SKIN);

    // Front leg & boot
    this.drawLeg(ctx, stride, -18, c.PLAYER_PANTS, c.PLAYER_BOOTS, isWalking && walkWave > 0.1 ? -2.5 : 0);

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
    const hatTilt = isWalking ? -0.05 * speedRatio : Math.sin(this.idleTime * 2.1) * 0.02;
    ctx.save();
    ctx.translate(0, -56 - bob);
    ctx.rotate(hatTilt);

    // Hat underside shadow
    ctx.fillStyle = c.PLAYER_HAT_DARK;
    ctx.beginPath();
    ctx.ellipse(0, 1, 21, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Conical woven crown
    ctx.fillStyle = c.PLAYER_HAT;
    ctx.beginPath();
    ctx.moveTo(-21, 1);
    ctx.quadraticCurveTo(0, -21, 21, 1);
    ctx.closePath();
    ctx.fill();

    // Subtle sunlit highlight wedge on hat
    ctx.fillStyle = c.PLAYER_HAT_LIGHT;
    ctx.beginPath();
    ctx.moveTo(-1, -13);
    ctx.lineTo(14, 0);
    ctx.lineTo(2, 0.5);
    ctx.closePath();
    ctx.fill();

    // Horizontal weave lines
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

    // Rubber monsoon boot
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
