// Embervale — the game loop. Owns the state, advances the day-night cycle,
// routes input to the axe, the gather key and the crafting keys, and hands
// each frame to render.js. Screenshots stage through shots.js; a headless
// self-test (?selftest=1) plays the loop's own functions and reports.
import { DAY, KEYS, PLAYER, WEATHER } from './config.js';
import { craft, recipeList } from './crafting.js';
import { collectShards, darknessAt, eat, gatherBerries, isNight, movePlayer, spawnNightWolves, swingAxe, timeLabel, updateNeeds, updateWalls, updateWolves } from './entities.js';
import { makeInput } from './input.js';
import { cameraFor, drawGameOver, drawHUD, drawHelp, drawPaused, drawTitle, drawWorld } from './render.js';
import { stageShot } from './shots.js';
import { generateWorld } from './world.js';
import { makePlayer } from './entities.js';
import { makeRng, rangeFloat } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const input = makeInput(canvas);

export const state = {
  world: null,
  player: null,
  wolves: [],
  shards: [],
  fires: [],
  walls: [],
  floaters: [],
  events: [],
  rng: makeRng(1),
  cycle: 0.2,
  time: 0,
  rain: 0,
  rainTimer: 0,
  nextRainDay: -1,
  score: 0,
  started: false,
  over: false,
  paused: false,
  helpOpen: false,
  craftOpen: false,
  message: '',
  messageTimer: 0,
  shotMode: false,
  recipes: [],
  nearFire: false,
};

function toast(text, seconds) {
  state.message = text;
  state.messageTimer = seconds || 3;
}

function newRun(seed) {
  state.world = generateWorld(seed);
  state.player = makePlayer(state.world.spawn.x, state.world.spawn.y);
  state.wolves = [];
  state.shards = [];
  state.fires = [];
  state.walls = [];
  state.floaters = [];
  state.events = [];
  state.rng = makeRng(seed * 7919 + 13);
  state.cycle = 0.12;
  state.time = 0;
  state.rain = 0;
  state.rainTimer = 0;
  state.nextRainDay = -1;
  state.score = 0;
  state.started = false;
  state.over = false;
  state.paused = false;
  state.helpOpen = false;
  state.craftOpen = false;
  state.message = '';
  state.messageTimer = 0;
  state.recipes = recipeList(state.player);
}

/* ------------------------------------------------------------------ */
/* Sound: tiny synthesised blips, no audio files.                      */
/* ------------------------------------------------------------------ */

let audioCtx = null;
function beep(freq, seconds, type, gain) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const amp = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain || 0.08, audioCtx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + seconds);
    osc.connect(amp);
    amp.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + seconds);
  } catch {
    // Sound is garnish; a browser without audio still plays.
  }
}

function playEvent(event) {
  if (!event) return;
  switch (event) {
    case 'chop': beep(140, 0.08, 'triangle', 0.12); break;
    case 'mine': beep(220, 0.07, 'square', 0.07); break;
    case 'tree-fell': beep(90, 0.25, 'triangle', 0.14); beep(60, 0.3, 'sine', 0.1); break;
    case 'stone-broke': beep(180, 0.2, 'square', 0.08); break;
    case 'berries': beep(660, 0.09, 'sine', 0.09); break;
    case 'wolf-hit': beep(110, 0.12, 'sawtooth', 0.1); break;
    case 'wolf-down': beep(70, 0.3, 'sawtooth', 0.12); beep(520, 0.12, 'sine', 0.08); break;
    case 'wolf-bite': beep(90, 0.25, 'sawtooth', 0.14); break;
    case 'craft-fire': beep(330, 0.15, 'sine', 0.1); beep(440, 0.2, 'sine', 0.09); break;
    case 'craft-torch': beep(520, 0.12, 'sine', 0.09); break;
    case 'craft-wall': beep(200, 0.1, 'triangle', 0.1); break;
    case 'craft-meal': beep(440, 0.1, 'sine', 0.09); beep(660, 0.15, 'sine', 0.09); break;
    case 'eat-berry': beep(500, 0.08, 'sine', 0.08); break;
    case 'eat-meal': beep(440, 0.1, 'sine', 0.09); beep(580, 0.14, 'sine', 0.09); break;
    case 'too-poor': beep(160, 0.15, 'square', 0.06); break;
    case 'need-fire': beep(200, 0.15, 'square', 0.06); break;
    default: break;
  }
}

