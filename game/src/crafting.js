// Crafting and building: what each recipe costs, where a structure can go, and
// the spend-one-resource-to-save-another choices (wood into firelight, berries
// into a meal, embers into a torch). Nothing here draws; render.js shows it.
import { CRAFT, FIRE, WALL } from './config.js';

function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

/** The four recipes, in HUD order, with live affordability for `player`. */
export function recipeList(player) {
  const nearFire = (fires) => fires.some((f) => distance(player.x, player.y, f.x, f.y) < 260);
  return [
    {
      id: 'campfire', ...CRAFT.campfire,
      cost: [{ item: 'wood', n: CRAFT.campfire.wood }, { item: 'stone', n: CRAFT.campfire.stone }],
      can: player.wood >= CRAFT.campfire.wood && player.stone >= CRAFT.campfire.stone,
      hint: 'Light + warmth. Wolves keep their distance.',
    },
    {
      id: 'torch', ...CRAFT.torch,
      cost: [{ item: 'wood', n: CRAFT.torch.wood }, { item: 'ember', n: CRAFT.torch.ember }],
      can: player.wood >= CRAFT.torch.wood && player.ember >= CRAFT.torch.ember,
      hint: 'Carry light with you into the dark.',
    },
    {
      id: 'wall', ...CRAFT.wall,
      cost: [{ item: 'wood', n: CRAFT.wall.wood }],
      can: player.wood >= CRAFT.wall.wood,
      hint: 'A palisade that takes bites for you.',
    },
    {
      id: 'meal', ...CRAFT.meal,
      cost: [{ item: 'berry', n: CRAFT.meal.berry }],
      can: player.berry >= CRAFT.meal.berry,
      needsFire: true,
      hint: 'Cook by a campfire: 2 berries become a hearty meal.',
    },
  ];
}

/** Can the player afford `recipe` right now (fires needed only for the meal)? */
export function canCraft(state, recipe) {
  const player = state.player;
  if (recipe.id === 'campfire') return player.wood >= CRAFT.campfire.wood && player.stone >= CRAFT.campfire.stone;
  if (recipe.id === 'torch') return player.wood >= CRAFT.torch.wood && player.ember >= CRAFT.torch.ember;
  if (recipe.id === 'wall') return player.wood >= CRAFT.wall.wood;
  if (recipe.id === 'meal') {
    if (player.berry < CRAFT.meal.berry) return false;
    return state.fires.some((f) => distance(player.x, player.y, f.x, f.y) < 260);
  }
  return false;
}

/**
 * Craft `id` at the mouse point (for structures) or on the player (for items).
 * Returns an event string, or null when it cannot be built.
 */
export function craft(state, id, atX, atY) {
  const player = state.player;
  if (state.over) return null;
  if (id === 'campfire') {
    if (player.wood < CRAFT.campfire.wood || player.stone < CRAFT.campfire.stone) return 'too-poor';
    const spot = freeSpot(state, atX, atY, FIRE.radius + 30);
    if (!spot) return 'no-room';
    player.wood -= CRAFT.campfire.wood;
    player.stone -= CRAFT.campfire.stone;
    state.fires.push({ x: spot.x, y: spot.y, radius: FIRE.radius, flicker: 0 });
    player.built += 1;
    state.floaters.push({ x: spot.x, y: spot.y - 34, text: 'Campfire lit', life: 1.4, color: '#ffb347' });
    return 'craft-fire';
  }
  if (id === 'torch') {
    if (player.wood < CRAFT.torch.wood || player.ember < CRAFT.torch.ember) return 'too-poor';
    player.wood -= CRAFT.torch.wood;
    player.ember -= CRAFT.torch.ember;
    player.torch += 1;
    player.built += 1;
    return 'craft-torch';
  }
  if (id === 'wall') {
    if (player.wood < CRAFT.wall.wood) return 'too-poor';
    const spot = freeSpot(state, atX, atY, WALL.radius + 24);
    if (!spot) return 'no-room';
    player.wood -= CRAFT.wall.wood;
    state.walls.push({ x: spot.x, y: spot.y, radius: WALL.radius, health: WALL.health, maxHealth: WALL.health, shake: 0 });
    player.built += 1;
    return 'craft-wall';
  }
  if (id === 'meal') {
    if (player.berry < CRAFT.meal.berry) return 'too-poor';
    if (!state.fires.some((f) => distance(player.x, player.y, f.x, f.y) < 260)) return 'need-fire';
    player.berry -= CRAFT.meal.berry;
    player.meal += 1;
    player.built += 1;
    state.floaters.push({ x: player.x, y: player.y - 34, text: '+1 cooked meal', life: 1.2, color: '#ffd27a' });
    return 'craft-meal';
  }
  return null;
}

/**
 * Find a buildable spot near (x, y): inside the world, clear of the player,
 * trees, stones, fires and walls. Returns {x, y} or null.
 */
export function freeSpot(state, x, y, radius) {
  const px = Math.max(radius + 10, Math.min(2600 - radius - 10, x));
  const py = Math.max(radius + 10, Math.min(1900 - radius - 10, y));
  if (distance(px, py, state.player.x, state.player.y) < radius + state.player.radius) return null;
  for (const node of state.world.nodes) {
    if (node.kind !== 'tree' && node.kind !== 'stone') continue;
    if (node.fallen || node.broken) continue;
    if (distance(px, py, node.x, node.y) < radius + node.radius * 0.6) return null;
  }
  for (const fire of state.fires) {
    if (distance(px, py, fire.x, fire.y) < radius + fire.radius) return null;
  }
  for (const wall of state.walls) {
    if (distance(px, py, wall.x, wall.y) < radius + wall.radius) return null;
  }
  return { x: px, y: py };
}
