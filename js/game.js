/**
 * Core Game controller managing state, input hooks, and the main loop.
 */
class Game {
  constructor(canvas, config, ui = {}) {
    this.config = config;
    this.renderer = new Renderer(canvas, config);
    this.audio = typeof SoundFX !== "undefined" ? new SoundFX() : null;
    this.onEnd = ui.onEnd || null;
    this.ui = {
      statusEl: ui.statusEl || null,
      fpsEl: ui.fpsEl || null,
    };

    this.rafId = null;
    this.lastTimestamp = 0;
    this.fpsAccumTime = 0;
    this.fpsAccumFrames = 0;

    this.input = {
      left: false,
      right: false,
      up: false,
      down: false,
      tiltLeft: false,
      tiltRight: false,
      fineTilt: false,
      bobLeft: false,
      bobRight: false,
    };

    this.levelIndex = 0;
    this.state = this.createInitialState();

    this.boundLoop = this.loop.bind(this);
    this.boundResize = () => this.renderer.resize();
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundBlur = () => this.clearInput();
    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundWheel = this.handleWheel.bind(this);
  }

  createInitialState() {
    const level =
      typeof GameLevels !== "undefined"
        ? GameLevels[this.levelIndex % GameLevels.length]
        : null;
    const conveyorCfg = level
      ? {
          ...this.config,
          CONVEYORS: { ...this.config.CONVEYORS, BELT_SPEED: level.conveyorSpeed },
        }
      : this.config;
    const waterCfg = level
      ? {
          ...this.config,
          WATER: {
            ...this.config.WATER,
            BASE_LEVEL: level.water.baseLevel,
            BASE_RISE_RATE: level.water.baseRiseRate,
            BALANCED_DRAIN: level.water.balancedDrain,
            SURGE_AMPLITUDE: level.water.surgeAmplitude,
            RUNOFF_INTERVAL: level.water.runoffInterval,
            RUNOFF_WARN_SEC: level.water.runoffWarnSec,
            RUNOFF_ACTIVE_SEC: level.water.runoffActiveSec,
          },
        }
      : this.config;
    const loadCfg = level
      ? {
          ...this.config,
          TERRACE_LOADS: { ...this.config.TERRACE_LOADS, INITIAL: level.loads },
        }
      : this.config;

    const collisions = new CollisionSystem(this.config);
    if (level && level.challenges) {
      collisions.challenges = level.challenges.map((c) => ({ ...c, done: false }));
      collisions.levelTitle = `LV${level.id}: ${level.name}`;
    }

    return {
      status: "running", // "running" | "paused"
      elapsedTime: 0,
      frameCount: 0,
      debugGrid: false,
      currentLevel: level,
      conveyorSystem: new ConveyorSystem(conveyorCfg),
      inclinometer: new Inclinometer(this.config),
      loadManager: new LoadManager(loadCfg),
      waterSystem: new WaterSystem(waterCfg),
      collisions,
      player: new Player(this.config),
      colliders: this.config.COLLIDERS,
      rainDrops: this.createRainDrops(this.config.WORLD.RAIN_DROP_COUNT),
      clouds: this.createClouds(this.config.WORLD.CLOUD_COUNT),
      ripples: this.createRipples(this.config.WORLD.RIPPLE_COUNT),
    };
  }

  clearInput() {
    this.input.left = false;
    this.input.right = false;
    this.input.up = false;
    this.input.down = false;
    this.input.tiltLeft = false;
    this.input.tiltRight = false;
    this.input.fineTilt = false;
    this.input.bobLeft = false;
    this.input.bobRight = false;
    if (this.state && this.state.inclinometer) {
      this.state.inclinometer.draggingBobIndex = -1;
      this.state.inclinometer.draggingBeam = false;
    }
  }

  createRainDrops(count) {
    const w = this.config.CANVAS.LOGICAL_WIDTH;
    const h = this.config.WORLD.PLATFORM_Y;
    const drops = [];

    for (let i = 0; i < count; i += 1) {
      drops.push({
        x: Math.random() * (w + 140),
        y: Math.random() * h,
        vx: -90 - Math.random() * 48,
        vy: 380 + Math.random() * 210,
        length: 10 + Math.random() * 14,
      });
    }

    return drops;
  }

  createClouds(count) {
    const w = this.config.CANVAS.LOGICAL_WIDTH;
    const clouds = [];

    for (let i = 0; i < count; i += 1) {
      clouds.push({
        x: (i / count) * (w + 260) - 120,
        y: 34 + Math.random() * 78,
        width: 120 + Math.random() * 110,
        height: 36 + Math.random() * 26,
        speed: 6 + Math.random() * 10,
      });
    }

    return clouds;
  }

  createRipples(count) {
    const ripples = [];
    for (let i = 0; i < count; i += 1) {
      ripples.push(this.spawnRipple(Math.random() * 1.4));
    }
    return ripples;
  }