/* ------------------------------------------------------------------ */
/* Update                                                                */
/* ------------------------------------------------------------------ */

function update(dt) {
  const player = state.player;
  if (!state.started || state.over || state.paused || state.helpOpen) return;
  state.time += dt;

  // The day-night cycle.
  const before = state.cycle;
  state.cycle += dt / DAY.cycleSeconds;
  if (state.cycle >= 1) {
    state.cycle -= 1;
    player.daysSurvived += 1;
    state.score += 100;
    toast(`Day ${player.daysSurvived} — you survived the night!`, 4);
    beep(523, 0.2, 'sine', 0.09);
    beep(659, 0.25, 'sine', 0.09);
  }
  // Nightfall: the pack arrives once per cycle.
  if (before < DAY.duskEnd && state.cycle >= DAY.duskEnd) {
    const n = spawnNightWolves(state);
    toast(`Night falls — ${n} shade wolves approach!`, 4);
    beep(98, 0.5, 'sawtooth', 0.1);
  }
  // Rain rolls once a day.
  if (state.nextRainDay !== player.daysSurvived) {
    state.nextRainDay = player.daysSurvived;
    if (state.rng() < WEATHER.rainChancePerDay) {
      state.rain = 1;
      state.rainTimer = rangeFloat(state.rng, WEATHER.rainMinSeconds, WEATHER.rainMaxSeconds);
      toast('Rain rolls in over the vale', 3);
    }
  }
  if (state.rain > 0) {
    state.rainTimer -= dt;
    if (state.rainTimer <= 0) state.rain = 0;
  }

  // Timers.
  player.axeTimer = Math.max(0, player.axeTimer - dt);
  player.axeSwing = Math.max(0, player.axeSwing - dt);
  player.hurtTimer = Math.max(0, player.hurtTimer - dt);
  for (const node of state.world.nodes) {
    if (node.shake > 0) node.shake = Math.max(0, node.shake - dt);
  }
  for (const wall of state.walls) {
    if (wall.shake > 0) wall.shake = Math.max(0, wall.shake - dt);
  }
  if (state.messageTimer > 0) {
    state.messageTimer -= dt;
    if (state.messageTimer <= 0) state.message = '';
  }
  for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
    state.floaters[i].life -= dt;
    if (state.floaters[i].life <= 0) state.floaters.splice(i, 1);
  }

  // Movement.
  const move = input.moveVector();
  movePlayer(player, state.world, state.walls, move.x, move.y, dt);

  // Aim follows the mouse in world space.
  const camera = cameraFor(player, canvas.clientWidth, canvas.clientHeight);
  input.aimX = camera.x + input.mouseX;
  input.aimY = camera.y + input.mouseY;

  // Axe.
  if (input.mouseClicked) playEvent(swingAxe(state, input.aimX, input.aimY));

  // Gather, eat, craft.
  if (input.wasPressed(KEYS.interact)) playEvent(gatherBerries(state));
  if (input.wasPressed(KEYS.eatBerry)) playEvent(eat(state, 'berry'));
  if (input.wasPressed(KEYS.eatMeal)) playEvent(eat(state, 'meal'));
  if (input.wasPressed('Digit1')) playEvent(craft(state, 'campfire', input.aimX, input.aimY));
  if (input.wasPressed('Digit2')) playEvent(craft(state, 'torch', input.aimX, input.aimY));
  if (input.wasPressed('Digit3')) playEvent(craft(state, 'wall', input.aimX, input.aimY));
  if (input.wasPressed('Digit4')) playEvent(craft(state, 'meal', input.aimX, input.aimY));

  // The living world.
  updateWolves(state, dt);
  updateWalls(state, dt);
  collectShards(state);
  const starving = updateNeeds(state, dt);
  if (starving && !state.warnedStarving) {
    state.warnedStarving = true;
    toast('You are starving — eat something!', 3);
  } else if (!starving) {
    state.warnedStarving = false;
  }
  for (const event of state.events) playEvent(event);
  state.events = [];

  // Live HUD facts.
  state.recipes = recipeList(player);
  state.nearFire = state.fires.some((f) => Math.hypot(player.x - f.x, player.y - f.y) < 260);
  state.score = (player.daysSurvived - 1) * 100 + player.wolvesBeaten * 15
    + player.gathered * 2 + player.built * 10;

  if (player.health <= 0) {
    player.health = 0;
    state.over = true;
    toast('', 0);
  }
}

