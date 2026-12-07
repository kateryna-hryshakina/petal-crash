import { createBoneRig, loadDragonBones } from './dragonbones-rig.mjs?v=ink-slots';
import { readTransform } from './flower-transform.mjs';

const frameRate = 30;
const flightDuration = 2.58;
const calmDuration = .38;
const sinkDuration = 3.60;
const smooth = value => {
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
};
const progress = (time, start, end) => smooth((time - start) / (end - start));

function getTimelines(directions) {
  const petals = directions.map(([x, y], index) => ({
    name: 'petal-' + (index + 1),
    parent: 'bloom',
    anchor: [x * 249, y * 249],
    detach: .52 + .38 * ((1 - x) * .5) + (index % 3) * .085,
    x, y,
  }));
  const tracks = [
    {
      name: 'bloom',
      anchor: [0, 0],
      sample(time) {
        const gust = progress(time, .04, .61) * (1 - progress(time, .61, 1.83));
        const recoil = progress(time, 1.1, 1.64) * (1 - progress(time, 1.64, 2.3));
        return { x: 23 * gust - 4 * recoil, y: -8 * gust,
          rotate: 6.5 * gust - 1.4 * recoil, skew: 4.5 * gust, scX: 1 + .014 * gust, scY: 1 - .083 * gust };
      },
    },
    ...petals.map((petal, i) => ({
      ...petal,
      sample(time) {
        const flight = Math.min(1, Math.max(0, (time - petal.detach) / flightDuration));
        const pull = progress(time, petal.detach - .26, petal.detach + .26);
        const drift = smooth(flight);
        const arc = Math.sin(Math.PI * drift);
        const distance = 15 * pull + (372 + 22 * (i % 3)) * drift;
        const flutter = Math.sin(drift * 6.1 + i * .74) * arc;
        return { x: distance * petal.x, y: distance * petal.y,
          rotate: (i % 2 ? -1 : 1) * (4 * pull + (20 + 3 * (i % 3)) * drift) + 9 * flutter,
          skew: 5 * flutter, scX: 1 - .06 * drift, scY: 1 - .11 * drift - .082 * flutter };
      },
    })),
  ];
  return { petals, tracks };
}

function animation(name, duration, tracks) {
  const frames = Math.ceil(duration * frameRate);
  return {
    name, duration: frames, playTimes: 1,
    bone: tracks.map(({ name, sample }) => ({
      name,
      frame: Array.from({ length: frames }, (_, i) => ({
        duration: 1, tweenEasing: 0, transform: sample(i / frameRate),
      })),
    })),
  };
}

function makeRig(db, tracks, windDuration) {
  const heart = {
    name: 'heart',
    parent: 'bloom',
    anchor: [0, 0],
    sample(time) {
      const turn = progress(time, 0, sinkDuration);
      const depth = progress(time, .30, sinkDuration);
      const angle = 2.36 * Math.PI * turn;
      const radius = 42 * (1 - .84 * depth);
      return { x: radius * Math.sin(angle) + 13 * depth,
        y: .60 * radius * (1 - Math.cos(angle)) + 73 * depth,
        rotate: 375 * turn, skew: 5 * Math.sin(angle) * (1 - depth),
        scX: 1 - .69 * depth, scY: (1 - .69 * depth) * (1 - .14 * depth) };
    },
  };
  return createBoneRig(db, {
    name: 'Petal Crash wind loss',
    version: '5.6',
    compatibleVersion: '5.6',
    frameRate,
    armature: [{
      name: 'WindBloom', type: 'Armature',
      bone: [...tracks, heart].map(({ name, parent, anchor: [x, y] }) => ({ name, parent, transform: { x, y } })),
      slot: [], skin: [],
      animation: [animation('Gust', windDuration, tracks), animation('Sink', sinkDuration, [heart])],
    }],
  }, 'WindBloom');
}

function setPose(element, bone, anchor, xScale, yScale, initial, blend, width, height) {
  const { a, b, c, d, tx, ty } = bone.globalTransformMatrix;
  const posed = new DOMMatrix([a, b * yScale / xScale, c * xScale / yScale, d, (tx - anchor[0]) * xScale, (ty - anchor[1]) * yScale]);
  if (blend > 0 && initial) {
    const x = width / 2 + anchor[0] * xScale;
    const y = height / 2 + anchor[1] * yScale;
    const previous = new DOMMatrix([
      1 + (initial.a - 1) * blend, initial.b * blend, initial.c * blend,
      1 + (initial.d - 1) * blend, initial.e * blend, initial.f * blend,
    ]);
    posed.preMultiplySelf(new DOMMatrix().translateSelf(-x, -y).multiplySelf(previous).translateSelf(x, y));
  }
  element.style.transform = posed.toString();
}