  spawnRipple(initialAge = 0) {
    const w = this.config.CANVAS.LOGICAL_WIDTH;
    const y = 300 + Math.random() * 210;
    const frac = (y - this.config.WORLD.CHANNEL_TOP_Y) /
      (this.config.WORLD.CHANNEL_BOTTOM_Y - this.config.WORLD.CHANNEL_TOP_Y);
    const halfWidth = 34 + Math.max(0, frac) * 155;

    return {
      x: w / 2 + (Math.random() * 2 - 1) * halfWidth * 0.8,
      y,
      radius: 3 + initialAge * 10,
      age: initialAge,
      maxAge: 1.0 + Math.random() * 0.7,
    };
  }

  start() {
    if (this.rafId !== null) {
      return;
    }

    window.addEventListener("resize", this.boundResize);
    window.addEventListener("keydown", this.boundKeyDown);
    window.addEventListener("keyup", this.boundKeyUp);
    window.addEventListener("blur", this.boundBlur);
    const canvas = this.renderer.canvas;
    canvas.addEventListener("pointerdown", this.boundPointerDown);
    canvas.addEventListener("wheel", this.boundWheel, { passive: false });
    window.addEventListener("pointermove", this.boundPointerMove);
    window.addEventListener("pointerup", this.boundPointerUp);
    this.syncStatusUI();

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.boundLoop);
  }

  destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener("resize", this.boundResize);
    window.removeEventListener("keydown", this.boundKeyDown);
    window.removeEventListener("keyup", this.boundKeyUp);
    window.removeEventListener("blur", this.boundBlur);
    const canvas = this.renderer.canvas;
    canvas.removeEventListener("pointerdown", this.boundPointerDown);
    canvas.removeEventListener("wheel", this.boundWheel);
    window.removeEventListener("pointermove", this.boundPointerMove);
    window.removeEventListener("pointerup", this.boundPointerUp);
  }

  togglePause() {
    this.state.status = this.state.status === "running" ? "paused" : "running";
    if (this.state.status === "paused") {
      this.clearInput();
    }
    this.syncStatusUI();
  }

  nextLevel() {
    if (typeof GameLevels === "undefined" || GameLevels.length < 2) {
      return;
    }
    this.levelIndex = (this.levelIndex + 1) % GameLevels.length;
    this.reset();
  }

  reset() {
    const keepGrid = this.state.debugGrid;
    this.clearInput();
    this.state = this.createInitialState();
    this.state.debugGrid = keepGrid;
    this.fpsAccumTime = 0;
    this.fpsAccumFrames = 0;
    this.syncStatusUI();
  }

  handleKeyDown(event) {
    const key = event.key.toLowerCase();
    if (this.audio) {
      this.audio.unlock();
    }

    if (key === "m" && this.audio) {
      this.audio.toggleMute();
      return;
    }

    if (key === "arrowleft" || key === "a") {
      event.preventDefault();
      this.input.left = true;
    } else if (key === "arrowright" || key === "d") {
      event.preventDefault();
      this.input.right = true;
    } else if (key === "arrowup" || key === "w") {
      event.preventDefault();
      this.input.up = true;
    } else if (key === "arrowdown" || key === "s") {
      event.preventDefault();
      this.input.down = true;
    } else if (key === "q") {
      event.preventDefault();
      if (!event.repeat && this.state.status === "running") {
        this.state.inclinometer.registerActivation(this.state.conveyorSystem);
      if (this.audio) {
        this.audio.unlock();
        if (this.state.inclinometer.activationCount % 3 === 0) {
          this.audio.playReverse();
        } else {
          this.audio.playActivate();
        }
      }
      }
      this.input.tiltLeft = true;
    } else if (key === "e") {
      event.preventDefault();
      if (!event.repeat && this.state.status === "running") {
        this.state.inclinometer.registerActivation(this.state.conveyorSystem);
      if (this.audio) {
        this.audio.unlock();
        if (this.state.inclinometer.activationCount % 3 === 0) {
          this.audio.playReverse();
        } else {
          this.audio.playActivate();
        }
      }
      }
      this.input.tiltRight = true;
    } else if (key === "f") {
      event.preventDefault();
      if (!event.repeat && this.state.status === "running") {
        this.state.inclinometer.registerActivation(this.state.conveyorSystem);
      if (this.audio) {
        this.audio.unlock();
        if (this.state.inclinometer.activationCount % 3 === 0) {
          this.audio.playReverse();
        } else {
          this.audio.playActivate();
        }
      }
      }
    } else if (key === "shift") {
      this.input.fineTilt = true;
    } else if (key === "1") {
      this.state.inclinometer.selectBob(0);
    } else if (key === "2") {
      this.state.inclinometer.selectBob(1);
    } else if (key === "j") {
      event.preventDefault();
      this.input.bobLeft = true;
    } else if (key === "l") {
      event.preventDefault();
      this.input.bobRight = true;
    } else if (key === "z") {
      this.state.conveyorSystem.setDirection(-1);
    } else if (key === "x") {
      this.state.conveyorSystem.setDirection(1);
    } else if (key === "c") {
      this.state.conveyorSystem.cycleDirection();
    } else if (key === " " || key === "p") {
      event.preventDefault();
      this.togglePause();
    } else if (key === "r") {
      this.reset();
    } else if (key === "n") {
      this.nextLevel();
    } else if (key === "g") {
      this.state.debugGrid = !this.state.debugGrid;
    }
  }

  handleKeyUp(event) {
    const key = event.key.toLowerCase();
    if (this.audio) {
      this.audio.unlock();
    }

    if (key === "m" && this.audio) {
      this.audio.toggleMute();
      return;
    }

    if (key === "arrowleft" || key === "a") {
      this.input.left = false;
    } else if (key === "arrowright" || key === "d") {
      this.input.right = false;
    } else if (key === "arrowup" || key === "w") {
      this.input.up = false;
    } else if (key === "arrowdown" || key === "s") {
      this.input.down = false;
    } else if (key === "q") {
      this.input.tiltLeft = false;
    } else if (key === "e") {
      this.input.tiltRight = false;
    } else if (key === "shift") {
      this.input.fineTilt = false;
    } else if (key === "j") {
      this.input.bobLeft = false;
    } else if (key === "l") {
      this.input.bobRight = false;
    }
  }

  toLogicalCoords(event) {
    const rect = this.renderer.canvas.getBoundingClientRect();
    const scaleX = this.config.CANVAS.LOGICAL_WIDTH / Math.max(1, rect.width);
    const scaleY = this.config.CANVAS.LOGICAL_HEIGHT / Math.max(1, rect.height);
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  handlePointerDown(event) {
    const { x, y } = this.toLogicalCoords(event);
    const inc = this.state.inclinometer;

    // Priority 1: grab either movable brass plumb bob
    const hitIndex = inc.hitTestBob(x, y);
    if (hitIndex !== -1) {
      inc.selectBob(hitIndex);
      inc.draggingBobIndex = hitIndex;
      inc.setBobPositionFromWorld(hitIndex, x, y);
      this.renderer.canvas.style.cursor = "grabbing";
      return;
    }

    // Priority 2: grab the balance beam or dial ring to adjust angle directly
    if (inc.hitTestBeam(x, y)) {
      inc.draggingBeam = true;
      inc.setAngleFromPointer(x, y);
      this.renderer.canvas.style.cursor = "grabbing";
    }
  }

  handlePointerMove(event) {
    const inc = this.state.inclinometer;
    const { x, y } = this.toLogicalCoords(event);
    if (inc.draggingBobIndex !== -1) {
      inc.setBobPositionFromWorld(inc.draggingBobIndex, x, y);
      return;
    }
    if (inc.draggingBeam) {
      inc.setAngleFromPointer(x, y);
      return;
    }
    const hover = inc.hitTestBob(x, y) !== -1 || inc.hitTestBeam(x, y);
    this.renderer.canvas.style.cursor = hover ? "grab" : "default";
  }

  handlePointerUp() {
    const inc = this.state.inclinometer;
    if (inc.draggingBeam && this.state.status === "running") {
      inc.registerActivation(this.state.conveyorSystem);
    }
    if (inc.draggingBobIndex !== -1 || inc.draggingBeam) {
      inc.draggingBobIndex = -1;
      inc.draggingBeam = false;
      this.renderer.canvas.style.cursor = "default";
    }
  }

  handleWheel(event) {
    event.preventDefault();
    if (this.state.status !== "running") {
      return;
    }
    const dir = Math.sign(event.deltaY);
    const scale = event.shiftKey ? this.config.LOAD.FINE_TILT_SCALE : 1;
    this.state.inclinometer.nudgeAngle(dir * this.config.LOAD.WHEEL_STEP_RAD * scale);
  }

  syncStatusUI() {
    const { statusEl } = this.ui;
    if (!statusEl) {
      return;
    }

    const isRunning = this.state.status === "running";
    statusEl.textContent = isRunning ? "RUNNING" : "PAUSED";
    statusEl.className = isRunning
      ? "status-pill status-running"
      : "status-pill status-paused";
  }

  loop(timestamp) {
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), this.config.LOOP.MAX_DT);

    this.updateFps(rawDt);

    if (this.state.status === "running") {
      this.update(dt);
    }

    this.renderer.render(this.state);
    this.rafId = requestAnimationFrame(this.boundLoop);
  }

  updateFps(rawDt) {
    if (!this.ui.fpsEl || rawDt <= 0) {
      return;
    }

    this.fpsAccumTime += rawDt;
    this.fpsAccumFrames += 1;

    if (this.fpsAccumTime >= this.config.LOOP.FPS_SAMPLE_INTERVAL) {
      const fps = Math.round(this.fpsAccumFrames / this.fpsAccumTime);
      this.ui.fpsEl.textContent = `FPS: ${fps}`;
      this.fpsAccumTime = 0;
      this.fpsAccumFrames = 0;
    }
  }

  /**
   * Advance game simulation by dt seconds.
   * Future phases will plug hazards, sluice control, and scoring in here.
   */
  update(dt) {
    this.state.elapsedTime += dt;
    this.state.frameCount += 1;

    // Phase 16: Level 2 periodic conveyor direction reversals
    const lv = this.state.currentLevel;
    if (lv && lv.autoReverseInterval > 0) {
      this.state.autoReverseTimer = (this.state.autoReverseTimer || lv.autoReverseInterval) - dt;
      if (this.state.autoReverseTimer <= 0) {
        this.state.autoReverseTimer = lv.autoReverseInterval;
        this.state.conveyorSystem.reverseDirection();
        if (this.audio) {
          this.audio.playReverse();
        }
      }
    }

    this.state.conveyorSystem.update(dt);
    this.state.player.update(dt, this.input, this.state.colliders);
    this.state.inclinometer.update(dt, this.input, this.state.player);
    this.state.loadManager.update(dt, this.state.inclinometer.angle, this.state.player, this.state.conveyorSystem);
    const prevDone = this.state.collisions.getCompletedCount();
    this.state.collisions.update(dt, this.state);
    if (this.state.collisions.getCompletedCount() > prevDone && this.audio) {
      this.audio.playCheckpoint();
    }
    const prevHits = this.state.waterSystem.hazardHits;
    this.state.waterSystem.update(dt, this.state.inclinometer, this.state.player);
    if (this.state.waterSystem.hazardHits > prevHits && this.audio) {
      this.audio.playHit();
    }
    this.updateClouds(dt);
    this.updateRipples(dt);
    this.updateRain(dt);

    // Phase 18: Win / Lose conditions
    const allDone =
      this.state.collisions.getCompletedCount() >= this.state.collisions.challenges.length;
    const totalTips = this.state.inclinometer.tipsCount + this.state.loadManager.droppedCount;
    const maxTips = lv && lv.maxTips ? lv.maxTips : 5;
    const timedOut = lv && lv.timeLimit > 0 && this.state.elapsedTime >= lv.timeLimit;
    const floodFailed = this.state.waterSystem.level >= 0.99;

    if (allDone) {
      this.state.status = "victory";
      this.state.endReason = `All ${this.state.collisions.challenges.length} objectives completed!`;
      if (this.audio) {
        this.audio.playVictory();
      }
      if (this.onEnd) {
        this.onEnd("victory", this.state);
      }
      this.syncStatusUI();
    } else if (totalTips >= maxTips || floodFailed || timedOut) {
      this.state.status = "gameover";
      this.state.endReason = timedOut
        ? "Time ran out before objectives finished."
        : floodFailed
          ? "Monsoon water overflowed the sluice!"
          : `Too many loads tipped (${totalTips}/${maxTips}).`;
      if (this.audio) {
        this.audio.playFail();
      }
      if (this.onEnd) {
        this.onEnd("gameover", this.state);
      }
      this.syncStatusUI();
    }
  }

  updateClouds(dt) {
    const w = this.config.CANVAS.LOGICAL_WIDTH;
    const clouds = this.state.clouds;

    for (let i = 0; i < clouds.length; i += 1) {
      const c = clouds[i];
      c.x += c.speed * dt;
      if (c.x - c.width * 0.6 > w + 40) {
        c.x = -c.width * 0.7;
      }
    }
  }

  updateRipples(dt) {
    const ripples = this.state.ripples;

    for (let i = 0; i < ripples.length; i += 1) {
      const rp = ripples[i];
      rp.age += dt;
      rp.radius += dt * 16;
      rp.y += dt * 12;

      if (rp.age >= rp.maxAge || rp.y > this.config.WORLD.CHANNEL_BOTTOM_Y) {
        ripples[i] = this.spawnRipple(0);
      }
    }
  }

  updateRain(dt) {
    const w = this.config.CANVAS.LOGICAL_WIDTH;
    const maxY = this.config.WORLD.PLATFORM_Y + 24;
    const drops = this.state.rainDrops;

    for (let i = 0; i < drops.length; i += 1) {
      const drop = drops[i];
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;

      if (drop.y > maxY) {
        drop.y = -drop.length - Math.random() * 40;
        drop.x = Math.random() * (w + 150);
      } else if (drop.x < -30) {
        drop.x = w + 15;
      }
    }
  }
}
