// Every pixel of Embervale: the vale, its pines and ponds, Wren, the shade
// wolves, campfire light, rain, and the HUD that keeps health, hunger, the
// day clock, inventory and crafting on screen. No images anywhere — every
// shape is drawn from code, so the game ships as plain files.
import { COLORS, DAY, FIRE, PLAYER, WORLD } from './config.js';
import { darknessAt, isNight, timeLabel } from './entities.js';

let lightCanvas = null;
let lightCtx = null;

function ensureLightCanvas(w, h) {
  if (!lightCanvas || lightCanvas.width !== w || lightCanvas.height !== h) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = w;
    lightCanvas.height = h;
    lightCtx = lightCanvas.getContext('2d');
  }
  return lightCtx;
}

/** Camera: top-left world point so the player stays centred, clamped to the vale. */
export function cameraFor(player, viewW, viewH) {
  const x = Math.max(0, Math.min(WORLD.width - viewW, player.x - viewW / 2));
  const y = Math.max(0, Math.min(WORLD.height - viewH, player.y - viewH / 2));
  return { x, y, w: viewW, h: viewH };
}

function inView(camera, x, y, margin) {
  return x > camera.x - margin && x < camera.x + camera.w + margin
    && y > camera.y - margin && y < camera.y + camera.h + margin;
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGround(ctx, state, camera) {
  const { x: cx, y: cy, w, h } = camera;
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(cx, cy, w, h);
  // Mown patches of lighter and darker grass, fixed by a hash of tile position.
  const tile = 130;
  const x0 = Math.floor(cx / tile) * tile;
  const y0 = Math.floor(cy / tile) * tile;
  for (let tx = x0; tx < cx + w + tile; tx += tile) {
    for (let ty = y0; ty < cy + h + tile; ty += tile) {
      const hash = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
      if (hash % 5 === 0) {
        ctx.fillStyle = hash % 10 === 0 ? COLORS.grassLight : COLORS.grassDark;
        ctx.fillRect(tx, ty, tile, tile);
      }
      // A few grass blades per tile.
      ctx.strokeStyle = 'rgba(30, 70, 25, 0.5)';
      ctx.lineWidth = 1.5;
      for (let b = 0; b < 4; b += 1) {
        const bx = tx + ((hash + b * 37) % 120) + 5;
        const by = ty + ((hash + b * 61) % 120) + 5;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + 3, by - 7);
        ctx.stroke();
      }
    }
  }
}

