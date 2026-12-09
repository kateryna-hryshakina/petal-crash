import { createBoneRig, loadDragonBones } from './dragonbones-rig.mjs?v=ink-slots';

const fps = 30;
const frames = 58;
const duration = frames / fps;
const impulseDuration = .22;
const spreadSpeed = .84;
const dissolveStart = 1.11;
const states = ['clean', 'stained', 'inked'];
const clamp = value => Math.max(0, Math.min(1, value));
const ramp = (time, start, end) => {
  const t = clamp((time - start) / (end - start));
  return t * t * (3 - 2 * t);
};

function spreadTiming(index) {
  if (index === 0) return [.07, .46];
  if (index === 8) return [.37, .70];
  const distance = Math.min(index, 8 - index);
  return [.52 + .036 * distance, .86 + .037 * distance];
}

export function createInkRig(db, names) {
  const timeline = sample => Array.from({ length: frames }, (_, frame) => ({
    duration: 1, tweenEasing: 0, ...sample(frame / fps),
  }));
  return createBoneRig(db, {
    name: 'Petal Crash ink', version: '5.6', compatibleVersion: '5.6', frameRate: fps,
    armature: [{
      name: 'InkBloom',
      bone: [{ name: 'root' }, ...names.map(name => ({ name, parent: 'root' }))],
      slot: names.map(name => ({ name, parent: name, displayIndex: 0 })),
      skin: [{ name: 'default', slot: names.map(name => ({
        name, display: states.map(state => ({ name: name + '-' + state, type: 'image' })),
      })) }],
      animation: [{
        name: 'Spread', duration: frames, playTimes: 1,
        bone: names.map((name, index) => ({ name, frame: timeline(time => {
          const melt = ramp(time, 1.16, 1.80);
          const pulse = index === 0 ? ramp(time, 0, .08) - ramp(time, .08, .22) : 0;
          return { transform: { y: 9 * melt, rotate: .8 * pulse - .8 * melt,
            scX: 1 - .08 * melt + .012 * pulse, scY: 1 - .10 * melt } };
        }) })),
        slot: names.map((name, index) => {
          const [start, end] = spreadTiming(index);
          return { name,
            displayFrame: timeline(time => ({ value: time < start ? 0 : time < end ? 1 : 2 })),
            colorFrame: timeline(time => {
              const dull = ramp(time, start, end);
              return { value: { aM: 100 * (1 - ramp(time, 1.16 + index % 3 * .017, 1.83)),
                rM: 100 - 25 * dull, gM: 100 - 34 * dull, bM: 100 - 13 * dull } };
            }),
          };
        }),
      }],
    }],
  }, 'InkBloom');
}

function cropRegion(outline, frame) {
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const x = Math.max(frame.left, Math.floor(Math.min(...xs)) - 30);
  const y = Math.max(frame.top, Math.floor(Math.min(...ys)) - 30);
  const width = Math.min(frame.left + frame.width, Math.ceil(Math.max(...xs)) + 30) - x;
  const height = Math.min(frame.top + frame.height, Math.ceil(Math.max(...ys)) + 30) - y;
  return { x, y, width, height };
}

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

