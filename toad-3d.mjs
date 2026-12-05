import { Application, Texture } from 'pixi.js';
import { FlatMaterial, Geometry3D, Mesh3D, View3D } from '@pixi/3d';
import './vendor/pixi/pixijs-3d-webgl.min.mjs';

const aspect = 1200 / 1310;
const columns = 36;
const rows = 34;
const toadArtwork = new URL('./assets/toad-painted.png', import.meta.url).href;

function mound(u, v, x, y, width, height) {
  return Math.exp(-(((u - x) / width) ** 2 + ((v - y) / height) ** 2));
}

function toadHeight(u, v) {
  const back = .25 * mound(u, v, .5, .33, .30, .34);
  const head = .21 * mound(u, v, .5, .60, .24, .20);
  const legs = .14 * (mound(u, v, .19, .44, .13, .27) + mound(u, v, .81, .44, .13, .27));
  const eyes = .055 * (mound(u, v, .36, .56, .06, .08) + mound(u, v, .65, .56, .06, .08));
  return back + head + legs + eyes;
}

const eyeOutlines = [
  [[448, 689], [474, 708], [503, 733], [522, 754], [525, 768], [520, 779], [508, 785], [482, 776], [464, 760], [450, 735], [444, 710]],
  [[863, 681], [870, 705], [870, 727], [863, 749], [852, 767], [828, 777], [808, 777], [798, 766], [800, 751], [812, 731], [837, 706]],
];

function makeBody(material) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const legs = [];
  const stride = columns + 1;
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      const u = col / columns;
      const v = row / rows;
      positions.push(u - .5, (.5 - v) * aspect, toadHeight(u, v));
      uvs.push(u, v);
      const flank = u < .5 ? .17 : .83;
      legs.push(mound(u, v, flank, .30, .15, .30), mound(u, v, flank, .85, .14, .20));
      if (row === rows || col === columns) continue;
      const top = row * stride + col;
      const bottom = top + stride;
      indices.push(top, bottom, top + 1, top + 1, bottom, bottom + 1);
    }
  }
  const base = new Float32Array(positions);
  const geometry = new Geometry3D({ positions: base.slice(), uvs: new Float32Array(uvs), indices: new Uint16Array(indices), dynamic: true });
  return {
    mesh: new Mesh3D({ geometry, material, castShadow: false }),
    pose(extension, frontBrace) {
      const posed = geometry.positions;
      for (let i = 0; i < legs.length; i += 2) {
        const j = i / 2 * 3;
        const hind = extension * legs[i];
        const front = frontBrace * legs[i + 1];
        posed[j] = base[j] * (1 + .44 * hind + .28 * front);
        posed[j + 1] = base[j + 1] + .23 * hind - .08 * front;
        posed[j + 2] = base[j + 2] - .16 * hind - .065 * front;
      }
      geometry.attributes.aPosition.buffer.update();
    },
  };
}

function makeEyelid(outline, material) {
  const center = outline.reduce(([x, y], [px, py]) => [x + px / outline.length, y + py / outline.length], [0, 0]);
  const uvs = [center, ...outline].flatMap(([x, y]) => [x / 1310, y / 1200]);
  const positions = [];
  for (let i = 0; i < uvs.length; i += 2) {
    const [u, v] = [uvs[i], uvs[i + 1]];
    positions.push(u - .5, (.5 - v) * aspect, toadHeight(u, v) + .006);
  }
  const indices = outline.flatMap((_, i) => [0, 1 + i, 1 + (i + 1) % outline.length]);
  const geometry = new Geometry3D({ positions: new Float32Array(positions), uvs: new Float32Array(uvs), indices: new Uint16Array(indices), dynamic: true });
  const mesh = new Mesh3D({ geometry, material, castShadow: false });
  mesh.visible = false;
  return {
    mesh,
    blink(amount) {
      mesh.visible = amount > 0;
      if (!mesh.visible) return;
      for (let i = 1; i < uvs.length; i += 2) geometry.uvs[i] = uvs[i] - amount * .088;
      geometry.attributes.aUV.buffer.update();
    },
  };
}

