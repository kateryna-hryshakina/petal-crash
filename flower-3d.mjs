import { Application, Texture } from 'pixi.js';
import { FlatMaterial, Geometry3D, Mesh3D, View3D } from '@pixi/3d';
import './vendor/pixi/pixijs-3d-webgl.min.mjs';
import { readTransform } from './flower-transform.mjs';

const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

async function loadTexture(svg, ids, crop, goldRims = false) {
  const piece = svg.cloneNode(true);
  for (const group of piece.querySelectorAll('.bloom > .piece')) {
    if (!ids.includes(group.id)) group.remove();
  }
  if (goldRims) piece.querySelector('style').textContent += '\n.piece > .win-rim { display: inline; }';
  piece.setAttribute('viewBox', [crop.x, crop.y, crop.width, crop.height].join(' '));
  piece.setAttribute('width', Math.ceil(crop.width * .92));
  piece.setAttribute('height', Math.ceil(crop.height * .92));
  const source = new Blob([new XMLSerializer().serializeToString(piece)], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(source);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return Texture.from(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function region(outline, frame, pad) {
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const x = Math.max(frame.left, Math.floor(Math.min(...xs)) - pad);
  const y = Math.max(frame.top, Math.floor(Math.min(...ys)) - pad);
  const right = Math.min(frame.left + frame.width, Math.ceil(Math.max(...xs)) + pad);
  const bottom = Math.min(frame.top + frame.height, Math.ceil(Math.max(...ys)) + pad);
  return { x, y, width: right - x, height: bottom - y };
}

function surface(crop, frame, texture, center, tip, winningTexture = texture) {
  const vertices = [];
  const uvs = [];
  const indices = [];
  const petal = !!tip;
  const divisions = petal ? 12 : 2;
  const [cx, cy] = center;
  const direction = tip ? Math.atan2(tip[1] - cy, tip[0] - cx) : 0;
  const rx = Math.cos(direction);
  const ry = Math.sin(direction);
  const root = 110 / frame.width;
  const length = tip ? Math.hypot(tip[0] - cx, tip[1] - cy) / frame.width - root : 1;
  const stride = divisions + 1;
  for (let row = 0; row <= divisions; row++) {
    for (let col = 0; col <= divisions; col++) {
      const u = col / divisions;
      const v = row / divisions;
      const x = (crop.x + crop.width * u - cx) / frame.width;
      const y = (crop.y + crop.height * v - cy) / frame.width;
      const spine = x * rx + y * ry;
      const across = y * rx - x * ry;
      const along = clamp((spine - root) / length);
      vertices.push({
        x, y, along, across,
        hinge: Math.sin(along * Math.PI * .5),
        lift: .087 * ease(along),
        foldScale: -.008 * along ** 3,
        sinkFold: .028 * along ** 2,
        baseDepth: petal ? .023 * Math.sin(Math.PI * along) - .24 * across ** 2
          : .044 * Math.max(0, 1 - 18 * (x * x + y * y)),
        glintWidth: Math.exp(-42 * across ** 2),
      });
      uvs.push(u, v);
      if (row === divisions || col === divisions) continue;
      const i = row * stride + col;
      indices.push(i, i + stride, i + 1, i + 1, i + stride, i + stride + 1);
    }
  }
  const positions = new Float32Array(vertices.length * 3);
  const colors = new Float32Array(vertices.length * 4).fill(1);
  const geometry = new Geometry3D({ positions, colors, uvs: new Float32Array(uvs), indices: new Uint16Array(indices), dynamic: true });
  const makeMaterial = baseColorTexture => new FlatMaterial({ baseColorTexture, vertexColors: true, alphaMode: 'blend', doubleSided: true });
  const baseMaterial = makeMaterial(texture);
  const winMaterial = winningTexture === texture ? baseMaterial : makeMaterial(winningTexture);
  const mesh = new Mesh3D({ geometry, material: baseMaterial, castShadow: false });
  mesh.position.z = petal ? 0 : .24;

  function pose({ matrix, size, bend = 0, release = 0, opening = 0, sink = 0, opacity = 1, shimmer = 0, coral = 0, won = false }) {
    mesh.visible = opacity > .005;
    if (!mesh.visible) return;
    const material = won ? winMaterial : baseMaterial;
    mesh.material = material;
    material.alpha = opacity;
    const { width, height } = size;
    const halfWidth = width / 2;
    const halfHeight = height / 2;
    const releaseWave = Math.sin(Math.PI * release);
    const driftTilt = Math.sin(release * 7) * releaseWave * .13;
    const glintCenter = .24 + .50 * release + .45 * bend;
    const glintAmount = .19 * bend + .27 * releaseWave + shimmer;
    mesh.position.z = petal ? -.045 * ease(release / .25) : .24;
    for (let i = 0; i < vertices.length; i++) {
      const vertex = vertices[i];
      const { x, y, along, across } = vertex;
      const lift = bend * vertex.lift;
      // Project the raised edge slightly closer to the overhead camera, while the hinge stays fixed.
      const fold = petal ? .88 * length * along * lift + bend * vertex.foldScale - sink * vertex.sinkFold : 0;
      const px = (x + fold * rx) * width + halfWidth;
      const py = (y + fold * ry) * width + halfHeight;
      const j = i * 3;
      positions[j] = (matrix.a * px + matrix.c * py + matrix.e - halfWidth) / width;
      positions[j + 1] = (halfHeight - matrix.b * px - matrix.d * py - matrix.f) / width;
      positions[j + 2] = vertex.baseDepth + (petal
        ? lift + .018 * opening * vertex.hinge + across * driftTilt - .11 * sink * along
        : -.10 * sink);
      const distance = (along - glintCenter) / .22;
      const glint = petal ? Math.exp(-distance * distance) * vertex.glintWidth * glintAmount : 0;
      const k = i * 4;
      colors[k] = 1 - .52 * sink + glint + .16 * coral;
      colors[k + 1] = 1 - .15 * sink + .77 * glint - .25 * coral;
      colors[k + 2] = 1 - .07 * sink + .48 * glint - .28 * coral;
    }
    geometry.attributes.aPosition.buffer.update();
    geometry.attributes.aColor.buffer.update();
  }

  return { mesh, pose, materials: new Set([baseMaterial, winMaterial]) };
}

function animationProgress(element, name) {
  return element.getAnimations().find(animation => animation.animationName === name)
    ?.effect.getComputedTiming().progress ?? 0;
}

export async function mountFlower3D({
  game, petals, reflections, petalGeometry, flowerFrame, flowerCenter, flowerArtwork, heartScale, reducedMotion,
}) {
  const botanical = game.querySelector('.botanical');
  const float = botanical.parentElement;
  const canvas = document.createElement('canvas');
  canvas.className = 'flower-3d';
  canvas.setAttribute('aria-hidden', 'true');
  const app = new Application();
  const resources = [];
  const materials = [];
  let observer;
  let resizeObserver;
  let request = 0;
  let disposed = false;
  let size;
  let previous = 0;
  const pointer = matchMedia('(hover: hover)');
  const identity = new DOMMatrixReadOnly();

  function hide() {
    cancelAnimationFrame(request);
    request = 0;
    delete botanical.dataset.renderer;
    reflections.forEach(reflection => reflection.classList.remove('under-raised-petal'));
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    hide();
    observer?.disconnect();
    resizeObserver?.disconnect();
    document.removeEventListener('visibilitychange', sync);
    reducedMotion.removeEventListener('change', sync);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pageshow', sync);
    if (app.renderer) app.destroy({ removeView: true }, { children: true, geometry: true });
    materials.forEach(material => material.destroy());
    resources.forEach(texture => texture.destroy(true));
  }

  function onPageHide(event) {
    if (event.persisted) hide();
    else dispose();
  }

  const enabled = () => !reducedMotion.matches && (game.dataset.phase !== 'lost' || ['toad', 'quiet'].includes(game.dataset.lossStyle));
  function sync() {
    if (!enabled()) hide();
    else if (document.hidden) {
      cancelAnimationFrame(request);
      request = 0;
    } else if (!request && !disposed) {
      previous = 0;
      request = requestAnimationFrame(paint);
    }
  }

  let pieces;
  let center;
  let centerSize;
  let centerSink;
  let centerVisible;
  let settled = false;
  let lastPhase;
  let openingUntil = 0;
  function paint(now) {
    request = 0;
    if (disposed || document.hidden || !enabled()) return;
    if (size?.width && size.height && now - previous >= 28) {
      const step = Math.min(.09, (now - previous) * .001);
      previous = now;
      try {
        const { phase } = game.dataset;
        if (phase !== lastPhase) {
          openingUntil = phase === 'playing' ? now + 1150 : 0;
          lastPhase = phase;
        }
        const won = phase === 'won';
        const quiet = phase === 'lost' && game.dataset.lossStyle === 'quiet';
        const depth = phase === 'lost' ? animationProgress(float, quiet ? 'quiet-flower-sink' : 'toad-flower-submerge') : 0;
        const sink = ease((depth - .24) / .74);
        settled = won || depth >= 1;
        const easing = 1 - Math.exp(-17 * step);
        for (let i = 0; i < petals.length; i++) {
          const piece = pieces[i];
          const button = petals[i];
          const torn = button.classList.contains('torn');
          const target = !button.disabled && (button.matches(':focus-visible, :active')
            || pointer.matches && button.matches(':hover')) ? 1 : 0;
          reflections[i].classList.toggle('under-raised-petal', target === 1);
          piece.bend += (target - piece.bend) * easing;
          const art = button.nextElementSibling;
          const style = getComputedStyle(art);
          const parentStyle = getComputedStyle(button.parentElement);
          const opacity = Number(style.opacity) * Number(parentStyle.opacity);
          if (opacity <= .005) {
            piece.pose({ opacity });
            continue;
          }
          if (won && (torn || piece.bend > .005)) settled = false;
          const matrix = readTransform(parentStyle, size).multiplySelf(readTransform(style, size));
          const age = torn ? animationProgress(art, 'release-petal') : 0;
          const start = now < openingUntil && !torn ? animationProgress(art, 'round-petal-pull') : 0;
          piece.pose({ matrix, size, opacity, bend: piece.bend, release: age,
            opening: Math.sin(start * Math.PI) ** 2, sink, won,
            coral: quiet && button.classList.contains('is-trap') ? Math.sin(Math.PI * clamp(depth / .25)) : 0,
            shimmer: button.disabled ? 0 : .029 * (1 + Math.sin(now * .0018)) });
        }
        const visible = !won;
        if (visible !== centerVisible || centerSize !== size || centerSink !== sink) {
          center.pose({ matrix: identity, size, sink, opacity: Number(visible) });
          centerVisible = visible;
          centerSize = size;
          centerSink = sink;
        }
        app.render();
        if (!botanical.dataset.renderer) botanical.dataset.renderer = 'pixi3d';
      } catch {
        dispose();
        return;
      }
    }
    if (!settled) request = requestAnimationFrame(paint);
  }

  try {
    const response = await fetch(flowerArtwork);
    if (!response.ok) throw new Error('Flower art could not load.');
    const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
    const [cx, cy] = flowerCenter;
    const centerCrop = region([
      [cx - 236 * heartScale, cy - 240 * heartScale],
      [cx + 236 * heartScale, cy + 208 * heartScale],
    ], flowerFrame, 12);
    const centerIds = ['corolla', 'stamens', ...Array.from({ length: 10 }, (_, i) => 'inner-' + (i + 1))];
    const crops = petalGeometry.map(({ outline }) => region(outline, flowerFrame, 23));
    const layers = await Promise.allSettled([
      ...crops.map((crop, i) => loadTexture(svg, ['petal-' + (i + 1)], crop)),
      ...crops.map((crop, i) => loadTexture(svg, ['petal-' + (i + 1)], crop, true)),
      loadTexture(svg, centerIds, centerCrop),
    ]);
    for (const layer of layers) if (layer.status === 'fulfilled') resources.push(layer.value);
    if (resources.length !== layers.length) throw new Error('A flower texture could not load.');

    await app.init({ canvas, width: 1, height: 1, preference: 'webgl', preferWebGLVersion: 2,
      antialias: false, resolution: 1, autoStart: false, backgroundAlpha: 0 });
    if (!(app.renderer.gl instanceof WebGL2RenderingContext)) throw new Error('The flower requires WebGL2.');
    const view = new View3D({ autoResize: true });
    app.stage.addChild(view);
    view.camera.position.set(0, 0, 3);
    view.camera.useOrthographic(.66);
    pieces = crops.map((crop, i) => ({
      ...surface(crop, flowerFrame, resources[i], flowerCenter, petalGeometry[i].tip, resources[i + petals.length]),
      bend: 0,
    }));
    center = surface(centerCrop, flowerFrame, resources.at(-1), flowerCenter);
    for (const piece of [...pieces, center]) materials.push(...piece.materials);
    view.root.addChild(...pieces.map(piece => piece.mesh), center.mesh);

    function resize() {
      size = { width: botanical.clientWidth, height: botanical.clientHeight };
      if (!size.width || !size.height) return;
      app.renderer.resize(Math.round(size.width * 1.32), Math.round(size.height * 1.32));
      sync();
    }
    botanical.prepend(canvas);
    observer = new MutationObserver(sync);
    resizeObserver = new ResizeObserver(resize);
    observer.observe(game, { attributeFilter: ['data-phase'] });
    resizeObserver.observe(botanical);
    document.addEventListener('visibilitychange', sync);
    reducedMotion.addEventListener('change', sync);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', sync);
    canvas.addEventListener('webglcontextlost', () => setTimeout(dispose, 0), { once: true });
    resize();
  } catch (error) {
    dispose();
    throw error;
  }
}
