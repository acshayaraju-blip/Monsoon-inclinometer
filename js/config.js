/**
 * Global configuration and constants for Monsoon Inclinometer.
 * Centralizing values here makes later phases (physics, hazards, levels)
 * easy to tune without scattering magic numbers across modules.
 */
const GameConfig = Object.freeze({
  CANVAS: Object.freeze({
    LOGICAL_WIDTH: 960,
    LOGICAL_HEIGHT: 540,
  }),

  LOOP: Object.freeze({
    // Clamp delta time (seconds) to avoid large jumps after tab switches.
    MAX_DT: 0.05,
    FPS_SAMPLE_INTERVAL: 0.5,
  }),

  WORLD: Object.freeze({
    HORIZON_Y: 380,
    GROUND_Y: 430,
    RAIN_DROP_COUNT: 90,
  }),

  COLORS: Object.freeze({
    SKY_TOP: "#0d1f2b",
    SKY_MID: "#163242",
    SKY_BOTTOM: "#1f4252",
    RIDGE_FAR: "#132936",
    RIDGE_NEAR: "#0f202a",
    GROUND: "#0a151c",
    GRID: "rgba(148, 210, 224, 0.09)",
    RAIN: "rgba(165, 225, 240, 0.32)",
    INSTRUMENT_BODY: "#142630",
    INSTRUMENT_RING: "#5bc0de",
    INSTRUMENT_TICK: "rgba(230, 241, 245, 0.55)",
    NEEDLE: "#f0b429",
    TEXT_PRIMARY: "#e6f1f5",
    TEXT_MUTED: "#8aa7b5",
    OVERLAY_BG: "rgba(9, 17, 23, 0.58)",
  }),
});
