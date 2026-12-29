/**
 * Core Game controller managing state, input hooks, and the main loop.
 */
class Game {
  constructor(canvas, config, ui = {}) {
    this.config = config;
    this.renderer = new Renderer(canvas, config);
    this.ui = {
      statusEl: ui.statusEl || null,
      fpsEl: ui.fpsEl || null,
    };

    this.rafId = null;
    this.lastTimestamp = 0;
    this.fpsAccumTime = 0;
    this.fpsAccumFrames = 0;

    this.state = this.createInitialState();

    this.boundLoop = this.loop.bind(this);
    this.boundResize = () => this.renderer.resize();
    this.boundKeyDown = this.handleKeyDown.bind(this);
  }

  createInitialState() {
    return {
      status: "running", // "running" | "paused"
      elapsedTime: 0,
      frameCount: 0,
      debugGrid: true,
      inclinometerAngle: 0,
      rainDrops: this.createRainDrops(this.config.WORLD.RAIN_DROP_COUNT),
    };
  }

  createRainDrops(count) {
    const w = this.config.CANVAS.LOGICAL_WIDTH;
    const h = this.config.WORLD.GROUND_Y;
    const drops = [];

    for (let i = 0; i < count; i += 1) {
      drops.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: -85 - Math.random() * 45,
        vy: 360 + Math.random() * 190,
        length: 10 + Math.random() * 12,
      });
    }

    return drops;
  }

  start() {
    if (this.rafId !== null) {
      return;
    }

    window.addEventListener("resize", this.boundResize);
    window.addEventListener("keydown", this.boundKeyDown);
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
  }

  togglePause() {
    this.state.status = this.state.status === "running" ? "paused" : "running";
    this.syncStatusUI();
  }

  reset() {
    const keepGrid = this.state.debugGrid;
    this.state = this.createInitialState();
    this.state.debugGrid = keepGrid;
    this.fpsAccumTime = 0;
    this.fpsAccumFrames = 0;
    this.syncStatusUI();
  }

  handleKeyDown(event) {
    const key = event.key.toLowerCase();

    if (key === " " || key === "p") {
      event.preventDefault();
      this.togglePause();
    } else if (key === "r") {
      this.reset();
    } else if (key === "d") {
      this.state.debugGrid = !this.state.debugGrid;
    }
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
   * Future phases will plug physics, player input, and hazards in here.
   */
  update(dt) {
    this.state.elapsedTime += dt;
    this.state.frameCount += 1;

    // Gentle placeholder oscillation to confirm the loop and transform pipeline
    this.state.inclinometerAngle = Math.sin(this.state.elapsedTime * 1.1) * 0.42;

    this.updateRain(dt);
  }

  updateRain(dt) {
    const w = this.config.CANVAS.LOGICAL_WIDTH;
    const groundY = this.config.WORLD.GROUND_Y;
    const drops = this.state.rainDrops;

    for (let i = 0; i < drops.length; i += 1) {
      const drop = drops[i];
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;

      if (drop.y > groundY) {
        drop.y = -drop.length - Math.random() * 40;
        drop.x = Math.random() * (w + 120);
      } else if (drop.x < -20) {
        drop.x = w + 10;
      }
    }
  }
}
