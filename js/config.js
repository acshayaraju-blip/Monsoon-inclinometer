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
    HORIZON_Y: 220,
    PLATFORM_Y: 422,
    CHANNEL_TOP_X: 480,
    CHANNEL_TOP_Y: 238,
    CHANNEL_BOTTOM_Y: 540,
    RAIN_DROP_COUNT: 110,
    CLOUD_COUNT: 7,
    RIPPLE_COUNT: 18,
  }),

  COLORS: Object.freeze({
    // Monsoon overcast sky
    SKY_TOP: "#263f4c",
    SKY_MID: "#496d78",
    SKY_HORIZON: "#90b0b2",
    SKY_GLOW: "rgba(218, 233, 224, 0.30)",

    // Clouds & mist
    CLOUD_LIGHT: "rgba(215, 228, 227, 0.24)",
    CLOUD_DARK: "rgba(44, 67, 78, 0.28)",
    MIST: "rgba(186, 212, 210, 0.26)",
    MIST_SOFT: "rgba(196, 218, 214, 0.14)",

    // Layered mountains
    MOUNTAIN_FAR: "#53747b",
    MOUNTAIN_MID: "#3c5f5d",
    MOUNTAIN_NEAR: "#2d5345",
    TREE_SILHOUETTE: "#214033",

    // Rice terraces & bunds
    TERRACE_GRASS_TOP: "#5d9646",
    TERRACE_GRASS_MID: "#498037",
    TERRACE_GRASS_DEEP: "#33632b",
    TERRACE_WATER_LIGHT: "rgba(132, 178, 174, 0.42)",
    TERRACE_WATER_DARK: "rgba(46, 86, 78, 0.46)",
    BUND_TOP: "#5a6b37",
    BUND_SIDE: "#4d3c2b",
    BUND_SHADOW: "#35281c",
    STALK_BRIGHT: "#7db94d",
    STALK_MID: "#5c993c",
    STALK_DARK: "#3f742b",

    // Water channel & sluice
    BANK_STONE: "#5c6460",
    BANK_STONE_DARK: "#3a423e",
    WATER_DEEP: "#1f5663",
    WATER_MID: "#2e7884",
    WATER_LIGHT: "#63a9b0",
    FOAM: "rgba(225, 244, 245, 0.72)",
    RIPPLE: "rgba(210, 238, 240, 0.42)",

    // Timber sluice & wooden platform
    WOOD_LIGHT: "#8c6543",
    WOOD_MID: "#6c4b30",
    WOOD_DARK: "#49321f",
    WOOD_WET: "#332215",
    WOOD_GRAIN: "rgba(38, 24, 14, 0.35)",
    IRON: "#2e363a",

    // Foliage & rain
    FERN_LIGHT: "#4c8a3d",
    FERN_DARK: "#254d25",
    RAIN: "rgba(205, 232, 236, 0.34)",

    // Instrument & UI
    INSTRUMENT_BODY: "#172a32",
    INSTRUMENT_RING: "#6fc7d8",
    INSTRUMENT_TICK: "rgba(230, 241, 245, 0.62)",
    NEEDLE: "#f0b429",
    TEXT_PRIMARY: "#eef6f5",
    TEXT_MUTED: "#bfd4d4",
    GRID: "rgba(210, 238, 240, 0.14)",
    OVERLAY_BG: "rgba(12, 24, 28, 0.56)",
  }),
});