function drawPond(ctx, pond, time) {
  ctx.fillStyle = COLORS.pondDeep;
  ellipse(ctx, pond.x, pond.y, pond.radius, pond.radius * 0.62);
  ctx.fillStyle = COLORS.pond;
  ellipse(ctx, pond.x, pond.y, pond.radius * 0.88, pond.radius * 0.52);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  const wob = Math.sin(time * 1.3 + pond.wobble) * 6;
  ctx.beginPath();
  ctx.ellipse(pond.x - 18 + wob, pond.y - 6, 34, 10, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(pond.x + 26 - wob, pond.y + 12, 24, 7, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawTree(ctx, tree, time) {
  if (tree.fallen) {
    ctx.fillStyle = COLORS.trunk;
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, 6, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const sway = Math.sin(time * 0.9 + tree.sway) * 2;
  const shakeX = tree.shake > 0 ? Math.sin(time * 40) * tree.shake * 14 : 0;
  const x = tree.x + shakeX;
  const y = tree.y;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ellipse(ctx, x, y + 14, 20, 7);
  ctx.fillStyle = COLORS.trunk;
  ctx.fillRect(x - 4, y - 6, 8, 22);
  ctx.fillStyle = COLORS.pineDark;
  ctx.beginPath();
  ctx.moveTo(x - 26 + sway, y - 2);
  ctx.lineTo(x + sway * 1.4, y - 52);
  ctx.lineTo(x + 26 + sway, y - 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.pine;
  ctx.beginPath();
  ctx.moveTo(x - 21 + sway, y - 22);
  ctx.lineTo(x + sway * 1.4, y - 68);
  ctx.lineTo(x + 21 + sway, y - 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#35763a';
  ctx.beginPath();
  ctx.moveTo(x - 15 + sway, y - 42);
  ctx.lineTo(x + sway * 1.4, y - 82);
  ctx.lineTo(x + 15 + sway, y - 42);
  ctx.closePath();
  ctx.fill();
  // Hit points read as pale nicks on the trunk.
  if (tree.hitsLeft < tree.maxHits) {
    ctx.fillStyle = '#e8d8b0';
    for (let i = 0; i < tree.maxHits - tree.hitsLeft; i += 1) {
      ctx.fillRect(x - 8 + i * 6, y + 2, 4, 7);
    }
  }
}

function drawStone(ctx, stone, time) {
  const shakeX = stone.shake > 0 ? Math.sin(time * 40) * stone.shake * 10 : 0;
  const x = stone.x + shakeX;
  const y = stone.y;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ellipse(ctx, x, y + 12, 18, 6);
  ctx.fillStyle = COLORS.stoneDark;
  ctx.beginPath();
  ctx.moveTo(x - 20, y + 12);
  ctx.lineTo(x - 14, y - 14);
  ctx.lineTo(x + 6, y - 20);
  ctx.lineTo(x + 20, y + 4);
  ctx.lineTo(x + 10, y + 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.stone;
  ctx.beginPath();
  ctx.moveTo(x - 14, y - 12);
  ctx.lineTo(x + 4, y - 17);
  ctx.lineTo(x + 15, y + 2);
  ctx.lineTo(x - 6, y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 10);
  ctx.lineTo(x + 2, y - 14);
  ctx.lineTo(x + 6, y - 6);
  ctx.lineTo(x - 6, y - 2);
  ctx.closePath();
  ctx.fill();
  if (stone.hitsLeft < stone.maxHits) {
    ctx.strokeStyle = '#4a4a52';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 12);
    ctx.lineTo(x + 2, y - 2);
    ctx.lineTo(x - 2, y + 8);
    ctx.stroke();
  }
}

function drawBush(ctx, bush, time) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ellipse(ctx, bush.x, bush.y + 10, 20, 6);
  ctx.fillStyle = COLORS.berryBush;
  ellipse(ctx, bush.x, bush.y, 22, 15);
  ellipse(ctx, bush.x - 12, bush.y + 4, 14, 10);
  ellipse(ctx, bush.x + 12, bush.y + 4, 14, 10);
  if (bush.berries > 0) {
    ctx.fillStyle = COLORS.berry;
    for (let i = 0; i < bush.berries; i += 1) {
      const ang = (i / 3) * Math.PI * 2 + 0.5;
      ellipse(ctx, bush.x + Math.cos(ang) * 12, bush.y + Math.sin(ang) * 7 - 2, 4, 4);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ellipse(ctx, bush.x - 4, bush.y - 6, 2, 2);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('regrowing…', bush.x, bush.y - 20);
  }
}

function drawFlower(ctx, flower) {
  const cols = ['#e8e86a', '#e89ac0', '#ffffff', '#c9a2ff'];
  ctx.fillStyle = cols[flower.petal % cols.length];
  for (let p = 0; p < 5; p += 1) {
    const ang = (p / 5) * Math.PI * 2;
    ellipse(ctx, flower.x + Math.cos(ang) * 4, flower.y + Math.sin(ang) * 4, 2.5, 2.5);
  }
  ctx.fillStyle = '#ff9a2e';
  ellipse(ctx, flower.x, flower.y, 2, 2);
}

function drawFire(ctx, fire, time, rain) {
  const flick = Math.sin(time * 9 + fire.x) * 0.5 + Math.sin(time * 23 + fire.y) * 0.3;
  const damp = rain > 0 ? 0.75 : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ellipse(ctx, fire.x, fire.y + 12, 30, 9);
  // Stone ring.
  ctx.fillStyle = COLORS.stone;
  for (let i = 0; i < 7; i += 1) {
    const ang = (i / 7) * Math.PI * 2;
    ellipse(ctx, fire.x + Math.cos(ang) * 24, fire.y + Math.sin(ang) * 13, 6, 5);
  }
  // Logs.
  ctx.strokeStyle = '#5a3d22';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(fire.x - 14, fire.y + 6);
  ctx.lineTo(fire.x + 14, fire.y - 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(fire.x + 14, fire.y + 6);
  ctx.lineTo(fire.x - 14, fire.y - 4);
  ctx.stroke();
  // Flame: three layered teardrops.
  const h = (34 + flick * 5) * damp;
  ctx.fillStyle = '#e83c1e';
  ctx.beginPath();
  ctx.moveTo(fire.x - 12, fire.y + 4);
  ctx.quadraticCurveTo(fire.x - 6, fire.y - h * 0.7, fire.x, fire.y - h);
  ctx.quadraticCurveTo(fire.x + 6, fire.y - h * 0.7, fire.x + 12, fire.y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.fire;
  ctx.beginPath();
  ctx.moveTo(fire.x - 8, fire.y + 4);
  ctx.quadraticCurveTo(fire.x - 4, fire.y - h * 0.55, fire.x, fire.y - h * 0.7);
  ctx.quadraticCurveTo(fire.x + 4, fire.y - h * 0.55, fire.x + 8, fire.y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath();
  ctx.moveTo(fire.x - 4, fire.y + 4);
  ctx.quadraticCurveTo(fire.x, fire.y - h * 0.35, fire.x + 4, fire.y + 4);
  ctx.closePath();
  ctx.fill();
  // Rising embers.
  ctx.fillStyle = 'rgba(255, 170, 60, 0.8)';
  for (let i = 0; i < 3; i += 1) {
    const t = ((time * 0.7 + i * 0.33 + fire.x * 0.01) % 1);
    ellipse(ctx, fire.x + Math.sin(time * 3 + i * 2) * 6, fire.y - 10 - t * 42, 1.8, 1.8);
  }
}

function drawWall(ctx, wall, time) {
  const shakeX = wall.shake > 0 ? Math.sin(time * 40) * wall.shake * 8 : 0;
  const x = wall.x + shakeX;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ellipse(ctx, x, wall.y + 14, 22, 6);
  for (let i = -1; i <= 1; i += 1) {
    ctx.fillStyle = i === 0 ? '#8a6a3e' : COLORS.wall;
    ctx.beginPath();
    ctx.moveTo(x + i * 13 - 6, wall.y + 16);
    ctx.lineTo(x + i * 13 - 6, wall.y - 12);
    ctx.lineTo(x + i * 13, wall.y - 22);
    ctx.lineTo(x + i * 13 + 6, wall.y - 12);
    ctx.lineTo(x + i * 13 + 6, wall.y + 16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#5a4023';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 20, wall.y + 4);
  ctx.lineTo(x + 20, wall.y + 4);
  ctx.stroke();
  if (wall.health < wall.maxHealth) {
    ctx.fillStyle = '#3a2c1a';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${wall.health}/${wall.maxHealth}`, x, wall.y - 28);
  }
}

function drawShard(ctx, shard, time) {
  const bob = Math.sin(time * 3 + shard.bob) * 3;
  ctx.save();
  ctx.shadowColor = COLORS.ember;
  ctx.shadowBlur = 10;
  ctx.fillStyle = COLORS.ember;
  ctx.beginPath();
  ctx.moveTo(shard.x, shard.y - 9 + bob);
  ctx.lineTo(shard.x + 6, shard.y + bob);
  ctx.lineTo(shard.x, shard.y + 9 + bob);
  ctx.lineTo(shard.x - 6, shard.y + bob);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffe27a';
  ellipse(ctx, shard.x, shard.y + bob, 2, 2);
}

function drawWolf(ctx, wolf, time) {
  const hurt = wolf.hurtTimer > 0;
  const bob = Math.sin(wolf.phase * 2) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ellipse(ctx, wolf.x, wolf.y + 12, 18, 6);
  ctx.save();
  if (hurt) ctx.globalAlpha = 0.75;
  // Tail.
  ctx.strokeStyle = hurt ? '#ff8a7a' : COLORS.wolf;
  ctx.lineWidth = 6;
  ctx.beginPath();
  const tailWag = Math.sin(time * 6 + wolf.phase) * 6;
  ctx.moveTo(wolf.x - 16, wolf.y - 2);
  ctx.quadraticCurveTo(wolf.x - 28, wolf.y - 6 + tailWag, wolf.x - 30, wolf.y - 12 + tailWag);
  ctx.stroke();
  // Body.
  ctx.fillStyle = hurt ? '#ff8a7a' : COLORS.wolf;
  ellipse(ctx, wolf.x, wolf.y + bob * 0.3, 20, 11);
  // Head, facing the player (drawn to the right; flip by facing is skipped — the
  // glowing eyes read at any angle).
  ctx.beginPath();
  ctx.arc(wolf.x + 16, wolf.y - 6 + bob * 0.3, 10, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.beginPath();
  ctx.moveTo(wolf.x + 10, wolf.y - 13);
  ctx.lineTo(wolf.x + 12, wolf.y - 22);
  ctx.lineTo(wolf.x + 17, wolf.y - 14);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(wolf.x + 18, wolf.y - 14);
  ctx.lineTo(wolf.x + 21, wolf.y - 22);
  ctx.lineTo(wolf.x + 24, wolf.y - 13);
  ctx.closePath();
  ctx.fill();
  // Snout.
  ctx.fillStyle = '#2a2a32';
  ellipse(ctx, wolf.x + 25, wolf.y - 4 + bob * 0.3, 5, 3.5);
  // Glowing eyes — the threat you spot first in the dark.
  ctx.fillStyle = COLORS.wolfEye;
  ellipse(ctx, wolf.x + 18, wolf.y - 8 + bob * 0.3, 2.2, 2.2);
  ellipse(ctx, wolf.x + 13, wolf.y - 8 + bob * 0.3, 2.2, 2.2);
  ctx.restore();
  // Health pips when hurt.
  if (wolf.health < 3) {
    ctx.fillStyle = '#ff5a3c';
    for (let i = 0; i < wolf.health; i += 1) {
      ellipse(ctx, wolf.x - 8 + i * 9, wolf.y - 26, 3, 3);
    }
  }
}

function drawPlayer(ctx, player, time) {
  const hurt = player.hurtTimer > 0;
  const bob = player.moving ? Math.sin(player.walkPhase) * 2.5 : Math.sin(time * 2) * 1;
  const x = player.x;
  const y = player.y + bob * 0.4;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ellipse(ctx, x, player.y + 14, 16, 5);
  // Axe swing arc.
  if (player.axeSwing > 0) {
    const t = 1 - player.axeSwing / 0.22;
    const ang = Math.atan2(player.faceY, player.faceX) + (t - 0.5) * 2.4;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 34, ang - 0.7, ang + 0.7);
    ctx.stroke();
    const hx = x + Math.cos(ang) * 34;
    const hy = y + Math.sin(ang) * 34;
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.arc(hx, hy, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cloak body.
  ctx.fillStyle = hurt ? '#e86a5a' : COLORS.playerCloak;
  ctx.beginPath();
  ctx.moveTo(x - 13, y + 14);
  ctx.quadraticCurveTo(x - 15, y - 6, x - 6, y - 12);
  ctx.lineTo(x + 6, y - 12);
  ctx.quadraticCurveTo(x + 15, y - 6, x + 13, y + 14);
  ctx.quadraticCurveTo(x, y + 18, x - 13, y + 14);
  ctx.closePath();
  ctx.fill();
  // Belt.
  ctx.fillStyle = '#5a3d22';
  ctx.fillRect(x - 12, y + 4, 24, 4);
  // Hooded head.
  ctx.fillStyle = hurt ? '#e86a5a' : '#a86f1e';
  ctx.beginPath();
  ctx.arc(x, y - 16, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.playerSkin;
  ctx.beginPath();
  ctx.arc(x + player.faceX * 2, y - 15, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Eyes.
  ctx.fillStyle = '#222';
  ellipse(ctx, x - 2.5 + player.faceX * 1.5, y - 16, 1.4, 1.8);
  ellipse(ctx, x + 2.5 + player.faceX * 1.5, y - 16, 1.4, 1.8);
  // Torch glow in hand when carrying one.
  if (player.torch > 0) {
    ctx.save();
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ff9a2e';
    ellipse(ctx, x + 14, y + 2, 3.5, 3.5);
    ctx.restore();
  }
}

function drawFloaters(ctx, floaters) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px sans-serif';
  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - (1.2 - f.life) * 30);
  }
  ctx.globalAlpha = 1;
}

/** Draw the world, entities, light and weather into the canvas. */
export function drawWorld(ctx, state, camera, viewW, viewH) {
  const time = state.time;
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  drawGround(ctx, state, camera);
  for (const node of state.world.nodes) {
    if (!inView(camera, node.x, node.y, 160)) continue;
    if (node.kind === 'pond') drawPond(ctx, node, time);
    else if (node.kind === 'flower') drawFlower(ctx, node);
  }
  for (const node of state.world.nodes) {
    if (!inView(camera, node.x, node.y, 160)) continue;
    if (node.kind === 'tree') drawTree(ctx, node, time);
    else if (node.kind === 'stone') drawStone(ctx, node, time);
    else if (node.kind === 'bush') drawBush(ctx, node, time);
  }
  for (const wall of state.walls) {
    if (inView(camera, wall.x, wall.y, 80)) drawWall(ctx, wall, time);
  }
  for (const fire of state.fires) {
    if (inView(camera, fire.x, fire.y, 260)) drawFire(ctx, fire, time, state.rain);
  }
  for (const shard of state.shards) {
    if (inView(camera, shard.x, shard.y, 60)) drawShard(ctx, shard, time);
  }
  for (const wolf of state.wolves) {
    if (inView(camera, wolf.x, wolf.y, 80)) drawWolf(ctx, wolf, time);
  }
  drawPlayer(ctx, state.player, time);
  drawFloaters(ctx, state.floaters);
  ctx.restore();

  // Night darkness with holes of light around fires, the player and torches.
  const dark = darknessAt(state.cycle);
  if (dark > 0.02) {
    const lctx = ensureLightCanvas(viewW, viewH);
    lctx.clearRect(0, 0, viewW, viewH);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = `rgba(6, 9, 28, ${dark * 0.8})`;
    lctx.fillRect(0, 0, viewW, viewH);
    lctx.globalCompositeOperation = 'destination-out';
    const punch = (sx, sy, radius, strength) => {
      const g = lctx.createRadialGradient(sx, sy, 8, sx, sy, radius);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(sx, sy, radius, 0, Math.PI * 2);
      lctx.fill();
    };
    for (const fire of state.fires) {
      punch(fire.x - camera.x, fire.y - camera.y, 240, 0.96);
    }
    punch(state.player.x - camera.x, state.player.y - camera.y, state.player.torch > 0 ? 150 : 90, 0.7);
    for (const wolf of state.wolves) {
      punch(wolf.x - camera.x, wolf.y - camera.y, 46, 0.35);
    }
    ctx.drawImage(lightCanvas, 0, 0);
  }

  // Rain streaks, drawn over everything so the weather reads in any light.
  if (state.rain > 0) {
    ctx.strokeStyle = 'rgba(180, 200, 235, 0.5)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 90; i += 1) {
      const rx = ((i * 173 + time * 620) % (viewW + 60)) - 30;
      const ry = ((i * 97 + time * 900) % (viewH + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 16);
      ctx.stroke();
    }
  }

  // Red vignette when a wolf is close — danger you can feel before you see it.
  let nearestWolf = Infinity;
  for (const wolf of state.wolves) {
    const dx = wolf.x - state.player.x;
    const dy = wolf.y - state.player.y;
    nearestWolf = Math.min(nearestWolf, Math.sqrt(dx * dx + dy * dy));
  }
  if (nearestWolf < 280 && !state.over) {
    const pulse = 0.16 + Math.sin(time * 5) * 0.06;
    const g = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.32, viewW / 2, viewH / 2, viewH * 0.72);
    g.addColorStop(0, 'rgba(255,40,20,0)');
    g.addColorStop(1, `rgba(255,40,20,${pulse})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);
  }
}

/* ------------------------------------------------------------------ */
/* HUD and screens                                                     */
/* ------------------------------------------------------------------ */

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label, valueText) {
  ctx.fillStyle = 'rgba(10, 14, 10, 0.72)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = fill;
  const fw = Math.max(0, Math.min(1, frac)) * (w - 4);
  if (fw > 0) {
    roundRect(ctx, x + 2, y + 2, fw, h - 4, 4);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 6);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 8, y + h / 2 + 4);
  if (valueText) {
    ctx.textAlign = 'right';
    ctx.fillText(valueText, x + w - 8, y + h / 2 + 4);
  }
}

const ITEM_ICONS = {
  wood: (ctx, x, y) => {
    ctx.fillStyle = '#8a5a2e';
    ctx.fillRect(x - 8, y - 3, 16, 6);
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath();
    ctx.arc(x + 8, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  },
  stone: (ctx, x, y) => {
    ctx.fillStyle = '#9a9aa2';
    ctx.beginPath();
    ctx.moveTo(x - 8, y + 6);
    ctx.lineTo(x - 5, y - 7);
    ctx.lineTo(x + 6, y - 6);
    ctx.lineTo(x + 9, y + 5);
    ctx.closePath();
    ctx.fill();
  },
  berry: (ctx, x, y) => {
    ctx.fillStyle = '#d43d4f';
    ellipse(ctx, x - 4, y + 2, 4.5, 4.5);
    ellipse(ctx, x + 4, y + 2, 4.5, 4.5);
    ellipse(ctx, x, y - 4, 4.5, 4.5);
  },
  ember: (ctx, x, y) => {
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x + 6, y);
    ctx.lineTo(x, y + 8);
    ctx.lineTo(x - 6, y);
    ctx.closePath();
    ctx.fill();
  },
  meal: (ctx, x, y) => {
    ctx.fillStyle = '#e8d8b0';
    ellipse(ctx, x, y + 3, 9, 4);
    ctx.fillStyle = '#b06a2e';
    ellipse(ctx, x - 3, y - 1, 3, 3);
    ellipse(ctx, x + 3, y - 1, 3, 3);
  },
  torch: (ctx, x, y) => {
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(x - 2, y - 2, 4, 10);
    ctx.fillStyle = '#ff9a2e';
    ctx.beginPath();
    ctx.arc(x, y - 5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.arc(x, y - 5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  },
};

function drawMinimap(ctx, state, viewW) {
  const mw = 150;
  const mh = 110;
  const x = viewW - mw - 14;
  const y = 14;
  const sx = mw / WORLD.width;
  const sy = mh / WORLD.height;
  ctx.fillStyle = 'rgba(10, 16, 10, 0.72)';
  roundRect(ctx, x, y, mw, mh, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, mw, mh, 8);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, x, y, mw, mh, 8);
  ctx.clip();
  ctx.fillStyle = 'rgba(77, 122, 58, 0.9)';
  ctx.fillRect(x, y, mw, mh);
  for (const node of state.world.nodes) {
    if (node.kind !== 'pond') continue;
    ctx.fillStyle = '#3f7fa8';
    ellipse(ctx, x + node.x * sx, y + node.y * sy, node.radius * sx, node.radius * 0.62 * sy);
  }
  for (const fire of state.fires) {
    ctx.fillStyle = '#ff9a2e';
    ellipse(ctx, x + fire.x * sx, y + fire.y * sy, 4, 4);
  }
  for (const wall of state.walls) {
    ctx.fillStyle = '#c9a06a';
    ctx.fillRect(x + wall.x * sx - 2, y + wall.y * sy - 2, 4, 4);
  }
  for (const wolf of state.wolves) {
    ctx.fillStyle = '#ff5a3c';
    ellipse(ctx, x + wolf.x * sx, y + wolf.y * sy, 3.5, 3.5);
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x + state.player.x * sx, y + state.player.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x + state.player.x * sx, y + state.player.y * sy, 6.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VALE MAP', x + mw / 2, y + mh + 13);
}

/** The day clock: a sun/moon dial with the day number and the time of day. */
function drawClock(ctx, state, x, y) {
  const cycle = state.cycle;
  ctx.fillStyle = 'rgba(10, 14, 10, 0.72)';
  roundRect(ctx, x, y, 150, 52, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, 150, 52, 8);
  ctx.stroke();
  // Dial: an arc the sun/moon travels along.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.arc(x + 28, y + 34, 15, Math.PI, 0);
  ctx.stroke();
  const ang = Math.PI - cycle * Math.PI;
  const dotX = x + 28 + Math.cos(ang) * 15;
  const dotY = y + 34 - Math.sin(ang) * 15;
  const night = isNight(cycle);
  ctx.fillStyle = night ? '#d8dcff' : '#ffd94d';
  ctx.beginPath();
  ctx.arc(dotX, dotY, 6, 0, Math.PI * 2);
  ctx.fill();
  if (night) {
    ctx.fillStyle = '#0b1026';
    ctx.beginPath();
    ctx.arc(dotX + 2.5, dotY - 1.5, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Day ${state.player.daysSurvived}`, x + 52, y + 21);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = night ? '#c9ccff' : '#ffe9a8';
  ctx.fillText(timeLabel(cycle), x + 52, y + 40);
  if (state.rain > 0) {
    ctx.fillStyle = '#b8c8eb';
    ctx.fillText('· Rain', x + 96, y + 40);
  }
}

export function drawHUD(ctx, state, viewW, viewH) {
  const player = state.player;
  // Top-left vitals.
  bar(ctx, 14, 14, 230, 22, player.health / PLAYER.maxHealth, player.health > 30 ? '#e84a3c' : '#ff2e1e', 'HEALTH', `${Math.ceil(player.health)}`);
  bar(ctx, 14, 42, 230, 22, player.hunger / PLAYER.maxHunger, '#e8912e', 'HUNGER', `${Math.ceil(player.hunger)}`);
  drawClock(ctx, state, 14, 74);
  drawMinimap(ctx, state, viewW);

  // Objective line, top centre.
  const objective = state.over
    ? ''
    : isNight(state.cycle)
      ? 'Night: stay by the fire — wolves hunt in the dark'
      : state.fires.length === 0
        ? (player.wood < 3 || player.stone < 2
          ? 'Gather wood and stone — chop pines, mine boulders'
          : 'Build a campfire (1) before nightfall')
        : 'Campfire lit — gather, craft and cook before dark';
  if (objective) {
    ctx.font = 'bold 15px sans-serif';
    const w = ctx.measureText(objective).width + 28;
    ctx.fillStyle = 'rgba(10, 14, 10, 0.72)';
    roundRect(ctx, (viewW - w) / 2, 14, w, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.textAlign = 'center';
    ctx.fillText(objective, viewW / 2, 34);
  }

  // Toast message.
  if (state.message) {
    ctx.font = 'bold 15px sans-serif';
    const w = ctx.measureText(state.message).width + 28;
    ctx.fillStyle = 'rgba(10, 14, 10, 0.78)';
    roundRect(ctx, (viewW - w) / 2, 52, w, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, viewW / 2, 72);
  }

  // Inventory slots, bottom centre.
  const items = [
    { id: 'wood', label: 'Wood', n: player.wood },
    { id: 'stone', label: 'Stone', n: player.stone },
    { id: 'berry', label: 'Berry', n: player.berry },
    { id: 'ember', label: 'Ember', n: player.ember },
    { id: 'meal', label: 'Meal', n: player.meal },
    { id: 'torch', label: 'Torch', n: player.torch },
  ];
  const slot = 62;
  const gap = 8;
  const totalW = items.length * slot + (items.length - 1) * gap;
  const startX = (viewW - totalW) / 2;
  const invY = viewH - slot - 14;
  items.forEach((item, i) => {
    const x = startX + i * (slot + gap);
    ctx.fillStyle = 'rgba(10, 14, 10, 0.78)';
    roundRect(ctx, x, invY, slot, slot, 8);
    ctx.fill();
    ctx.strokeStyle = item.n > 0 ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, invY, slot, slot, 8);
    ctx.stroke();
    ctx.save();
    ctx.translate(x + slot / 2, invY + 24);
    ITEM_ICONS[item.id](ctx, 0, 0);
    ctx.restore();
    ctx.fillStyle = item.n > 0 ? '#fff' : 'rgba(255,255,255,0.45)';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(item.n), x + slot / 2, invY + 50);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '10px sans-serif';
    ctx.fillText(item.label, x + slot / 2, invY + 60 - 4);
  });

  // Crafting bar, above the inventory.
  const recipes = state.recipes;
  const craftY = invY - 46;
  const cw = 210;
  const cGap = 8;
  const cTotal = recipes.length * cw + (recipes.length - 1) * cGap;
  const cStart = (viewW - cTotal) / 2;
  recipes.forEach((recipe, i) => {
    const x = cStart + i * (cw + cGap);
    const can = recipe.can && !(recipe.id === 'meal' && !state.nearFire);
    ctx.fillStyle = can ? 'rgba(30, 60, 24, 0.85)' : 'rgba(10, 14, 10, 0.72)';
    roundRect(ctx, x, craftY, cw, 38, 8);
    ctx.fill();
    ctx.strokeStyle = can ? '#7fc95a' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, craftY, cw, 38, 8);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`[${recipe.key}] ${recipe.label}`, x + 10, craftY + 16);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = can ? '#c9f0b0' : 'rgba(255,255,255,0.6)';
    const costText = recipe.cost.map((c) => `${c.n} ${c.item}`).join(' + ')
      + (recipe.id === 'meal' ? (state.nearFire ? '' : ' · needs fire') : '');
    ctx.fillText(costText, x + 10, craftY + 31);
  });

  // Expanded crafting help when Q is held open (the craft screenshot).
  if (state.craftOpen) {
    const lines = [
      'CRAFTING — spend one resource to save another',
      ...recipes.map((r) => `[${r.key}] ${r.label} — ${r.cost.map((c) => `${c.n} ${c.item}`).join(' + ')} — ${r.hint}`),
      'X eat a berry · C eat a meal · E gather berries · Click chop / mine / fight',
    ];
    const pw = 640;
    const ph = lines.length * 24 + 24;
    const px = (viewW - pw) / 2;
    const py = (viewH - ph) / 2 - 150;
    ctx.fillStyle = 'rgba(8, 12, 8, 0.92)';
    roundRect(ctx, px, py, pw, ph, 10);
    ctx.fill();
    ctx.strokeStyle = '#7fc95a';
    ctx.lineWidth = 2;
    roundRect(ctx, px, py, pw, ph, 10);
    ctx.stroke();
    ctx.textAlign = 'left';
    lines.forEach((line, i) => {
      ctx.fillStyle = i === 0 ? '#ffe9a8' : '#fff';
      ctx.font = i === 0 ? 'bold 16px sans-serif' : '14px sans-serif';
      ctx.fillText(line, px + 20, py + 30 + i * 24);
    });
  }

  // Controls hint, bottom-right, above the crafting bar.
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD move · Click chop/fight · E gather · 1-4 craft · X/C eat · H help · P pause', viewW - 14, viewH - 132);

  // Score, bottom-left, above the crafting bar.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`Score ${state.score}   ·   Wolves beaten ${player.wolvesBeaten}   ·   Gathered ${player.gathered}`, 14, viewH - 132);
}

function dimScreen(ctx, viewW, viewH) {
  ctx.fillStyle = 'rgba(6, 10, 6, 0.62)';
  ctx.fillRect(0, 0, viewW, viewH);
}

export function drawTitle(ctx, state, viewW, viewH) {
  dimScreen(ctx, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERVALE', viewW / 2, viewH / 2 - 110);
  ctx.fillStyle = '#fff';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText('Survive the Long Night', viewW / 2, viewH / 2 - 70);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const lines = [
    'Gather wood, stone and berries by day. Build a campfire before dark.',
    'Shade wolves hunt at night — firelight holds them back, your axe ends them.',
    'Eat to stay alive. Cook meals by the fire. Survive as many days as you can.',
    '',
    'WASD / arrows — move      Click — chop, mine, fight      E — gather berries',
    '1 campfire · 2 torch · 3 wall · 4 cook meal      X eat berry · C eat meal',
    '',
    'Click or press Enter to begin',
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, viewW / 2, viewH / 2 - 24 + i * 26);
  });
}

export function drawGameOver(ctx, state, viewW, viewH) {
  dimScreen(ctx, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a7a';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('The vale claims another wanderer', viewW / 2, viewH / 2 - 80);
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  const p = state.player;
  const lines = [
    `You survived ${p.daysSurvived} day${p.daysSurvived === 1 ? '' : 's'}  ·  Score ${state.score}`,
    `Wolves beaten ${p.wolvesBeaten}  ·  Resources gathered ${p.gathered}  ·  Things built ${p.built}`,
    '',
    'Press R to wander the vale again',
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, viewW / 2, viewH / 2 - 30 + i * 32);
  });
}

export function drawPaused(ctx, viewW, viewH) {
  dimScreen(ctx, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('Paused', viewW / 2, viewH / 2 - 10);
  ctx.font = '16px sans-serif';
  ctx.fillText('Press P to keep surviving', viewW / 2, viewH / 2 + 30);
}

export function drawHelp(ctx, viewW, viewH) {
  dimScreen(ctx, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('How to survive', viewW / 2, viewH / 2 - 130);
  ctx.fillStyle = '#fff';
  ctx.font = '16px sans-serif';
  const lines = [
    'Move — WASD or arrow keys. Aim with the mouse, click to swing your axe.',
    'Chop pines for wood, mine boulders for stone, press E at a bush for berries.',
    'Craft with 1-4: campfire (3 wood + 2 stone), torch (1 wood + 1 ember),',
    'palisade wall (2 wood), cooked meal (2 berries, by a campfire).',
    'Wolves come at night. Firelight keeps them back; your axe drops ember shards.',
    'Hunger falls all day and faster at night. Eat berries (X) or a meal (C).',
    'Rest by a campfire to heal. Rain comes and goes. Survive the long night.',
    '',
    'Press H to close this help',
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, viewW / 2, viewH / 2 - 90 + i * 28);
  });
}
