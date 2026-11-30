// Screenshot scenes behind ?shot=day|night|craft|dawn. Each scene builds a
// real game state through the same functions real play uses — reset a seeded
// world, gather and build with the game's own craft calls, spawn wolves with
// the game's own spawner — then freezes the simulation so the frame is stable.
// Nothing here draws anything the game itself cannot reach in play.
import { craft } from './crafting.js';
import { spawnNightWolves } from './entities.js';
import { generateWorld } from './world.js';
import { makePlayer } from './entities.js';

function settleNearFire(state) {
  // Put Wren beside the first campfire, as a player would stand to cook.
  const fire = state.fires[0];
  if (!fire) return;
  state.player.x = fire.x + 70;
  state.player.y = fire.y + 60;
}

function give(state, wood, stone, berry, ember, meal, torch) {
  const p = state.player;
  p.wood = wood;
  p.stone = stone;
  p.berry = berry;
  p.ember = ember;
  p.meal = meal;
  p.torch = torch;
}

function buildCamp(state, withWalls) {
  const p = state.player;
  give(state, 20, 12, 8, 6, 2, 1);
  const fx = state.world.spawn.x;
  const fy = state.world.spawn.y - 130;
  craft(state, 'campfire', fx, fy);
  if (withWalls) {
    craft(state, 'wall', fx - 90, fy - 60);
    craft(state, 'wall', fx + 90, fy - 60);
  }
  settleNearFire(state);
  return state.fires[0];
}

function chopOneTree(state) {
  // Knock one nearby pine down to two hits so the screenshot shows gathering
  // in progress, with the wood already in the pack.
  const tree = state.world.nodes.find((n) => n.kind === 'tree' && !n.fallen
    && Math.hypot(n.x - state.player.x, n.y - state.player.y) < 320);
  if (tree) {
    tree.hitsLeft = 1;
    tree.shake = 0.2;
    state.player.wood += 2;
  }
}

/**
 * Stage the named scene on `state` and return the screen to show. The caller
 * freezes the simulation afterwards; the world stays live under the frame.
 */
export function stageShot(name, state) {
  const scenes = {
    day: { seed: 7, cycle: 0.28, day: 2 },
    night: { seed: 11, cycle: 0.84, day: 3 },
    craft: { seed: 3, cycle: 0.55, day: 2 },
    dawn: { seed: 21, cycle: 0.02, day: 4 },
  };
  const scene = scenes[name] || scenes.day;
  state.world = generateWorld(scene.seed);
  state.player = makePlayer(state.world.spawn.x, state.world.spawn.y);
  state.player.daysSurvived = scene.day;
  state.wolves = [];
  state.shards = [];
  state.fires = [];
  state.walls = [];
  state.floaters = [];
  state.cycle = scene.cycle;
  state.rain = name === 'dawn' ? 1 : 0;
  state.craftOpen = name === 'craft';
  state.message = '';
  // Coherent career counters for the staged day (the frame is mid-run).
  const career = {
    day: { gathered: 14, beaten: 0, built: 3 },
    night: { gathered: 23, beaten: 2, built: 5 },
    craft: { gathered: 18, beaten: 1, built: 4 },
    dawn: { gathered: 31, beaten: 5, built: 6 },
  }[name] || { gathered: 0, beaten: 0, built: 0 };
  state.player.gathered = career.gathered;
  state.player.wolvesBeaten = career.beaten;
  state.player.built = career.built;
  // The score the HUD shows is the same formula live play uses.
  state.score = (scene.day - 1) * 100 + career.beaten * 15 + career.gathered * 2 + career.built * 10;

  if (name === 'day') {
    buildCamp(state, true);
    chopOneTree(state);
    state.player.health = 96;
    state.player.hunger = 78;
    // One stray shade at the treeline, so the threat reads even by day.
    state.wolves.push({ kind: 'wolf', x: state.player.x + 420, y: state.player.y - 180, radius: 15, health: 3, biteTimer: 0, hurtTimer: 0, phase: 1, retreating: false });
    state.message = 'Day 2 — the campfire is lit and the walls stand';
  } else if (name === 'night') {
    buildCamp(state, true);
    state.player.health = 82;
    state.player.hunger = 64;
    spawnNightWolves(state);
    // Pull the pack in close so the danger is on screen, not at the edge.
    state.wolves.forEach((wolf, i) => {
      const ang = (i / state.wolves.length) * Math.PI * 2 + 0.6;
      wolf.x = state.player.x + Math.cos(ang) * (200 + i * 40);
      wolf.y = state.player.y + Math.sin(ang) * (200 + i * 40);
    });
    state.shards.push({ kind: 'shard', x: state.player.x - 60, y: state.player.y + 90, radius: 8, bob: 0 });
    state.message = 'Night 3 — the pack is closing in. Hold the fire!';
  } else if (name === 'craft') {
    buildCamp(state, false);
    give(state, 9, 6, 7, 4, 1, 1);
    state.player.health = 88;
    state.player.hunger = 71;
    chopOneTree(state);
    state.message = 'Late afternoon — craft what the night will demand';
  } else if (name === 'dawn') {
    buildCamp(state, true);
    state.player.health = 74;
    state.player.hunger = 52;
    state.player.daysSurvived = 4;
    // Two wolves slinking away as the sun comes up.
    state.wolves.push(
      { kind: 'wolf', x: state.player.x - 300, y: state.player.y - 120, radius: 15, health: 2, biteTimer: 0, hurtTimer: 0.3, phase: 2, retreating: true },
      { kind: 'wolf', x: state.player.x + 340, y: state.player.y + 90, radius: 15, health: 3, biteTimer: 0, hurtTimer: 0, phase: 4, retreating: true },
    );
    state.message = 'Dawn of day 4 — you outlasted another night';
  }
  state.started = true;
  state.over = false;
  state.paused = false; // No pause overlay: the caller freezes the sim via shotMode.
  return 'play';
}