async function rasterize(artwork, target) {
  const source = new XMLSerializer().serializeToString(artwork);
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    target.drawImage(image, 0, 0);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function makeTextures(svg, ids, crop) {
  const artwork = svg.cloneNode(true);
  for (const group of artwork.querySelectorAll('.bloom > .piece')) {
    if (!ids.includes(group.id)) group.remove();
  }
  artwork.setAttribute('viewBox', [crop.x, crop.y, crop.width, crop.height].join(' '));
  const width = Math.ceil(crop.width * .82);
  const height = Math.ceil(crop.height * .82);
  artwork.setAttribute('width', width);
  artwork.setAttribute('height', height);
  const clean = surface(width, height);
  await rasterize(artwork, clean);
  const pixels = clean.getImageData(0, 0, width, height);
  artwork.querySelector('style').textContent += `
    .bloom .piece > .win-rim {
      display: inline;
      stroke: #d9b2ff;
      filter: drop-shadow(0 0 3px #b46fff) drop-shadow(0 0 7px #8e42ed);
    }`;
  const lit = surface(width, height);
  await rasterize(artwork, lit);
  const rimPixels = lit.getImageData(0, 0, width, height);
  // Fade the faint SVG shadows where they meet the edges of a cropped texture.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = (y * width + x) * 4 + 3;
      const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
      const fade = ramp(edge, 3, 14);
      pixels.data[alpha] *= fade;
      rimPixels.data[alpha] *= fade;
    }
  }
  clean.putImageData(pixels, 0, 0);
  const shades = [.57, 1].map(amount => {
    const ctx = surface(width, height);
    return { ctx, amount, image: ctx.createImageData(width, height) };
  });
  const rimColor = [220, 178, 255];
  const toneBase = [32, 19, 52];
  const toneRange = [113, 77, 139];
  const original = pixels.data;
  const luminous = rimPixels.data;
  for (let i = 0; i < original.length; i += 4) {
    const alpha = original[i + 3];
    const litAlpha = luminous[i + 3];
    if (!alpha && !litAlpha) continue;
    const light = (.25 * original[i] + .60 * original[i + 1] + .15 * original[i + 2]) / 255;
    const rim = ramp(Math.max(
      Math.abs(luminous[i] - original[i]),
      Math.abs(luminous[i + 1] - original[i + 1]),
      Math.abs(luminous[i + 2] - original[i + 2]),
    ), 4, 81);
    for (const { amount, image } of shades) {
      const outlined = rim * amount;
      image.data[i + 3] = Math.max(alpha, litAlpha * outlined);
      for (let channel = 0; channel < 3; channel++) {
        const base = original[i + channel];
        const shaded = base + (toneBase[channel] + toneRange[channel] * light - base) * amount;
        image.data[i + channel] = shaded + (rimColor[channel] - shaded) * outlined;
      }
    }
  }
  for (const { ctx, image } of shades) ctx.putImageData(image, 0, 0);
  return [clean.canvas, ...shades.map(({ ctx }) => ctx.canvas)];
}

function drawFlowMask(ctx, origin, aim, coverage, selected, time, index, piece) {
  const [x, y] = origin;
  const dx = aim[0] - x;
  const dy = aim[1] - y;
  if (selected) {
    const front = Math.min(1.22, .025 + coverage * 1.32);
    ctx.strokeStyle = '#fff';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let branch = -1; branch <= 1; branch++) {
      const travel = Math.min(1.12, front * (branch ? 1.04 : 1));
      ctx.lineWidth = branch ? 3.5 + 49 * coverage ** 1.8 : 13 + 225 * coverage ** 1.35;
      ctx.globalAlpha = branch ? .74 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let i = 1; i <= 14; i++) {
        const u = travel * i / 14;
        const curl = Math.sin(Math.PI * u) * branch * (.17 + .19 * coverage);
        ctx.lineTo(x + dx * u - dy * curl, y + dy * u + dx * curl);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const pulse = ramp(time, 0, .061) * (1 - ramp(time, .065, .23));
    if (pulse > 0) {
      const halo = ctx.createRadialGradient(x, y, 0, x, y, 43 + 21 * pulse);
      halo.addColorStop(0, 'rgba(255,255,255,' + pulse + ')');
      halo.addColorStop(1, '#fff0');
      ctx.fillStyle = halo;
      ctx.fillRect(x - 65, y - 65, 130, 130);
    }
    return;
  }
  const magnitude = Math.hypot(dx, dy) || 1;
  const front = piece.length * coverage;
  const normalX = dx / magnitude;
  const normalY = dy / magnitude;
  const penumbra = 27 + (index % 3) * 8;
  const gradient = ctx.createLinearGradient(x + (front - penumbra) * normalX, y + (front - penumbra) * normalY,
    x + front * normalX, y + front * normalY);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(1, '#fff0');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, piece.crop.width, piece.crop.height);
  ctx.strokeStyle = '#ffffff9c';
  ctx.lineWidth = 2.3;
  for (let branch = -1; branch <= 1; branch++) {
    const reach = front + 16 + (branch + 1) * 5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + normalX * reach * .46 - normalY * branch * 13,
      y + normalY * reach * .46 + normalX * branch * 13,
      x + normalX * reach - normalY * branch * 18, y + normalY * reach + normalX * branch * 18);
    ctx.stroke();
  }
}