export async function mountWindLoss({ game, pond, petals, directions, flowerFrame, flowerArtwork, reducedMotion, onStage }) {
  const db = await loadDragonBones();
  const { tracks, petals: petalTracks } = getTimelines(directions);
  const lastPossibleFlight = Math.max(...petalTracks.map(({ detach }) => detach)) + flightDuration;
  const rig = makeRig(db, tracks, lastPossibleFlight);
  const flower = game.querySelector('.flower');
  const float = flower.querySelector('.flower-float');
  const scene = document.createElement('div');
  scene.className = 'wind-loss';
  scene.hidden = true;
  scene.setAttribute('aria-hidden', 'true');
  const sprites = petalTracks.map(({ name, anchor: [x, y] }) => {
    const art = document.createElement('div');
    art.className = 'wind-petal';
    art.style.backgroundImage = `url("${flowerArtwork}#${name}")`;
    art.style.transformOrigin = `${50 + 100 * x / flowerFrame.width}% ${50 + 100 * y / flowerFrame.height}%`;
    scene.append(art);
    return art;
  });
  const heart = document.createElement('div');
  heart.className = 'wind-heart';
  const heartLayers = ['stamens', ...Array.from({ length: 10 }, (_, i) => 'inner-' + (10 - i)), 'corolla'];
  heart.style.backgroundImage = heartLayers.map(id => `url("${flowerArtwork}#${id}")`).join(',');
  scene.append(heart);
  const motes = [[38, 36, 93, -62], [52, 27, 86, -45], [45, 67, 138, -71], [66, 48, 99, -30], [34, 62, 102, -80]];
  motes.forEach(([x, y, dx, dy], i) => {
    const mote = document.createElement('i');
    mote.className = 'wind-mote';
    mote.style.left = x + '%';
    mote.style.top = y + '%';
    mote.style.setProperty('--wind-x', dx + 'px');
    mote.style.setProperty('--wind-y', dy + 'px');
    mote.style.animationDelay = .18 + i * .09 + 's';
    scene.append(mote);
  });
  flower.append(scene);

  const bones = petalTracks.map(({ name }) => rig.armature.getBone(name));
  const center = rig.armature.getBone('heart');
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let frame = 0;
  let stage;
  let elapsed = 0;
  let windDuration = 0;
  let last = 0;
  let width = 0;
  let height = 0;
  let initialFloat;
  let initialPetals;

  function captureFloat() {
    const size = { width: flower.clientWidth, height: flower.clientHeight };
    initialFloat = readTransform(getComputedStyle(float), size);
    initialPetals = petals.map(button => initialFloat
      .multiply(readTransform(getComputedStyle(button.parentElement), size))
      .multiply(readTransform(getComputedStyle(button.nextElementSibling), size)));
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }

  function setStage(next) {
    stage = next;
    elapsed = 0;
    game.dataset.windStage = next;
    onStage?.(next);
  }

  function draw() {
    if (!width || !height) return;
    const xScale = width / flowerFrame.width;
    const yScale = height / flowerFrame.height;
    const blend = stage === 'flying' ? 1 - progress(elapsed, 0, .49) : 0;
    sprites.forEach((sprite, i) => {
      if (sprite.hidden) return;
      const track = petalTracks[i];
      setPose(sprite, bones[i], track.anchor, xScale, yScale, initialPetals?.[i], blend, width, height);
      sprite.style.opacity = 1 - progress(elapsed, track.detach + 1.16, track.detach + flightDuration);
    });
    setPose(heart, center, [0, 0], xScale, yScale, initialFloat, blend, width, height);
    const descent = stage === 'sinking' ? elapsed : 0;
    heart.style.opacity = 1 - progress(descent, .57, sinkDuration);
    heart.style.setProperty('--submerged', progress(descent, .26, sinkDuration - .20));
  }

  function paint(now) {
    frame = 0;
    const delta = last ? Math.min(.075, (now - last) / 1000) : 0;
    last = now;
    elapsed += delta;
    if (stage !== 'calm') rig.advance(delta);
    draw();
    if (stage === 'flying' && elapsed >= windDuration) {
      sprites.forEach(sprite => { sprite.hidden = true; });
      setStage('calm');
      pond.dispatchEvent(new CustomEvent('pond-gust-settle'));
    } else if (stage === 'calm' && elapsed >= calmDuration) {
      setStage('sinking');
      rig.armature.animation.reset();
      rig.armature.animation.play('Sink', 1);
      rig.advance(0);
    } else if (stage === 'sinking' && elapsed >= sinkDuration) {
      scene.hidden = true;
      setStage('submerged');
      return;
    }
    frame = requestAnimationFrame(paint);
  }

  function resize() {
    width = flower.clientWidth;
    height = flower.clientHeight;
    if (stage && stage !== 'submerged') draw();
  }

  function sync() {
    const show = !reducedMotion.matches && game.dataset.phase === 'lost';
    if (!show) {
      stop();
      stage = undefined;
      scene.hidden = true;
      initialFloat = initialPetals = undefined;
      delete game.dataset.windRig;
      delete game.dataset.windStage;
      return;
    }
    if (document.hidden) {
      stop();
      return;
    }
    if (!stage) {
      setStage('flying');
      sprites.forEach((sprite, index) => { sprite.hidden = petals[index].classList.contains('torn'); });
      windDuration = Math.max(...petalTracks.filter((_, i) => !sprites[i].hidden).map(({ detach }) => detach)) + flightDuration;
      rig.armature.animation.reset();
      rig.armature.animation.play('Gust', 1);
      rig.advance(0);
      resize();
      scene.hidden = false;
      game.dataset.windRig = 'dragonbones';
      const bounds = flower.getBoundingClientRect();
      const detail = { x: bounds.left + bounds.width * .33, y: bounds.top + bounds.height * .55 };
      pond.dispatchEvent(new CustomEvent('pond-gust', { detail }));
    }
    if (!frame && stage !== 'submerged') frame = requestAnimationFrame(paint);
  }
  const phase = new MutationObserver(sync);
  const size = new ResizeObserver(resize);
  phase.observe(game, { attributeFilter: ['data-phase'] });
  size.observe(flower);
  game.addEventListener('before-wind-loss', captureFloat, options);
  reducedMotion.addEventListener('change', sync, options);
  document.addEventListener('visibilitychange', sync, options);
  window.addEventListener('pageshow', sync, options);
  window.addEventListener('pagehide', event => {
    stop();
    if (event.persisted) return;
    phase.disconnect();
    size.disconnect();
    controller.abort();
    rig.dispose();
    scene.remove();
  }, options);
  sync();
}
