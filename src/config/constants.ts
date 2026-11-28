/**
 * Global tuning values. World units are metres; +y is up.
 * The maze occupies x in [0, width * CELL_SIZE] and z in [0, height * CELL_SIZE].
 */

export const CELL_SIZE = 4;
export const WALL_THICKNESS = 0.4;
export const POST_SIZE = 0.56;

/** Main walls block sight: the camera is never allowed above CAMERA.maxHeight. */
export const WALL_HEIGHT = 3.6;
export const OUTER_WALL_HEIGHT = 4.4;
/** Low blockades: you can see over them, but you cannot cross them. */
export const LOW_WALL_HEIGHT = 1.2;
export const CAP_HEIGHT = 0.08;

export const EXIT = {
  gateHeight: 4.8,
  alcoveDepth: 3.2,
  /** Beacon height is raised in steps until the start view can see it. */
  beaconHeight: 36,
  beaconMaxHeight: 96,
  beaconHeightStep: 6,
} as const;

export const PLAYER = {
  radius: 0.35,
  height: 1.8,
  walkSpeed: 4.2,
  sprintSpeed: 7.2,
  acceleration: 32,
  deceleration: 28,
  turnSharpness: 14,
  jumpVelocity: 4.8,
  gravity: 16,
  strideLength: 1.25,
  staminaMax: 100,
  sprintDrain: 22,
  staminaRegen: 18,
  regenDelay: 0.7,
  /** After running dry, sprint unlocks again at this much stamina. */
  sprintRecover: 25,
} as const;

export const CAMERA = {
  fov: 62,
  near: 0.1,
  far: 600,
  targetHeight: 1.55,
  distance: 4.6,
  minDistance: 0.35,
  minPitch: -0.6,
  maxPitch: 1.05,
  /** Keeps the camera below the wall tops so the maze is never revealed. */
  maxHeight: 3.0,
  minHeight: 0.35,
  collisionRadius: 0.22,
  followSharpness: 18,
  zoomInSharpness: 30,
  zoomOutSharpness: 5,
  lookScale: 0.0022,
} as const;

export const PHYSICS = {
  fixedStep: 1 / 120,
  maxFrameTime: 0.25,
} as const;

export type MazeSizeName = 'small' | 'medium' | 'large';

export const MAZE = {
  dailySize: 21,
  sizes: { small: 13, medium: 19, large: 25 } as Readonly<Record<MazeSizeName, number>>,
  /** Extra openings that create loops, relative to the cell count. */
  loopFactor: 0.06,
  /** Fraction of remaining internal walls turned into low blockades. */
  lowWallFactor: 0.1,
  /** Relative weight for carving straight on once a corridor is 2+ cells long (1 = no bias). */
  straightWeight: 0.45,
  /** Chance the carver branches from a random earlier cell instead of the newest. */
  branchChance: 0.18,
  landmarkCount: 8,
} as const;

export const DAILY = {
  /** Bump to change every daily maze (e.g. after a generator change). */
  version: 1,
  epoch: '2026-01-01',
} as const;

export const STORAGE_KEYS = {
  settings: 'maze-run/settings/v1',
  profile: 'maze-run/profile/v1',
  progress: 'maze-run/progress/v1',
  scores: 'maze-run/scores/v1',
} as const;
