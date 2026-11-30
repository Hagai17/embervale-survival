// The vale itself: a fixed-size clearing of pines, boulders, berry bushes,
// ponds and flowers, generated once per run from a seed. Trees and stones are
// resource nodes with hit points; bushes regrow berries; ponds and flowers are
// scenery. Everything here is data — update and drawing live elsewhere.
import { BUSH, STONE, TREE, WORLD } from './config.js';
import { makeRng, rangeFloat, rangeInt } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_STONE = 'stone';
export const KIND_BUSH = 'bush';
export const KIND_FLOWER = 'flower';
export const KIND_POND = 'pond';

function clearOf(x, y, nodes, margin) {
  for (const node of nodes) {
    const dx = node.x - x;
    const dy = node.y - y;
    const need = (node.radius || 20) + margin;
    if (dx * dx + dy * dy < need * need) return false;
  }
  return true;
}

function scatter(rng, nodes, count, radius, margin, kind, make) {
  let placed = 0;
  let tries = 0;
  while (placed < count && tries < count * 40) {
    tries += 1;
    const x = rangeFloat(rng, 90, WORLD.width - 90);
    const y = rangeFloat(rng, 90, WORLD.height - 90);
    if (!clearOf(x, y, nodes, margin)) continue;
    nodes.push({ kind, x, y, radius, ...make(rng, x, y) });
    placed += 1;
  }
  return placed;
}

/** Build a fresh world from `seed`. The spawn clearing stays empty. */
export function generateWorld(seed) {
  const rng = makeRng(seed);
  const nodes = [];
  const spawn = { x: WORLD.width / 2, y: WORLD.height / 2 };
  // Keep the spawn clearing open so the first seconds are safe.
  nodes.push({ kind: 'clearing', x: spawn.x, y: spawn.y, radius: 150 });

  scatter(rng, nodes, WORLD.trees, TREE.radius, 46, KIND_TREE, () => ({
    hitsLeft: TREE.hits,
    maxHits: TREE.hits,
    sway: rangeFloat(rng, 0, Math.PI * 2),
    shake: 0,
    fallen: false,
  }));
  scatter(rng, nodes, WORLD.stones, STONE.radius, 40, KIND_STONE, () => ({
    hitsLeft: STONE.hits,
    maxHits: STONE.hits,
    shake: 0,
    broken: false,
  }));
  scatter(rng, nodes, WORLD.bushes, BUSH.radius, 40, KIND_BUSH, () => ({
    berries: BUSH.berries,
    regrowIn: 0,
  }));
  scatter(rng, nodes, WORLD.ponds, 110, 190, KIND_POND, () => ({
    wobble: rangeFloat(rng, 0, Math.PI * 2),
  }));
  scatter(rng, nodes, WORLD.flowers, 4, 26, KIND_FLOWER, () => ({
    petal: rangeInt(rng, 0, 3),
  }));
  return { nodes: nodes.filter((n) => n.kind !== 'clearing'), spawn, seed };
}

/** All live resource nodes of one kind. */
export function nodesOf(world, kind) {
  return world.nodes.filter((n) => n.kind === kind && !n.fallen && !n.broken);
}

/** The nearest node of `kind` within `maxDist` of (x, y), or null. */
export function nearestNode(world, kind, x, y, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const node of world.nodes) {
    if (node.kind !== kind || node.fallen || node.broken) continue;
    const dx = node.x - x;
    const dy = node.y - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

/** True when (x, y) with `radius` overlaps any solid node (tree, stone, wall). */
export function hitsSolid(world, x, y, radius, walls) {
  for (const node of world.nodes) {
    if (node.kind !== KIND_TREE && node.kind !== KIND_STONE) continue;
    if (node.fallen || node.broken) continue;
    const dx = node.x - x;
    const dy = node.y - y;
    const need = node.radius * 0.55 + radius;
    if (dx * dx + dy * dy < need * need) return node;
  }
  for (const wall of walls || []) {
    const dx = wall.x - x;
    const dy = wall.y - y;
    const need = wall.radius * 0.8 + radius;
    if (dx * dx + dy * dy < need * need) return wall;
  }
  return null;
}

/** Clamp a point inside the world bounds, keeping `radius` clear of the edge. */
export function clampToWorld(x, y, radius) {
  return {
    x: Math.max(radius + 8, Math.min(WORLD.width - radius - 8, x)),
    y: Math.max(radius + 8, Math.min(WORLD.height - radius - 8, y)),
  };
}
