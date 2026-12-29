/**
 * Level definitions and beginner-friendly stage tuning for Monsoon Inclinometer.
 * Level 1 ("Calm Valley") is a guided introductory stage with calm water,
 * slow conveyor belts, fewer loads, and easy balancing challenges.
 */
const GameLevels = Object.freeze([
  Object.freeze({
    id: 1,
    name: "Calm Valley",
    subtitle: "Guided Beginner Stage",
    conveyorSpeed: 52,          // gentle beginner belt speed (px/s)
    water: Object.freeze({
      baseLevel: 0.18,          // calm low water
      baseRiseRate: 0.012,      // slow buildup
      balancedDrain: 0.06,      // generous drainage when balanced
      surgeAmplitude: 0.08,     // mild wave motion
      runoffInterval: 18.0,     // rare runoff cascades
      runoffWarnSec: 2.6,       // extra telegraph warning time
      runoffActiveSec: 2.0,     // shorter surge duration
    }),
    loads: Object.freeze([
      Object.freeze({ kind: "drum", platformId: "left-t1", x: 240 }),
      Object.freeze({ kind: "sack", platformId: "sluice-bridge", x: 480 }),
      Object.freeze({ kind: "crate", platformId: "right-t1", x: 720 }),
    ]),
    challenges: Object.freeze([
      Object.freeze({ id: "balance-3s", label: "Step 1: Keep sluice balanced for 3s (Q/E or drag)" }),
      Object.freeze({ id: "reverse-belt", label: "Step 2: Press F 3× to reverse slow conveyors" }),
      Object.freeze({ id: "conveyor-load", label: "Step 3: Move a load onto the Lower Conveyor" }),
    ]),
  }),
]);