function pulse(time, start, peak, end) {
  if (time <= start || time >= end) return 0;
  const progress = time < peak ? (time - start) / (peak - start) : (end - time) / (end - peak);
  return progress * progress * (3 - 2 * progress);
}

export async function mountToad3D(game) {
  const host = game.querySelector('.toad-hop');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const image = new Image();
  image.src = toadArtwork;
  await image.decode();
  const app = new Application();
  const canvas = document.createElement('canvas');
  canvas.className = 'toad-3d';
  let texture;
  let material;
  try {
    await app.init({ canvas, width: 1, height: 1, preference: 'webgl', preferWebGLVersion: 2,
      antialias: true, resolution: Math.min(devicePixelRatio, 1.5), autoStart: false, backgroundAlpha: 0 });
    if (!(app.renderer.gl instanceof WebGL2RenderingContext)) throw new Error('The toad requires WebGL2.');
    texture = Texture.from(image);
    material = new FlatMaterial({ baseColorTexture: texture, alphaMode: 'mask', alphaCutoff: .46, doubleSided: true });
    const view = new View3D({ autoResize: true });
    app.stage.addChild(view);
    view.camera.position.set(0, 0, 3);
    view.camera.useOrthographic(.6);
    const body = makeBody(material);
    const lids = eyeOutlines.map(outline => makeEyelid(outline, material));
    view.root.addChild(body.mesh, ...lids.map(lid => lid.mesh));

    let timer = 0;
    let active = false;
    let disposed = false;
    let hop;
    function draw() {
      const flight = hop?.effect.getComputedTiming().progress ?? 1;
      const crouch = pulse(flight, .18, .35, .405);
      const push = pulse(flight, .36, .46, .67);
      const landingReach = pulse(flight, .54, .725, .88);
      body.pose(push - .29 * crouch, landingReach);
      view.root.rotation.x = .44 * push - .19 * crouch - .30 * landingReach;
      view.root.rotation.y = -.22 * pulse(flight, .30, .48, .83);
      // The hop's start time also controls the eyes after landing.
      const clock = document.timeline.currentTime - (hop?.startTime ?? document.timeline.currentTime);
      const blinkTime = (clock - 1450) % 4800;
      const blink = pulse(blinkTime, 816, 960, 1104) + .86 * pulse(blinkTime, 1296, 1392, 1536);
      lids.forEach(lid => lid.blink(blink));
      app.render();
      // Sit still between blinks without redrawing the canvas every frame.
      const blinking = blinkTime >= 790 && blinkTime <= 1555;
      timer = window.setTimeout(frame, flight < 1 || blinking ? 30 : 150);
    }
    function stop() {
      window.clearTimeout(timer);
      active = false;
    }
    function frame() {
      try {
        draw();
      } catch {
        dispose();
      }
    }
    function sync() {
      const show = game.dataset.phase === 'lost' && !motion.matches;
      if (!show) delete host.dataset.renderer;
      if (!show || document.hidden) {
        stop();
        return;
      }
      if (active) return;
      hop = host.getAnimations().find(animation => animation.animationName === 'toad-hop');
      active = true;
      resize();
      frame();
      if (active) host.dataset.renderer = 'pixi3d';
    }
    function resize() {
      if (active && canvas.clientWidth && canvas.clientHeight) {
        app.renderer.resize(canvas.clientWidth, canvas.clientHeight);
      }
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      delete host.dataset.renderer;
      observer.disconnect();
      size.disconnect();
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', sync);
      app.destroy({ removeView: true }, { children: true, geometry: true });
      material.destroy();
      texture.destroy(true);
    }
    function onPageHide(event) {
      if (event.persisted) stop();
      else dispose();
    }
    const observer = new MutationObserver(sync);
    const size = new ResizeObserver(resize);
    canvas.addEventListener('webglcontextlost', () => {
      // Avoid destroying renderer resources from inside the context-lost event.
      window.setTimeout(dispose, 0);
    }, { once: true });
    host.append(canvas);
    observer.observe(game, { attributeFilter: ['data-phase'] });
    size.observe(host);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', sync);
    sync();
  } catch (error) {
    if (app.renderer) app.destroy({ removeView: true }, { children: true });
    material?.destroy();
    texture?.destroy(true);
    throw error;
  }
}