function createErosionBrush() {
  const brush = surface(64, 64);
  const gradient = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#000');
  gradient.addColorStop(.58, '#000c');
  gradient.addColorStop(1, '#0000');
  brush.fillStyle = gradient;
  brush.fillRect(0, 0, 64, 64);
  return brush.canvas;
}

function erode(layer, piece, brush, time) {
  const progress = ramp(time, dissolveStart, 1.82);
  if (!progress) return;
  layer.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < piece.outline.length; i++) {
    const [x, y] = piece.outline[i];
    const amount = clamp(progress * 1.45 - (i % 5) * .095);
    if (!amount) continue;
    const radius = (17 + (i * 5 % 16)) * amount;
    const localX = x - piece.crop.x;
    const localY = y - piece.crop.y;
    layer.drawImage(brush, localX - radius, localY - radius, radius * 2, radius * 2);
  }
  layer.globalCompositeOperation = 'source-over';
}

function composePiece(layer, ink, mask, piece, slot, index, input, center, time, start, end, brush) {
  const { x, y, width, height } = piece.crop;
  const { origin } = input;
  const coverage = ramp(time, start, end);
  const selected = index === input.index;
  const finishedTint = slot.displayIndex === 2 && time >= end + .16;
  if (time < dissolveStart) {
    if (slot.displayIndex === 0 && !selected) return piece.textures[0];
    if (finishedTint) return piece.textures[2];
  }
  // Leave transparent pixels around the source rectangle for texture sampling.
  layer.clearRect(0, 0, width + 2, height + 2);
  layer.drawImage(piece.textures[finishedTint ? 2 : 0], 0, 0, width, height);
  if (!finishedTint && (slot.displayIndex > 0 || selected)) {
    ink.clearRect(0, 0, width + 2, height + 2);
    ink.drawImage(piece.textures[slot.displayIndex === 2 ? 1 : 0], 0, 0, width, height);
    const tint = clamp((1 - slot.redMultiplier) * 4);
    const transition = slot.displayIndex === 2 ? ramp(time, end, end + .16) : Math.max(tint, selected ? .21 * ramp(time, 0, .18) : 0);
    ink.globalAlpha = transition;
    ink.drawImage(piece.textures[slot.displayIndex === 2 ? 2 : 1], 0, 0, width, height);
    ink.globalAlpha = 1;
    if (coverage < 1) {
      mask.clearRect(0, 0, width + 2, height + 2);
      const local = (point) => [point[0] - x, point[1] - y];
      const source = selected ? origin : index === 8
        ? center.map((coordinate, axis) => coordinate + .39 * (origin[axis] - coordinate)) : center;
      const aim = selected ? center : index === 8
        ? center.map((coordinate, axis) => 2 * coordinate - origin[axis]) : piece.tip;
      drawFlowMask(mask, local(source), local(aim), coverage, selected, time, index, piece);
      if (coverage > .72) {
        mask.globalAlpha = ramp(coverage, .72, 1);
        mask.fillStyle = '#fff';
        mask.fillRect(0, 0, width, height);
        mask.globalAlpha = 1;
      }
      ink.globalCompositeOperation = 'destination-in';
      ink.drawImage(mask.canvas, 0, 0, width, height, 0, 0, width, height);
      ink.globalCompositeOperation = 'source-over';
    }
    layer.drawImage(ink.canvas, 0, 0, width, height, 0, 0, width, height);
  }
  if (selected && time < .23) {
    const pulse = (1 - ramp(time, .065, .23)) * .48 * ramp(time, 0, .085);
    const hitX = origin[0] - x;
    const hitY = origin[1] - y;
    const stain = layer.createRadialGradient(hitX, hitY, 0, hitX, hitY, 38 + 22 * pulse);
    stain.addColorStop(0, `rgba(26, 8, 47, ${pulse})`);
    stain.addColorStop(1, '#200b3100');
    layer.globalCompositeOperation = 'source-atop';
    layer.fillStyle = stain;
    layer.fillRect(0, 0, width, height);
    layer.globalCompositeOperation = 'source-over';
  }
  erode(layer, piece, brush, time);
  return layer.canvas;
}