function handleMetaKeys() {
  if (input.wasPressed('Enter')) {
    if (!state.started) {
      state.started = true;
      toast('Gather wood and stone before nightfall', 4);
    }
  }
  if (input.wasPressed(KEYS.pause) && state.started && !state.over) {
    state.paused = !state.paused;
  }
  if (input.wasPressed(KEYS.help)) {
    state.helpOpen = !state.helpOpen;
  }
  if (input.wasPressed('KeyQ')) {
    state.craftOpen = !state.craftOpen;
  }
  if (input.wasPressed(KEYS.restart) && (state.over || state.started)) {
    const seed = Number(params.get('seed') || 1);
    newRun(seed);
    state.started = true;
    toast('A new dawn in the vale', 3);
  }
}

/* ------------------------------------------------------------------ */
/* Frame                                                                 */
/* ------------------------------------------------------------------ */

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  resize();
  const viewW = canvas.clientWidth;
  const viewH = canvas.clientHeight;

  handleMetaKeys();
  if (!state.shotMode) update(dt);
  if (input.mouseClicked && !state.started && !state.shotMode) {
    state.started = true;
    toast('Gather wood and stone before nightfall', 4);
  }

  const camera = cameraFor(state.player, viewW, viewH);
  drawWorld(ctx, state, camera, viewW, viewH);
  if (state.started) drawHUD(ctx, state, viewW, viewH);
  if (!state.started && !state.shotMode) drawTitle(ctx, state, viewW, viewH);
  if (state.over) drawGameOver(ctx, state, viewW, viewH);
  else if (state.paused) drawPaused(ctx, viewW, viewH);
  else if (state.helpOpen) drawHelp(ctx, viewW, viewH);

  // Keep the status line honest for screen readers.
  const status = document.getElementById('status');
  if (status) {
    status.textContent = state.over
      ? `Game over. Survived ${state.player.daysSurvived} days, score ${state.score}.`
      : `Day ${state.player.daysSurvived}, ${timeLabel(state.cycle)}. Health ${Math.ceil(state.player.health)}, hunger ${Math.ceil(state.player.hunger)}.`;
  }

  input.endFrame();
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------ */
/* Headless self-test: ?selftest=1 plays the loop's own functions.      */
/* ------------------------------------------------------------------ */

