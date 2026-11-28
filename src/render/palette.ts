/** Single source of colour for the 3D scene. Warm golds, with orange reserved for the exit. */
export const COLORS = {
  wall: '#e8b22e',
  post: '#dba424',
  outer: '#cf961c',
  cap: '#fbe6a2',
  low: '#f3d77f',
  lowCap: '#c4841a',
  floor: '#f0cd70',
  ground: '#d9ad4e',
  exit: '#e2522a',
  exitDark: '#8f2c14',
  beacon: '#ff6a2b',
  beaconCore: '#ffd2a1',
  trail: '#e1820f',
  skyTop: '#c3d4d8',
  skyHorizon: '#fbe8bd',
  fog: '#f4dfab',
  sun: '#fff1cf',
  hemiSky: '#fff4dc',
  hemiGround: '#b98a2e',
  characterSuit: '#26324a',
  characterTrim: '#f2ede1',
  characterPack: '#3a2f25',
} as const;

/** Landmark symbol colours, indexed by symbol. Deep, matte, never neon. */
export const SYMBOL_COLORS: readonly string[] = [
  '#2f6690',
  '#3a7d44',
  '#9b2335',
  '#5b3f8c',
  '#f2efe6',
  '#1f4e5a',
  '#8a5a2b',
  '#2b2b2f',
];

export const SYMBOL_NAMES: readonly string[] = [
  'Orb',
  'Pyramid',
  'Cube',
  'Diamond',
  'Ring',
  'Hexagon',
  'Cross',
  'Star',
];