function drawPiece(ctx, buffers, piece, slot, index, track, input, center, time, compact) {
  if (slot.opacity <= .006) return;
  const { x, y, width, height } = piece.crop;
  const { a, b, c, d, tx, ty } = slot.globalTransformMatrix;
  ctx.save();
  ctx.globalAlpha = slot.opacity;
  ctx.translate(center[0], center[1]);
  ctx.transform(a, b, c, d, tx, ty);
  const shear = compact ? 0 : .009 * ramp(time, 1.18, 1.68) * Math.sin(time * 6 + index);
  ctx.transform(1, 0, shear, 1, -center[0] - shear * center[1], -center[1]);
  if (compact) {
    const pulse = index === input.index ? .33 * ramp(time, 0, .10) * (1 - ramp(time, .10, .22)) : 0;
    const tint = Math.max(pulse, clamp((1 - slot.redMultiplier) * 4));
    if (tint < .995) ctx.drawImage(piece.textures[0], x, y, width, height);
    if (tint > .005) {
      ctx.globalAlpha = tint * slot.opacity;
      ctx.drawImage(piece.textures[2], x, y, width, height);
    }
  } else {
    const [start, end] = spreadTiming(track);
    const { layer, ink, mask, brush } = buffers;
    const source = composePiece(layer, ink, mask, piece, slot, index, input, center, time, start, end, brush);
    const composited = source === layer.canvas;
    ctx.drawImage(source, 0, 0, composited ? width : source.width, composited ? height : source.height, x, y, width, height);
  }
  ctx.restore();
}

