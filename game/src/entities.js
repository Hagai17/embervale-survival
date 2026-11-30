// The living things: Wren the wanderer, the shade wolves that hunt at night,
// and the ember shards wolves drop. Movement, bites, axe swings and pickups
// live here; drawing lives in render.js.
import { BUSH, DAY, FIRE, FOOD, PLAYER, STONE, TREE, WALL, WOLF } from './config.js';
import { clampToWorld, hitsSolid, nearestNode } from './world.js';
import { rangeFloat, rangeInt } from './random.js';

export function makePlayer(x, y) {
  return {
    x,
    y,
    radius: PLAYER.radius,
    faceX: 0,
    faceY: 1,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    wood: 0,
    stone: 0,
    berry: 0,
    ember: 0,
    meal: 0,
    torch: 0,
    axeTimer: 0,
    axeSwing: 0,
    axeHitX: 0,
    axeHitY: 0,
    hurtTimer: 0,
    walkPhase: 0,
    moving: false,
    daysSurvived: 1,
    wolvesBeaten: 0,
    gathered: 0,
    built: 0,
  };
}

export function makeWolf(x, y, rng) {
  return {
    kind: 'wolf',
    x,
    y,
    radius: WOLF.radius,
    health: WOLF.health,
    biteTimer: 0,
    hurtTimer: 0,
    phase: rangeFloat(rng, 0, Math.PI * 2),
    retreating: false,
  };
}

export function makeShard(x, y) {
  return { kind: 'shard', x, y, radius: 8, bob: 0 };
}

function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Move the player by the input vector, sliding around solid nodes. */
export function movePlayer(player, world, walls, dx, dy, dt) {
  if (dx === 0 && dy === 0) {
    player.moving = false;
    return;
  }
  const len = Math.sqrt(dx * dx + dy * dy);
  const nx = dx / len;
  const ny = dy / len;
  player.faceX = nx;
  player.faceY = ny;
  player.moving = true;
  player.walkPhase += dt * 11;
  const step = PLAYER.speed * dt;
  const tryX = clampToWorld(player.x + nx * step, player.y, player.radius);
  if (!hitsSolid(world, tryX.x, tryX.y, player.radius * 0.8, walls)) {
    player.x = tryX.x;
    player.y = tryX.y;
  }
  const tryY = clampToWorld(player.x, player.y + ny * step, player.radius);
  if (!hitsSolid(world, tryY.x, tryY.y, player.radius * 0.8, walls)) {
    player.x = tryY.x;
    player.y = tryY.y;
  }
}

/**
 * Swing the axe toward (tx, ty): chop the nearest tree or stone in range, or
 * hit a wolf. Returns a short event string for sound and floating text.
 */
export function swingAxe(state, tx, ty) {
  const player = state.player;
  if (player.axeTimer > 0 || state.over) return null;
  player.axeTimer = PLAYER.axeCooldownSeconds;
  player.axeSwing = 0.22;
  const dx = tx - player.x;
  const dy = ty - player.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  player.faceX = dx / len;
  player.faceY = dy / len;
  const reach = PLAYER.axeRange;
  const hx = player.x + player.faceX * (reach * 0.7);
  const hy = player.y + player.faceY * (reach * 0.7);
  player.axeHitX = hx;
  player.axeHitY = hy;

  // Wolves first: a swing that can reach one hurts it.
  for (const wolf of state.wolves) {
    if (dist(hx, hy, wolf.x, wolf.y) < wolf.radius + 26) {
      wolf.health -= PLAYER.axeDamage;
      wolf.hurtTimer = 0.25;
      // Knock the wolf back a little so the hit reads.
      wolf.x += player.faceX * 18;
      wolf.y += player.faceY * 18;
      if (wolf.health <= 0) {
        state.wolves.splice(state.wolves.indexOf(wolf), 1);
        player.wolvesBeaten += 1;
        const count = rangeInt(state.rng, WOLF.emberDropMin, WOLF.emberDropMax);
        for (let i = 0; i < count; i += 1) {
          state.shards.push(makeShard(wolf.x + rangeFloat(state.rng, -24, 24), wolf.y + rangeFloat(state.rng, -24, 24)));
        }
        state.floaters.push({ x: wolf.x, y: wolf.y - 20, text: `+${count} ember`, life: 1.2, color: '#ffb347' });
        return 'wolf-down';
      }
      return 'wolf-hit';
    }
  }
  // Then trees, then stones.
  const tree = nearestNode(state.world, 'tree', hx, hy, TREE.radius + 26);
  if (tree) {
    tree.hitsLeft -= 1;
    tree.shake = 0.25;
    player.wood += TREE.woodPerHit;
    player.gathered += 1;
    if (tree.hitsLeft <= 0) {
      tree.fallen = true;
      player.wood += TREE.woodOnFall;
      state.floaters.push({ x: tree.x, y: tree.y - 30, text: `+${TREE.woodPerHit + TREE.woodOnFall} wood`, life: 1.2, color: '#ffe9a8' });
      return 'tree-fell';
    }
    return 'chop';
  }
  const stone = nearestNode(state.world, 'stone', hx, hy, STONE.radius + 26);
  if (stone) {
    stone.hitsLeft -= 1;
    stone.shake = 0.25;
    player.stone += STONE.stonePerHit;
    player.gathered += 1;
    if (stone.hitsLeft <= 0) {
      stone.broken = true;
      player.stone += STONE.stoneOnBreak;
      state.floaters.push({ x: stone.x, y: stone.y - 30, text: `+${STONE.stonePerHit + STONE.stoneOnBreak} stone`, life: 1.2, color: '#d8d8e0' });
      return 'stone-broke';
    }
    return 'mine';
  }
  return 'swing';
}

