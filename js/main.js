/**
 * Bootstrap entry point for Monsoon Inclinometer.
 */
document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("game-canvas");
  if (!canvas) {
    throw new Error("Could not find #game-canvas element.");
  }

  const game = new Game(canvas, GameConfig, {
    statusEl: document.getElementById("status-indicator"),
    fpsEl: document.getElementById("fps-display"),
  });

  game.start();

  // Expose instance for quick inspection during development.
  window.monsoonGame = game;
});
