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
    HITBOX_PLAYER: "rgba(126, 231, 135, 0.85)",
    HITBOX_SOLID: "rgba(240, 180, 41, 0.85)",
    PLATFORM_DEBUG: "rgba(111, 199, 216, 0.90)",
    RAMP_DEBUG: "rgba(245, 200, 91, 0.95)",
    MARKER_GLOW: "rgba(245, 200, 91, 0.90)",

    // Player character (monsoon sluice keeper)
    PLAYER_COAT: "#e5a92a",
    PLAYER_COAT_LIGHT: "#f5c85b",
    PLAYER_COAT_DARK: "#b37c16",
    PLAYER_HAT: "#c49c5d",
    PLAYER_HAT_LIGHT: "#dec089",
    PLAYER_HAT_DARK: "#8e6c38",
    PLAYER_SKIN: "#c99672",
    PLAYER_PANTS: "#2b3b42",
    PLAYER_BOOTS: "#1d262b",
    PLAYER_SATCHEL: "#6b4328",
  }),

  PLAYER: Object.freeze({
    SPAWN_X: 330,
    WIDTH: 34,
    HEIGHT: 68,
    MAX_SPEED: 250,
    ACCEL: 1450,
    FRICTION: 1250,
    ANIM_SPEED: 9.5,
    MIN_X: 26,
    MAX_X: 934,
  }),

  INCLINOMETER: Object.freeze({
    PIVOT_X: 480,
    PIVOT_Y: 356,
    DIAL_RADIUS: 42,
    ARM_LENGTH: 82,
    MAX_ANGLE_DEG: 38,
    SAFE_DEG: 6,
    WARNING_DEG: 22,
    INPUT_TORQUE: 2.35,      // rad/s^2 from Q/E keys
    PLAYER_WEIGHT_TORQUE: 0.42, // subtle torque from player offset on deck/bridge
    RESTORING_K: 1.55,       // gentle restoring spring toward level
    DAMPING: 2.8,            // angular velocity damping
  }),

  PLUMB_BOB: Object.freeze({
    MIN_OFFSET: 0.34,        // closest to pivot (as fraction of ARM_LENGTH)
    MAX_OFFSET: 0.96,        // furthest out on beam
    DEFAULT_OFFSET: 0.65,
    SLIDE_SPEED: 0.75,       // fraction of arm per second (keyboard)
    TORQUE_FACTOR: 1.95,     // rotational torque from (right - left) lever arm difference
    CHAIN_LENGTH: 28,
    PENDULUM_G: 18.0,        // restoring gravity stiffness for hanging bob swing
    PENDULUM_DAMPING: 3.4,
    GRAB_RADIUS: 22,         // pointer hit radius for dragging a bob
  }),

  LOAD: Object.freeze({
    HALF_WIDTH: 14,
    HEIGHT: 18,
    MAX_OFFSET: 72,          // distance from pivot along beam before tipping off
    GRAVITY: 210,            // px/s^2 slide acceleration scale along tilt
    STATIC_ANGLE_DEG: 3.8,   // gentle static hold inside this angle when stopped
    FRICTION: 2.6,           // dynamic viscous friction along beam surface
    TORQUE_FACTOR: 1.85,     // load offset adds real tipping torque back onto beam
    FINE_TILT_SCALE: 0.38,   // Shift+Q/E precision multiplier
    WHEEL_STEP_RAD: 0.045,   // subtle mouse wheel angle adjustment per tick
    RECOVERY_SEC: 1.8,       // seconds before a tipped load respawns on beam
  }),

  TERRACE_LOADS: Object.freeze({
    TILT_GRAVITY: 260,       // px/s^2 acceleration along terraces from inclinometer tilt
    RAMP_GRAVITY: 320,       // px/s^2 gravity acceleration down switchback ramps
    FALL_GRAVITY: 560,       // px/s^2 free-fall gravity when off a platform
    STATIC_ANGLE_DEG: 3.0,   // gentle hold when inclinometer is nearly level
    PUSH_IMPULSE: 145,       // horizontal speed imparted when player pushes a load
    MAX_SPEED: 230,
    INITIAL: Object.freeze([
      Object.freeze({ kind: "drum", platformId: "left-t3", x: 240 }),
      Object.freeze({ kind: "crate", platformId: "right-t3", x: 710 }),
      Object.freeze({ kind: "sack", platformId: "sluice-bridge", x: 480 }),
      Object.freeze({ kind: "crate", platformId: "left-t1", x: 220 }),
      Object.freeze({ kind: "drum", platformId: "right-t1", x: 740 }),
    ]),
  }),

  /**
   * Walkable horizontal terrace platforms & bridges.
   * Ordered bottom-to-top; every surface has safe left/right bounds so the
   * player cannot fall off unexpectedly.
   */
  PLATFORMS: Object.freeze([
    Object.freeze({ id: "main-deck", label: "Main Deck", kind: "deck", x1: 26, x2: 934, y: 422 }),
    Object.freeze({ id: "left-t1", label: "West Terrace 1", kind: "terrace", x1: 36, x2: 348, y: 358 }),
    Object.freeze({ id: "belt-lower", label: "Lower Conveyor", kind: "conveyor", x1: 348, x2: 612, y: 358 }),
    Object.freeze({ id: "right-t1", label: "East Terrace 1", kind: "terrace", x1: 612, x2: 924, y: 358 }),
    Object.freeze({ id: "left-t2", label: "West Terrace 2", kind: "terrace", x1: 36, x2: 376, y: 298 }),
    Object.freeze({ id: "sluice-bridge", label: "Sluice Bridge", kind: "bridge", x1: 376, x2: 584, y: 298 }),
    Object.freeze({ id: "right-t2", label: "East Terrace 2", kind: "terrace", x1: 584, x2: 924, y: 298 }),
    Object.freeze({ id: "left-t3", label: "West Terrace 3", kind: "terrace", x1: 66, x2: 396, y: 242 }),
    Object.freeze({ id: "belt-upper", label: "Upper Conveyor", kind: "conveyor", x1: 396, x2: 564, y: 242 }),
    Object.freeze({ id: "right-t3", label: "East Terrace 3", kind: "terrace", x1: 564, x2: 894, y: 242 }),
  ]),

  CONVEYORS: Object.freeze({
    BELT_SPEED: 96,          // px/s horizontal transport speed
    DEFAULT_DIRECTION: 1,    // 1 = FWD (right), -1 = REV (left), 0 = STOP
    BELTS: Object.freeze([
      Object.freeze({ id: "belt-lower", label: "Lower Belt", x1: 348, x2: 612, y: 358, height: 14 }),
      Object.freeze({ id: "belt-upper", label: "Upper Belt", x1: 396, x2: 564, y: 242, height: 12 }),
    ]),
  }),

  WATER: Object.freeze({
    MIN_Y: 400,              // highest flood crest (slightly above Main Deck 422!)
    MAX_Y: 518,              // lowest calm basin level
    BASE_LEVEL: 0.28,        // starting normalized water height (0..1)
    OVERFLOW_LEVEL: 0.72,    // triggers Main Deck overflow hazard
    BASE_RISE_RATE: 0.032,   // baseline monsoon runoff buildup per second
    BALANCED_DRAIN: 0.045,   // extra drainage when inclinometer is BALANCED
    SURGE_AMPLITUDE: 0.22,   // natural storm wave oscillation
    SURGE_PERIOD_SEC: 18.0,
    RUNOFF_INTERVAL: 9.5,    // seconds between terrace runoff jet surges
    RUNOFF_WARN_SEC: 2.0,    // telegraph warning duration before jet erupts
    RUNOFF_ACTIVE_SEC: 2.8,  // active rushing hazard duration
  }),

  /**
   * Steep switchback paths connecting adjacent terrace levels.
   * Each ramp goes from its lower endpoint (fromPlatform) to its higher
   * endpoint (toPlatform).
   */
  RAMPS: Object.freeze([
    Object.freeze({
      id: "ramp-l0-l1",
      label: "West Switchback A",
      fromId: "main-deck",
      toId: "left-t1",
      x1: 268,
      y1: 422,
      x2: 146,
      y2: 358,
    }),
    Object.freeze({
      id: "ramp-l1-l2",
      label: "West Switchback B",
      fromId: "left-t1",
      toId: "left-t2",
      x1: 112,
      y1: 358,
      x2: 228,
      y2: 298,
    }),
    Object.freeze({
      id: "ramp-l2-l3",
      label: "West Switchback C",
      fromId: "left-t2",
      toId: "left-t3",
      x1: 264,
      y1: 298,
      x2: 152,
      y2: 242,
    }),
    Object.freeze({
      id: "ramp-r0-r1",
      label: "East Switchback A",
      fromId: "main-deck",
      toId: "right-t1",
      x1: 692,
      y1: 422,
      x2: 814,
      y2: 358,
    }),
    Object.freeze({
      id: "ramp-r1-r2",
      label: "East Switchback B",
      fromId: "right-t1",
      toId: "right-t2",
      x1: 848,
      y1: 358,
      x2: 732,
      y2: 298,
    }),
    Object.freeze({
      id: "ramp-r2-r3",
      label: "East Switchback C",
      fromId: "right-t2",
      toId: "right-t3",
      x1: 696,
      y1: 298,
      x2: 808,
      y2: 242,
    }),
  ]),

  // Solid platform colliders (rendered as weathered wooden crates / end stops)
  COLLIDERS: Object.freeze([
    Object.freeze({ id: "left-post", kind: "boundary", x: 0, y: 374, width: 26, height: 48 }),
    Object.freeze({ id: "right-post", kind: "boundary", x: 934, y: 374, width: 26, height: 48 }),
    Object.freeze({ id: "left-crate", kind: "crate", x: 28, y: 390, width: 38, height: 32 }),
    Object.freeze({ id: "right-crate", kind: "crate", x: 894, y: 386, width: 40, height: 36 }),
  ]),
});