/** Pick berries from the nearest bush in reach. Returns an event string. */
export function gatherBerries(state) {
  const player = state.player;
  const bush = nearestNode(state.world, 'bush', player.x, player.y, BUSH.radius + 46);
  if (!bush) return null;
  if (bush.berries <= 0) return 'bush-empty';
  const took = bush.berries;
  player.berry += took;
  player.gathered += took;
  bush.berries = 0;
  bush.regrowIn = BUSH.regrowSeconds;
  state.floaters.push({ x: bush.x, y: bush.y - 26, text: `+${took} berries`, life: 1.2, color: '#ff7d92' });
  return 'berries';
}

/** Eat one berry (X) or one cooked meal (C). Returns an event string. */
export function eat(state, kind) {
  const player = state.player;
  if (kind === 'berry') {
    if (player.berry <= 0) return null;
    player.berry -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.berryHunger);
    return 'eat-berry';
  }
  if (player.meal <= 0) return null;
  player.meal -= 1;
  player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.mealHunger);
  player.health = Math.min(PLAYER.maxHealth, player.health + FOOD.mealHealth);
  return 'eat-meal';
}

/** Walk-over pickup for ember shards. */
export function collectShards(state) {
  const player = state.player;
  for (let i = state.shards.length - 1; i >= 0; i -= 1) {
    const shard = state.shards[i];
    shard.bob += 0.08;
    if (dist(player.x, player.y, shard.x, shard.y) < PLAYER.pickupRadius) {
      state.shards.splice(i, 1);
      player.ember += 1;
      player.gathered += 1;
      state.floaters.push({ x: shard.x, y: shard.y - 14, text: '+1 ember', life: 0.9, color: '#ffb347' });
    }
  }
}

/** How dark it is, 0 (full day) to 1 (deep night), from the cycle clock. */
export function darknessAt(cycle) {
  if (cycle < DAY.daylightEnd) return 0;
  if (cycle < DAY.duskEnd) return (cycle - DAY.daylightEnd) / (DAY.duskEnd - DAY.daylightEnd) * 0.85;
  if (cycle < 0.94) return 0.85 + (cycle - DAY.duskEnd) / (0.94 - DAY.duskEnd) * 0.15;
  return 1 - (cycle - 0.94) / 0.06 * 0.85;
}

export function isNight(cycle) {
  return cycle >= DAY.duskEnd;
}

/** Daylight label for the HUD clock. */
export function timeLabel(cycle) {
  if (cycle < 0.06) return 'Dawn';
  if (cycle < DAY.daylightEnd) return 'Day';
  if (cycle < DAY.duskEnd) return 'Dusk';
  return 'Night';
}

/** Spawn the night's wolves at the world edges, away from campfires. */
export function spawnNightWolves(state) {
  const count = WOLF.baseSpawnsPerNight + Math.floor((state.player.daysSurvived - 1) / 1);
  for (let i = 0; i < count; i += 1) {
    const edge = rangeInt(state.rng, 0, 3);
    let x;
    let y;
    if (edge === 0) { x = rangeFloat(state.rng, 100, 2500); y = 90; }
    else if (edge === 1) { x = rangeFloat(state.rng, 100, 2500); y = 1810; }
    else if (edge === 2) { x = 90; y = rangeFloat(state.rng, 100, 1800); }
    else { x = 2510; y = rangeFloat(state.rng, 100, 1800); }
    state.wolves.push(makeWolf(x, y, state.rng));
  }
  state.floaters.push({ x: state.player.x, y: state.player.y - 44, text: 'Shade wolves approach…', life: 2.2, color: '#ff8a7a' });
  return count;
}

