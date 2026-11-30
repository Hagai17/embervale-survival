// Embervale tuning: every number that shapes the survival loop lives here,
// so the day-night rhythm, the gather/craft economy and the wolf threat can be
// balanced in one place.
export const WORLD = {
  width: 2600,
  height: 1900,
  trees: 46,
  stones: 22,
  bushes: 16,
  flowers: 90,
  ponds: 2,
};

export const DAY = {
  // One full day-night cycle, in seconds of real play.
  cycleSeconds: 180,
  // Fraction of the cycle that is daylight (dawn 0.00-0.06, day to 0.62, dusk to 0.70, night after).
  daylightEnd: 0.62,
  duskEnd: 0.70,
};

export const PLAYER = {
  radius: 16,
  speed: 175,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains from full to empty in this many seconds at rest (faster at night).
  hungerSeconds: 260,
  nightHungerMultiplier: 1.35,
  starveDamagePerSecond: 2.5,
  regenNearFirePerSecond: 2.5,
  regenFedPerSecond: 0.6,
  axeRange: 96,
  axeDamage: 1,
  axeCooldownSeconds: 0.38,
  pickupRadius: 34,
};

export const TREE = { radius: 22, hits: 3, woodPerHit: 1, woodOnFall: 2 };
export const STONE = { radius: 20, hits: 4, stonePerHit: 1, stoneOnBreak: 2 };
export const BUSH = { radius: 18, berries: 3, regrowSeconds: 55 };

export const WOLF = {
  radius: 15,
  health: 3,
  speedDay: 95,
  speedNight: 150,
  biteDamage: 12,
  biteCooldownSeconds: 1.1,
  senseRadius: 620,
  // Wolves will not step inside this radius of a lit campfire.
  fireAvoidRadius: 150,
  emberDropMin: 1,
  emberDropMax: 2,
  // Spawns per night, plus one per day survived.
  baseSpawnsPerNight: 3,
};

export const CRAFT = {
  campfire: { wood: 3, stone: 2, lightRadius: 230, label: 'Campfire', key: '1' },
  torch: { wood: 1, ember: 1, lightRadius: 130, label: 'Torch', key: '2' },
  wall: { wood: 2, label: 'Palisade Wall', key: '3' },
  meal: { berry: 2, label: 'Cooked Meal', key: '4', needsFire: true },
};

export const FIRE = { radius: 26, healRadius: 170 };
export const WALL = { radius: 20, health: 6 };

export const FOOD = {
  berryHunger: 22,
  mealHunger: 60,
  mealHealth: 12,
};

export const WEATHER = {
  rainChancePerDay: 0.3,
  rainMinSeconds: 22,
  rainMaxSeconds: 42,
};

export const KEYS = {
  eatBerry: 'KeyX',
  eatMeal: 'KeyC',
  interact: 'KeyE',
  pause: 'KeyP',
  restart: 'KeyR',
  help: 'KeyH',
};

export const COLORS = {
  grass: '#4d7a3a',
  grassDark: '#42682f',
  grassLight: '#5d8a44',
  dirt: '#8a6b45',
  pine: '#2c5a2e',
  pineDark: '#22451f',
  trunk: '#6b4a2f',
  stone: '#8d8d94',
  stoneDark: '#6f6f76',
  berryBush: '#3d6b2f',
  berry: '#d43d4f',
  pond: '#3f7fa8',
  pondDeep: '#2c5f82',
  playerCloak: '#c98a2e',
  playerSkin: '#e8b98a',
  wolf: '#3a3a44',
  wolfEye: '#ff5a3c',
  ember: '#ff8c2e',
  fire: '#ff9a2e',
  wall: '#7a5a34',
  night: '#0b1026',
};