export async function mountInkLoss({
  game, petals, directions, petalGeometry, flowerFrame, flowerCenter, flowerArtwork, heartScale, reducedMotion, compactDevice,
}) {
  const [db, response] = await Promise.all([loadDragonBones(), fetch(flowerArtwork)]);
  if (!response.ok) throw new Error('Ink flower art could not load.');
  const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
  const names = directions.map((_, i) => 'petal-' + (i + 1)).concat('heart');
  const [cx, cy] = flowerCenter;
  const heartRadius = 207 * heartScale;
  const heartOutline = Array.from({ length: 24 }, (_, i) => {
    const a = i * Math.PI / 12;
    return [cx + heartRadius * Math.cos(a), cy + heartRadius * Math.sin(a)];
  });
  const heartIds = ['corolla', 'stamens', ...Array.from({ length: 10 }, (_, i) => 'inner-' + (i + 1))];
  const structures = [...petalGeometry, { tip: [cx, cy + heartRadius], outline: heartOutline }];
  const pieces = await Promise.all(structures.map(async ({ tip, outline }, i) => {
    const crop = cropRegion(outline, flowerFrame);
    const textures = await makeTextures(svg, i === 8 ? heartIds : [names[i]], crop);
    return { crop, tip, outline, textures, length: Math.hypot(tip[0] - cx, tip[1] - cy) + 65 };
  }));

  const rig = createInkRig(db, names);
  const slots = names.map(name => rig.armature.getSlot(name));
  const flower = game.querySelector('.flower');
  const canvas = document.createElement('canvas');
  canvas.className = 'ink-scene';
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  flower.append(canvas);
  const ctx = canvas.getContext('2d');
  const scratchWidth = Math.ceil(Math.max(...pieces.map(({ crop }) => crop.width))) + 2;
  const scratchHeight = Math.ceil(Math.max(...pieces.map(({ crop }) => crop.height))) + 2;
  let buffers;
  const lifecycle = new AbortController();
  const options = { signal: lifecycle.signal };
  let input;
  let frame = 0;
  let elapsed = 0;
  let last = 0;
  let nextPaint = 0;
  let scale = 1;
  let seen = false;

  function draw() {
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, (canvas.width - flowerFrame.width * scale) / 2 - flowerFrame.left * scale,
      (canvas.height - flowerFrame.height * scale) / 2 - flowerFrame.top * scale);
    const compact = compactDevice.matches;
    if (!compact) buffers ??= {
      layer: surface(scratchWidth, scratchHeight),
      ink: surface(scratchWidth, scratchHeight),
      mask: surface(scratchWidth, scratchHeight),
      brush: createErosionBrush(),
    };
    pieces.forEach((piece, i) => {
      if (i === 8 || !petals[i].classList.contains('torn')) {
        // Track zero always starts the spread. Rotate the tracks to the clicked petal.
        const track = i === 8 ? 8 : (i - input.index + 8) % 8;
        drawPiece(ctx, buffers, piece, slots[track], i, track, input, flowerCenter, elapsed, compact);
      }
    });
  }

  function resize() {
    scale = Math.min(1.12, flower.clientWidth / flowerFrame.width *
      Math.min(devicePixelRatio, compactDevice.matches ? 1.15 : 1.35));
    const width = Math.max(1, Math.ceil(flowerFrame.width * 1.48 * scale));
    const height = Math.max(1, Math.ceil(flowerFrame.height * 1.48 * scale));
    if (width === canvas.width && height === canvas.height) return;
    canvas.width = width;
    canvas.height = height;
    if (seen && !canvas.hidden) draw();
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = last = nextPaint = 0;
  }

  function paint(now) {
    frame = requestAnimationFrame(paint);
    if (now + .5 < nextPaint) return;
    const interval = 1000 / (compactDevice.matches ? 24 : 30);
    const delta = last ? Math.min(.12, (now - last) / 1000) : 0;
    nextPaint = Math.max(now, nextPaint ? nextPaint + interval : now + interval);
    last = now;
    const impulseTime = Math.min(delta, Math.max(0, impulseDuration - elapsed));
    const sceneDelta = impulseTime + (delta - impulseTime) * spreadSpeed;
    elapsed += sceneDelta;
    rig.advance(sceneDelta);
    draw();
    if (elapsed >= duration) {
      stop();
      canvas.hidden = true;
      game.dataset.inkStage = 'clear';
    }
  }

  function sync() {
    if (game.dataset.phase !== 'lost' || reducedMotion.matches) {
      stop();
      canvas.hidden = true;
      input = undefined;
      seen = false;
      delete game.dataset.inkRig;
      delete game.dataset.inkStage;
      return;
    }
    if (document.hidden) {
      stop();
      return;
    }
    if (!input) return;
    if (!seen) {
      seen = true;
      elapsed = 0;
      rig.armature.animation.reset();
      rig.armature.animation.play('Spread', 1);
      rig.advance(.001);
      resize();
      draw();
      canvas.hidden = false;
      game.dataset.inkRig = 'dragonbones';
      game.dataset.inkStage = 'spreading';
    }
    if (!frame && elapsed < duration) frame = requestAnimationFrame(paint);
  }

  const phase = new MutationObserver(sync);
  const sizing = new ResizeObserver(resize);
  phase.observe(game, { attributeFilter: ['data-phase'] });
  sizing.observe(flower);
  compactDevice.addEventListener('change', resize, options);
  game.addEventListener('before-ink-loss', ({ detail: { index, point } }) => {
    const bounds = flower.getBoundingClientRect();
    const [x, y] = directions[index];
    const origin = point ? [
      flowerFrame.left + (point[0] - bounds.left) * flowerFrame.width / bounds.width,
      flowerFrame.top + (point[1] - bounds.top) * flowerFrame.height / bounds.height,
    ] : [cx + x * 280, cy + y * 280];
    input = { index, origin };
  }, options);
  reducedMotion.addEventListener('change', sync, options);
  document.addEventListener('visibilitychange', sync, options);
  window.addEventListener('pageshow', sync, options);
  window.addEventListener('pagehide', event => {
    stop();
    if (event.persisted) return;
    phase.disconnect();
    sizing.disconnect();
    lifecycle.abort();
    rig.dispose();
    canvas.remove();
  }, options);
  resize();
}