function selfTest() {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail: detail || '' });
  try {
    newRun(42);
    state.started = true;
    const p = state.player;
    check('world generated', state.world.nodes.length > 60, `${state.world.nodes.length} nodes`);
    check('player spawns centred', Math.abs(p.x - 1300) < 5 && Math.abs(p.y - 950) < 5, `${p.x},${p.y}`);

    // Walk toward a tree and chop it.
    const tree = state.world.nodes.find((n) => n.kind === 'tree');
    p.x = tree.x - 40;
    p.y = tree.y;
    const woodBefore = p.wood;
    swingAxe(state, tree.x, tree.y);
    p.axeTimer = 0;
    swingAxe(state, tree.x, tree.y);
    p.axeTimer = 0;
    swingAxe(state, tree.x, tree.y);
    check('chopping yields wood', p.wood > woodBefore, `wood ${woodBefore} -> ${p.wood}`);
    check('tree falls after 3 hits', tree.fallen === true, `hitsLeft ${tree.hitsLeft}`);

    // Mine a stone.
    const stone = state.world.nodes.find((n) => n.kind === 'stone');
    p.x = stone.x - 40;
    p.y = stone.y;
    const stoneBefore = p.stone;
    for (let i = 0; i < 4; i += 1) {
      p.axeTimer = 0;
      swingAxe(state, stone.x, stone.y);
    }
    check('mining yields stone', p.stone > stoneBefore, `stone ${stoneBefore} -> ${p.stone}`);

    // Gather berries.
    const bush = state.world.nodes.find((n) => n.kind === 'bush');
    p.x = bush.x - 20;
    p.y = bush.y;
    const berryBefore = p.berry;
    gatherBerries(state);
    check('gathering yields berries', p.berry > berryBefore, `berry ${berryBefore} -> ${p.berry}`);

    // Craft a campfire, a torch, a wall and a meal.
    const fireEvent = craft(state, 'campfire', p.x + 120, p.y);
    check('campfire crafts', fireEvent === 'craft-fire' && state.fires.length === 1, fireEvent);
    p.ember = 2;
    p.wood += 2;
    const torchEvent = craft(state, 'torch', p.x, p.y);
    check('torch crafts', torchEvent === 'craft-torch' && p.torch === 1, torchEvent);
    const wallEvent = craft(state, 'wall', p.x + 120, p.y + 120);
    check('wall crafts', wallEvent === 'craft-wall' && state.walls.length === 1, wallEvent);
    p.berry = 2;
    const mealEvent = craft(state, 'meal', p.x, p.y);
    check('meal cooks by the fire', mealEvent === 'craft-meal' && p.meal === 1, mealEvent);

    // Eat, hunger, starvation.
    p.berry = 2;
    p.hunger = 40;
    eat(state, 'berry');
    check('eating a berry restores hunger', p.hunger > 40, `hunger ${p.hunger}`);
    p.hunger = 0;
    const hpBefore = p.health;
    updateNeeds(state, 1);
    check('starving drains health', p.health < hpBefore, `${hpBefore} -> ${p.health}`);

    // Night wolves hunt and can be beaten.
    state.cycle = 0.75;
    const spawned = spawnNightWolves(state);
    check('wolves spawn at night', spawned >= 3 && state.wolves.length >= 3, `${spawned} wolves`);
    const wolf = state.wolves[0];
    wolf.x = p.x + 30;
    wolf.y = p.y;
    updateWolves(state, 1.2);
    check('wolf bites the player', p.health < 100 - 2.5, `health ${p.health}`);
    // The 1.2 s step lets the wolf overshoot past the player; put it back in
    // axe range before swinging, as a player would face it.
    wolf.x = p.x + 30;
    wolf.y = p.y;
    p.axeTimer = 0;
    swingAxe(state, wolf.x, wolf.y);
    p.axeTimer = 0;
    swingAxe(state, wolf.x, wolf.y);
    p.axeTimer = 0;
    swingAxe(state, wolf.x, wolf.y);
    check('axe kills a wolf', !state.wolves.includes(wolf) && p.wolvesBeaten === 1, `beaten ${p.wolvesBeaten}`);
    check('wolf drops ember shards', state.shards.length > 0, `${state.shards.length} shards`);

    // Day rolls over.
    const dayBefore = p.daysSurvived;
    state.cycle = 0.99;
    update(2);
    check('day rolls over', p.daysSurvived === dayBefore + 1, `day ${dayBefore} -> ${p.daysSurvived}`);

    // Darkness and labels.
    check('darkness is 0 by day', darknessAt(0.3) === 0, `${darknessAt(0.3)}`);
    check('darkness is high at night', darknessAt(0.85) > 0.8, `${darknessAt(0.85)}`);
    check('time label', timeLabel(0.85) === 'Night', timeLabel(0.85));

    // Render one frame without throwing.
    const camera = cameraFor(p, 1280, 800);
    drawWorld(ctx, state, camera, 1280, 800);
    drawHUD(ctx, state, 1280, 800);
    check('render frame completes', true, 'drawWorld + drawHUD ok');
  } catch (err) {
    results.push({ name: 'exception', ok: false, detail: String(err && err.stack || err) });
  }
  const failed = results.filter((r) => !r.ok);
  for (const r of results) console.log(`[selftest] ${r.ok ? 'PASS' : 'FAIL'} ${r.name} ${r.detail}`);
  console.log(`[selftest] ${failed.length === 0 ? 'ALL PASS' : `${failed.length} FAILURES`} (${results.length} checks)`);
  document.title = failed.length === 0 ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  window.__selftest = { passed: failed.length === 0, results };
}

/* ------------------------------------------------------------------ */
/* Boot                                                                  */
/* ------------------------------------------------------------------ */

const seedParam = Number(params.get('seed') || 1);
newRun(Number.isFinite(seedParam) ? seedParam : 1);
window.__game = state;

const shot = params.get('shot');
if (shot) {
  state.shotMode = true;
  stageShot(shot, state);
  state.recipes = recipeList(state.player);
  state.nearFire = state.fires.length > 0;
} else if (params.get('selftest') === '1') {
  selfTest();
}

requestAnimationFrame(frame);