/** Step every wolf: stalk the player, avoid firelight, bite in range. */
export function updateWolves(state, dt) {
  const player = state.player;
  for (const wolf of state.wolves) {
    wolf.biteTimer = Math.max(0, wolf.biteTimer - dt);
    wolf.hurtTimer = Math.max(0, wolf.hurtTimer - dt);
    wolf.phase += dt * 6;
    const d = dist(wolf.x, wolf.y, player.x, player.y);
    const night = isNight(state.cycle);
    wolf.retreating = !night && d > 300;
    let speed = night ? WOLF.speedNight : WOLF.speedDay;
    if (wolf.retreating) speed = WOLF.speedDay * 0.8;
    // A lit campfire pushes wolves back.
    let fx = 0;
    let fy = 0;
    for (const fire of state.fires) {
      const fd = dist(wolf.x, wolf.y, fire.x, fire.y);
      if (fd < WOLF.fireAvoidRadius) {
        fx += (wolf.x - fire.x) / (fd || 1);
        fy += (wolf.y - fire.y) / (fd || 1);
      }
    }
    let mx;
    let my;
    if (wolf.retreating) {
      mx = (wolf.x - player.x) / (d || 1);
      my = (wolf.y - player.y) / (d || 1);
    } else if (fx !== 0 || fy !== 0) {
      const fl = Math.sqrt(fx * fx + fy * fy);
      mx = fx / fl;
      my = fy / fl;
    } else {
      // Stalk with a slight weave so wolves do not march in a straight line.
      const weave = Math.sin(wolf.phase) * 0.35;
      const tx = (player.x - wolf.x) / (d || 1);
      const ty = (player.y - wolf.y) / (d || 1);
      mx = tx - ty * weave;
      my = ty + tx * weave;
      const ml = Math.sqrt(mx * mx + my * my) || 1;
      mx /= ml;
      my /= ml;
    }
    const step = speed * dt;
    const nx = clampToWorld(wolf.x + mx * step, wolf.y, wolf.radius);
    wolf.x = nx.x;
    wolf.y = nx.y;
    const ny = clampToWorld(wolf.x, wolf.y + my * step, wolf.radius);
    wolf.x = ny.x;
    wolf.y = ny.y;
    // Bite when close.
    if (d < wolf.radius + player.radius + 6 && wolf.biteTimer <= 0 && !state.over) {
      wolf.biteTimer = WOLF.biteCooldownSeconds;
      player.health -= WOLF.biteDamage;
      player.hurtTimer = 0.4;
      state.floaters.push({ x: player.x, y: player.y - 30, text: `-${WOLF.biteDamage}`, life: 1, color: '#ff6b5e' });
      state.events.push('wolf-bite');
    }
    // Daylight far from the player sends a wolf home.
    if (!night && d > 900) wolf.health = 0;
  }
  state.wolves = state.wolves.filter((w) => w.health > 0);
}

/** Drain hunger, starve, and regrow berries. Returns 'starving' when health is being lost. */
export function updateNeeds(state, dt) {
  const player = state.player;
  const night = isNight(state.cycle);
  const drain = (PLAYER.maxHunger / PLAYER.hungerSeconds) * (night ? PLAYER.nightHungerMultiplier : 1);
  player.hunger = Math.max(0, player.hunger - drain * dt);
  let starving = false;
  if (player.hunger <= 0) {
    player.health -= PLAYER.starveDamagePerSecond * dt;
    starving = true;
  } else {
    let nearFire = false;
    for (const fire of state.fires) {
      if (dist(player.x, player.y, fire.x, fire.y) < FIRE.healRadius) nearFire = true;
    }
    if (nearFire) player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.regenNearFirePerSecond * dt);
    else if (player.hunger > 50) player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.regenFedPerSecond * dt);
  }
  for (const bush of state.world.nodes) {
    if (bush.kind !== 'bush') continue;
    if (bush.berries <= 0 && bush.regrowIn > 0) {
      bush.regrowIn -= dt;
      if (bush.regrowIn <= 0) bush.berries = BUSH.berries;
    }
  }
  return starving;
}

/** Walls take bites: a wolf blocked by a wall chews it instead of the player. */
export function updateWalls(state, dt) {
  for (const wall of state.walls) {
    for (const wolf of state.wolves) {
      if (dist(wall.x, wall.y, wolf.x, wolf.y) < wall.radius + wolf.radius + 4 && wolf.biteTimer <= 0) {
        wolf.biteTimer = WOLF.biteCooldownSeconds;
        wall.health -= 1;
        wall.shake = 0.2;
      }
    }
  }
  state.walls = state.walls.filter((w) => w.health > 0);
}
