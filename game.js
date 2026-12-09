'use strict';

const byId = id => document.getElementById(id);

// Petal tips and hit outlines in the original reference coordinates.
const flowerFrame = { left: 45, top: 398, width: 850, height: 810 };
const flowerCenter = [470, 803];
const petalGeometry = [
  { tip: [470, 414], outline: [[470, 414], [482, 422], [507, 442], [530, 465], [549, 491], [563, 518], [570,
    542], [572, 570], [567, 601], [559, 628], [553, 657], [390, 659], [380, 635], [373, 609], [369, 583],
    [367, 552], [371, 524], [382, 496], [399, 469], [423, 447], [449, 430]] },
  { tip: [755, 528], outline: [[755, 528], [761, 536], [760, 565], [758, 598], [750, 627], [738, 654], [721,
    680], [700, 701], [673, 724], [639, 738], [599, 753], [530, 678], [569, 626], [589, 591], [616, 561],
    [645, 541], [674, 527], [705, 519], [736, 520]] },
  { tip: [879, 809], outline: [[875, 802], [879, 809], [872, 817], [850, 841], [827, 866], [800, 887], [775,
    899], [745, 906], [717, 907], [688, 904], [655, 892], [621, 873], [591, 846], [595, 766], [625, 742],
    [655, 723], [687, 711], [717, 706], [744, 705], [770, 711], [796, 727], [821, 750], [849, 775]] },
  { tip: [755, 1083], outline: [[755, 1083], [746, 1087], [719, 1085], [688, 1082], [656, 1076], [624,
    1064], [594, 1046], [571, 1024], [550, 993], [530, 962], [512, 913], [588, 856], [629, 875], [661, 888],
    [695, 910], [721, 934], [738, 958], [751, 983], [760, 1013], [764, 1042], [760, 1070]] },
  { tip: [470, 1193], outline: [[470, 1193], [463, 1188], [440, 1169], [416, 1145], [397, 1120], [382,
    1095], [371, 1069], [365, 1041], [367, 1016], [374, 990], [383, 965], [397, 937], [418, 903], [519,
    903], [537, 937], [552, 967], [562, 997], [568, 1025], [568, 1055], [561, 1084], [545, 1114], [522,
    1144], [500, 1167], [481, 1186]] },
  { tip: [175, 1084], outline: [[175, 1084], [171, 1076], [169, 1050], [168, 1020], [172, 993], [182, 965],
    [200, 937], [226, 913], [253, 895], [284, 880], [322, 868], [366, 855], [430, 918], [411, 950], [395,
    981], [378, 1008], [357, 1033], [329, 1054], [305, 1067], [275, 1077], [243, 1082], [211, 1086], [185,
    1086]] },
  { tip: [55, 807], outline: [[55, 807], [64, 797], [88, 773], [114, 747], [139, 727], [165, 714], [194,
    708], [222, 707], [248, 712], [277, 724], [304, 738], [339, 761], [358, 844], [330, 865], [299, 881],
    [271, 891], [242, 900], [214, 906], [186, 907], [157, 901], [132, 889], [106, 869], [83, 843], [60,
    820]] },
  { tip: [172, 530], outline: [[172, 530], [179, 525], [208, 519], [241, 516], [268, 520], [297, 528], [325,
    543], [352, 564], [373, 588], [391, 617], [404, 651], [413, 689], [340, 755], [302, 739], [273, 721],
    [245, 700], [221, 678], [202, 654], [186, 626], [175, 597], [170, 566]] },
];
const heartOutline = [
  [474, 587], [482, 595], [496, 612], [508, 629], [521, 646], [527, 643], [566, 625], [575, 658], [580,
  668], [596, 662], [613, 659], [633, 664], [626, 676], [621, 693], [617, 712], [609, 729], [602, 741],
  [626, 745], [659, 752], [646, 763], [637, 773], [651, 780], [662, 792], [673, 806], [678, 815], [666,
  819], [655, 826], [636, 843], [620, 855], [609, 862], [627, 880], [631, 890], [615, 892], [593, 890],
  [592, 899], [594, 922], [596, 938], [586, 941], [563, 933], [544, 925], [534, 919], [522, 932], [511,
  947], [497, 959], [484, 969], [475, 976], [464, 965], [445, 949], [434, 934], [422, 915], [413, 920],
  [389, 932], [368, 941], [353, 943], [348, 934], [350, 908], [342, 897], [322, 896], [313, 893], [320,
  876], [333, 862], [319, 858], [301, 849], [279, 836], [255, 821], [251, 818], [260, 805], [270, 793],
  [282, 783], [296, 777], [289, 771], [273, 759], [287, 750], [305, 748], [317, 748], [332, 750], [322,
  737], [315, 720], [311, 702], [307, 681], [302, 665], [318, 661], [335, 660], [353, 663], [365, 669],
  [368, 650], [375, 625], [382, 622], [398, 633], [420, 646], [429, 639], [445, 617], [460, 602]
];

function flowerPolygon(outline) {
  const { left, top, width, height } = flowerFrame;
  const points = outline.map(([x, y]) =>
    `${100 * (x - left) / width}% ${100 * (y - top) / height}%`);
  return `polygon(${points.join(', ')})`;
}

const stakes = [1, 2, 5, 10, 20, 50, 100, 250];
const unit = 3500;
const openingBalance = 1000 * unit;
const safeCount = petalGeometry.length - 1;
const returnPercent = 99;
const state = { balance: openingBalance, stakeIndex: 3, phase: 'ready', round: null, muted: false, hasPickedPetal: false };
const game = document.querySelector('.game');
const pond = byId('pond-photo').closest('.pond');
const gameOptions = new URLSearchParams(location.search);
const requestedLoss = gameOptions.get('loss');
const lossStyle = ['afloat', 'bud', 'sink', 'cracked', 'toad', 'wind', 'quiet', 'impact', 'ink'].includes(requestedLoss) ? requestedLoss : 'ink';
const foldsOnLoss = lossStyle === 'bud' || lossStyle === 'sink';
game.dataset.lossStyle = lossStyle;
if (lossStyle === 'toad') {
  const syncToadMotion = () => game.toggleAttribute('data-toad-paused', document.hidden);
  document.addEventListener('visibilitychange', syncToadMotion);
  syncToadMotion();
}
const action = byId('action');
const actionLabel = byId('action-label');
const actionDetail = byId('action-detail');
const minusStake = byId('less');
const plusStake = byId('more');
const balanceValue = byId('balance');
const stakeValue = byId('stake');
const flower = byId('flower');
const flowerFloat = flower.querySelector('.flower-float');
const coinIcon = document.querySelector('.balance .coin');
const sound = byId('sound');
const multiplier = byId('multiplier');
const multiplierValue = byId('multiplier-value');
const trail = byId('trail');
const status = byId('status');
const pressWakes = byId('press-wakes');
const rewardParticles = byId('reward-particles');
const roundResult = byId('round-result');
const resultTitle = byId('round-result-title');
const resultAmount = byId('round-result-amount');
const resultMultiplier = byId('round-result-multiplier');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const flowerArtwork = './assets/flower-vector.svg?v=petal-soft-light';
// Match the scale of the decorative groups in flower-vector.svg.
const heartScale = .61;
flower.style.setProperty('--heart-scale', heartScale);
const numberFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const credits = amount => numberFormat.format(amount / unit);
const stake = () => stakes[state.stakeIndex] * unit;

const directions = petalGeometry.map(({ tip: [x, y] }) => {
  const dx = x - flowerCenter[0];
  const dy = y - flowerCenter[1];
  const length = Math.hypot(dx, dy);
  return [dx / length, dy / length];
});
// Include the newly exposed bases in the hit regions and the rendered texture crops.
petalGeometry.forEach(({ outline }, i) => {
  const [dx, dy] = directions[i];
  const depth = ([x, y]) => (x - flowerCenter[0]) * dx + (y - flowerCenter[1]) * dy;
  let rootEdge = 0;
  let nearest = Infinity;
  outline.forEach((point, index) => {
    const distance = depth(point) + depth(outline[(index + 1) % outline.length]);
    if (distance < nearest) {
      nearest = distance;
      rootEdge = index;
    }
  });
  outline.splice(rootEdge + 1, 0, [flowerCenter[0] + 60 * dx, flowerCenter[1] + 60 * dy]);
});
const reflectionLayer = byId('petal-reflections');
const reflections = directions.map(([x, y], i) => {
  const reflection = document.createElement('span');
  reflection.className = 'petal-reflection';
  reflection.style.setProperty('--piece-image', `url("${flowerArtwork}#petal-${i + 1}")`);
  reflection.style.setProperty('--reflection-x', 100 * 23 * x / flowerFrame.width + '%');
  reflection.style.setProperty('--reflection-y', 100 * 23 * y / flowerFrame.height + '%');
  reflectionLayer.append(reflection);
  return reflection;
});
const waterlines = Array.from(document.querySelectorAll('[data-waterline]'), line => ({
  line, index: Number(line.dataset.waterline),
}));
const budBack = byId('bud-back');
const budFront = byId('bud-front');
const budPetals = foldsOnLoss ? directions.map(([, y], i) => {
  const petal = document.createElement('span');
  petal.className = 'bud-petal';
  petal.style.setProperty('--piece-image', `url("${flowerArtwork}#closed-${i + 1}")`);
  (y > .25 ? budFront : budBack).append(petal);
  return petal;
}) : [];
const petals = petalGeometry.map(({ outline }, i) => {
  const slot = document.createElement('div');
  slot.className = 'petal-slot';
  slot.style.setProperty('--outline', flowerPolygon(outline));
  slot.style.setProperty('--piece-image', `url("${flowerArtwork}#petal-${i + 1}")`);
  slot.style.setProperty('--winning-piece-image', `url("${flowerArtwork}#win-petal-${i + 1}")`);
  const [x, y] = directions[i];
  const offsetX = 100 * x / flowerFrame.width;
  const offsetY = 100 * y / flowerFrame.height;
  slot.style.setProperty('--out-x', 11.5 * offsetX + '%');
  slot.style.setProperty('--out-y', 11.5 * offsetY + '%');
  slot.style.setProperty('--root', `${50 + 110 * offsetX}% ${50 + 110 * offsetY}%`);
  slot.style.setProperty('--axis', Math.atan2(x, -y) * 180 / Math.PI + 'deg');
  slot.style.setProperty('--sway-cycle', (4.6 + i * .31) + 's');
  slot.style.setProperty('--sway-delay', (-i * .73) + 's');
  slot.style.setProperty('--sway-turn', i % 2 === 0 ? '1.8deg' : '-1.55deg');
  slot.style.setProperty('--impact-spin', (i % 2 === 0 ? 1 : -1) * (72 + (i % 3) * 19) + 'deg');
  slot.style.setProperty('--round-pull-delay', i * 90 + 'ms');
  slot.style.setProperty('--fold-angle', (-38 + 4 * y) + 'deg');
  slot.style.setProperty('--unfold-delay', (65 * (1 - y) + 25 * (1 - x)) + 'ms');
  const petal = document.createElement('button');
  petal.type = 'button';
  petal.className = 'petal';
  petal.setAttribute('aria-label', 'Petal ' + (i + 1));
  petal.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0 && !petal.disabled) pressWater(i, event);
  });
  petal.addEventListener('keydown', event => {
    if (!event.repeat && (event.key === ' ' || event.key === 'Enter')) pressWater(i);
  });
  petal.addEventListener('click', event => pluck(i, event));
  const art = document.createElement('span');
  art.className = 'petal-art';
  art.setAttribute('aria-hidden', 'true');
  slot.append(petal, art);
  byId('petals').append(slot);
  return petal;
});
byId('heart').style.setProperty('--heart-outline', flowerPolygon(heartOutline.map(point =>
  point.map((coordinate, axis) => flowerCenter[axis] + (coordinate - flowerCenter[axis]) * heartScale))));
// The inner artwork is drawn as ten petals at 36-degree intervals in the SVG.
const innerPetals = byId('inner-petals');
for (let i = 0; i < 10; i++) {
  const angle = 17 + 36 * i;
  const x = Math.sin(angle * Math.PI / 180);
  const y = -Math.cos(angle * Math.PI / 180);
  const petal = document.createElement('span');
  petal.className = 'inner-petal';
  petal.style.setProperty('--piece-image', `url("${flowerArtwork}#inner-${i + 1}")`);
  petal.style.setProperty('--winning-piece-image', `url("${flowerArtwork}#win-inner-${i + 1}")`);
  petal.style.setProperty('--inner-axis', `${angle}deg`);
  petal.style.setProperty('--inner-root', `${50 + 3.9 * x}% ${50 + 4.1 * y}%`);
  petal.style.setProperty('--inner-x', `${-1.2 * x}%`);
  petal.style.setProperty('--inner-y', `${-1.25 * y}%`);
  petal.style.setProperty('--inner-delay', `${(1 + y) * .13}s`);
  innerPetals.append(petal);
}

if (lossStyle === 'cracked' || lossStyle === 'bud') {
  const core = byId('fractured-core');
  const seams = byId('medallion-seams');
  const origin = [83, 78];
  const spokes = [
    [origin, [68, 57], [69, 47], [52, 39], [45, 22], [28, 0]],
    [origin, [96, 64], [112, 68], [124, 55], [140, 54], [170, 28]],
    [origin, [104, 86], [111, 100], [131, 98], [138, 115], [170, 121]],
    [origin, [76, 98], [79, 108], [63, 122], [62, 144], [46, 170]],
    [origin, [65, 82], [54, 73], [44, 78], [26, 70], [16, 74], [0, 65]],
  ];
  const corners = [[[170, 0]], [], [[170, 170]], [[0, 170]], [[0, 0]]];
  const offsets = [[.3, -1.25], [1.35, -.21], [.9, 1.15], [-.75, 1.02], [-1.15, -.25]];
  const shades = [.63, .49, .58, .44, .54];
  const svgNamespace = 'http://www.w3.org/2000/svg';

  function addCrack(points, delay, hairline = false) {
    for (const type of ['groove', 'light']) {
      const crack = document.createElementNS(svgNamespace, 'path');
      crack.setAttribute('class', `medallion-${type}${hairline ? ' medallion-hairline' : ''}`);
      crack.setAttribute('d', 'M' + points.map(point => point.join(' ')).join('L'));
      crack.setAttribute('pathLength', '1');
      crack.style.setProperty('--crack-delay', `${delay}s`);
      seams.append(crack);
    }
  }

  spokes.forEach((spoke, i) => {
    const neighbor = spokes[(i + 1) % spokes.length];
    const outline = [...spoke, ...corners[i], ...neighbor.slice(1).reverse()];
    const shard = document.createElement('span');
    shard.className = 'medallion-piece';
    shard.style.clipPath = `polygon(${outline.map(point => point.map(value => `${100 * value / 170}%`).join(' ')).join(', ')})`;
    shard.style.setProperty('--shard-x', `${offsets[i][0]}%`);
    shard.style.setProperty('--shard-y', `${offsets[i][1]}%`);
    shard.style.setProperty('--shard-brightness', shades[i]);
    core.insertBefore(shard, seams.ownerSVGElement);
    addCrack(spoke, i * .085);
  });
  addCrack([[69, 47], [82, 42], [85, 31], [94, 27], [98, 7]], .30, true);
  addCrack([[124, 55], [123, 42], [135, 36], [139, 22]], .38, true);
  addCrack([[111, 100], [108, 115], [116, 129], [108, 145]], .46, true);
  addCrack([[63, 122], [50, 116], [42, 126], [28, 125]], .51, true);
  addCrack([[44, 78], [36, 91], [21, 92], [14, 103]], .48, true);
}
const milestoneSteps = [0, 2, 4, safeCount];
const milestones = milestoneSteps.map((step, index) => {
  const marker = document.createElement('span');
  marker.className = 'trail-marker';
  marker.style.setProperty('--at', 100 * index / (milestoneSteps.length - 1) + '%');
  marker.textContent = numberFormat.format(factor(step)) + '×';
  byId('trail-track').append(marker);
  return marker;
});

const percentFormat = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
const oddsMultiplierFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
for (let step = 1; step <= safeCount; step++) {
  const row = byId('odds-rows').insertRow();
  const heading = document.createElement('th');
  heading.scope = 'row';
  heading.textContent = step;
  row.append(heading);
  row.insertCell().textContent = percentFormat.format(reachChance(step));
  row.insertCell().textContent = oddsMultiplierFormat.format(factor(step)) + '×';
}
byId('rules-rtp').textContent = percentFormat.format(returnPercent / 100) + ' RTP';
byId('rules-return-factor').textContent = numberFormat.format(returnPercent / 100);

function reachChance(step) {
  return (petals.length - step) / petals.length;
}

function factor(step) {
  return step ? returnPercent / (100 * reachChance(step)) : 1;
}

function payout(round) {
  const step = round.safe.size;
  return step ? round.stake * returnPercent * petals.length / (100 * (petals.length - step)) : 0;
}

let renderedRound;
let renderedCount;

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function render() {
  const { round, phase } = state;
  const previousPhase = game.dataset.phase;
  const count = round?.safe.size ?? 0;
  const active = phase === 'playing';
  const opening = phase === 'opening';
  const refill = !active && !opening && state.balance < unit;
  const phaseChanged = previousPhase !== phase;
  const progressChanged = count !== renderedCount;
  setText(balanceValue, credits(state.balance));
  setText(stakeValue, String(stakes[state.stakeIndex]));
  if (phaseChanged) {
    game.dataset.phase = phase;
    if (previousPhase === 'won' || previousPhase === 'lost') {
      pond.dispatchEvent(new Event('pond-round-clear'));
    }
    showPondResult(phase);
    const won = phase === 'won';
    roundResult.hidden = !won && phase !== 'lost';
    resultMultiplier.hidden = !won;
    if (!roundResult.hidden) {
      resultTitle.textContent = won ? 'Round Won' : 'Round Lost';
      resultAmount.textContent = won ? '+' + credits(payout(round)) : '−' + credits(round.stake) + (['impact', 'ink'].includes(lossStyle) ? '' : ' credits');
      if (won) {
        resultAmount.dataset.goldFace = resultAmount.textContent;
        resultMultiplier.textContent = '×' + numberFormat.format(factor(count));
      }
    }
    action.dataset.cash = active;
  }
  game.toggleAttribute('data-petal-hint', active && !state.hasPickedPetal);
  minusStake.disabled = active || opening || state.stakeIndex === 0;
  plusStake.disabled = active || opening || state.stakeIndex === stakes.length - 1;
  setText(actionLabel, active ? 'Cash Out' : refill ? 'Refill Credits' : 'Play');
  actionDetail.hidden = !active || count === 0;
  if (active && count) setText(actionDetail, credits(payout(round)));
  action.disabled = opening || (active ? count === 0 : !refill && stake() > state.balance);
  if (phaseChanged || progressChanged) {
    setText(multiplierValue, numberFormat.format(phase === 'lost' ? 0 : factor(count)));
  }
  if (progressChanged) {
    trail.setAttribute('aria-valuenow', count);
    trail.setAttribute('aria-valuetext', count + ' of ' + safeCount);
    const next = milestoneSteps.findIndex(step => step > count);
    const reached = (next < 0 ? milestoneSteps.length : next) - 1;
    const partial = next < 0 ? 0 :
      (count - milestoneSteps[reached]) / (milestoneSteps[next] - milestoneSteps[reached]);
    trail.style.setProperty('--progress', 100 * (reached + partial) / (milestoneSteps.length - 1) + '%');
    milestones.forEach((marker, index) => {
      marker.toggleAttribute('data-open', index <= reached);
      marker.toggleAttribute('data-current', index === reached);
    });
  }
  if (!phaseChanged && !progressChanged && round === renderedRound) return;
  petals.forEach((petal, i) => {
    const torn = round?.safe.has(i) ?? false;
    petal.disabled = !active || torn;
    petal.classList.toggle('torn', torn);
    petal.classList.toggle('is-trap', (lossStyle === 'quiet' || lossStyle === 'impact' || lossStyle === 'ink') && phase === 'lost' && round.trap === i);
    if (foldsOnLoss) budPetals[i].hidden = phase !== 'lost' || torn;
    reflections[i].classList.toggle('is-clear', torn);
  });
  waterlines.forEach(({ line, index }) => {
    line.classList.toggle('is-clear', round?.safe.has(index) ?? false);
  });
  renderedRound = round;
  renderedCount = count;
}

const pulses = new WeakMap();
function pulse(element, frames, duration) {
  pulses.get(element)?.cancel();
  pulses.set(element, element.animate(frames, { duration, easing: 'ease-out' }));
}

function petalWake(index, radius, size, delay) {
  const [x, y] = directions[index];
  const wake = document.createElement('i');
  wake.className = 'petal-wake';
  wake.style.left = 50 + 100 * radius * x / flowerFrame.width + '%';
  wake.style.top = 50 + 100 * radius * y / flowerFrame.height + '%';
  wake.style.width = size;
  wake.style.animationDelay = delay + 'ms';
  wake.style.setProperty('--wave-angle', Math.atan2(x, -y) * 180 / Math.PI + 'deg');
  wake.addEventListener('animationend', () => wake.remove(), { once: true });
  pressWakes.append(wake);
}

function pressWater(index, event) {
  if (reducedMotion.matches) return;
  const [x, y] = directions[index];
  let detail = event && { x: event.clientX, y: event.clientY };
  if (!detail) {
    const frame = flower.getBoundingClientRect();
    detail = {
      x: frame.left + frame.width * (.5 + 400 * x / flowerFrame.width),
      y: frame.top + frame.height * (.5 + 400 * y / flowerFrame.height),
    };
  }
  pond.dispatchEvent(new CustomEvent('pond-impulse', { detail }));
  if (pond.dataset.water !== 'gpgpu') petalWake(index, 365, '12%', 0);
  pulse(reflections[index], [{
    offset: .28,
    transform: 'translate(calc(1.18 * var(--reflection-x)), calc(1.18 * var(--reflection-y))) scale(1.024)',
    opacity: .19,
  }], 520);
}

function showSafePick(index) {
  if (reducedMotion.matches) return;
  if (pond.dataset.water !== 'gpgpu') petalWake(index, 191, '14%', 360);
  const [x, y] = directions[index];
  const frame = flower.getBoundingClientRect();
  const coin = coinIcon.getBoundingClientRect();
  const startX = frame.left + frame.width * (.5 + 205 * x / flowerFrame.width);
  const startY = frame.top + frame.height * (.5 + 205 * y / flowerFrame.height);
  const targetX = coin.left + coin.width / 2;
  const targetY = coin.top + coin.height / 2;
  const particleCount = 4;
  const particles = document.createDocumentFragment();
  for (let i = 0; i < particleCount; i++) {
    const particle = document.createElement('i');
    const spread = (i - (particleCount - 1) / 2) * 5;
    const left = startX - y * spread;
    const top = startY + x * spread;
    const dx = targetX - left;
    const dy = targetY - top;
    particle.className = 'credit-particle';
    particle.style.left = left + 'px';
    particle.style.top = top + 'px';
    particle.style.animationDelay = 150 + i * 56 + 'ms';
    particle.style.setProperty('--to-x', dx + 'px');
    particle.style.setProperty('--to-y', dy + 'px');
    particle.style.setProperty('--curve-x', .43 * dx + y * 9 + 'px');
    particle.style.setProperty('--curve-y', .43 * dy + x * 9 - 12 + 'px');
    particle.addEventListener('animationend', () => particle.remove(), { once: true });
    particles.append(particle);
  }
  rewardParticles.append(particles);
}

let audioContext;
let pondGain;
let effectGain;
let activeRoundSound;
let activeWindCue;
let windCueRequest = 0;
let loadingWindCues;
let windSceneReady = false;

const windCues = {
  flying: { asset: 'loss-wind', volume: .76 },
  sinking: { asset: 'loss-sink', volume: .60 },
};
const windBuffers = {};

const lossSound = lossStyle === 'ink' ? 'loss-ink' : 'lost';
const roundSounds = {};
for (const result of ['won', lossSound]) {
  const path = result === 'loss-ink' ? './assets/loss-ink-alt.mp3' : window.petalRoundSounds?.[result];
  if (!path) continue;
  const audio = new Audio();
  audio.preload = 'auto';
  audio.src = path;
  roundSounds[result] = audio;
}

function stopRoundSound() {
  if (!activeRoundSound) return;
  activeRoundSound.pause();
  activeRoundSound.currentTime = 0;
  activeRoundSound = undefined;
}

function playRoundSound(result, fallbackNotes) {
  if (state.muted) return;
  const audio = roundSounds[result];
  if (!audio || audio.error) {
    if (fallbackNotes.length) play(fallbackNotes);
    return;
  }
  stopRoundSound();
  activeRoundSound = audio;
  void audio.play().catch(() => {});
}

function prepareWindCues() {
  if (!['wind', 'quiet'].includes(lossStyle) || loadingWindCues) return;
  const cues = lossStyle === 'quiet' ? [windCues.sinking] : Object.values(windCues);
  loadingWindCues = Object.fromEntries(cues.map(({ asset }) => {
    const url = window.petalRoundSounds?.[asset];
    const load = url && fetch(url).then(response => {
      if (!response.ok) throw new Error('Loss audio could not load.');
      return response.arrayBuffer();
    }).then(data => audioContext.decodeAudioData(data)).then(buffer => {
      windBuffers[asset] = buffer;
      return buffer;
    }).catch(() => undefined);
    return [asset, load];
  }));
}

function stopWindCue(fade = 0) {
  windCueRequest++;
  if (!activeWindCue) return;
  const { source, gain } = activeWindCue;
  activeWindCue = undefined;
  const now = audioContext.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(0, now + fade);
  source.stop(now + fade);
}

function playWindStage(stage) {
  if (stage === 'calm') stopWindCue(.20);
  const cue = windCues[stage];
  if (!cue || state.phase !== 'lost' || state.muted || !startPondAudio()) return;
  stopWindCue(.06);
  const request = windCueRequest;
  const requestedAt = audioContext.currentTime;
  const start = buffer => {
    const offset = audioContext.currentTime - requestedAt;
    if (!buffer || request !== windCueRequest || state.phase !== 'lost' || state.muted || offset > .6) return;
    const source = audioContext.createBufferSource();
    const gain = audioContext.createGain();
    gain.gain.value = cue.volume;
    source.buffer = buffer;
    if (lossStyle === 'quiet') source.playbackRate.value = 1.24;
    source.connect(gain).connect(effectGain);
    source.addEventListener('ended', () => {
      if (activeWindCue?.source === source) activeWindCue = undefined;
      source.disconnect();
      gain.disconnect();
    }, { once: true });
    source.start(0, offset);
    activeWindCue = { source, gain };
  };
  if (windBuffers[cue.asset]) start(windBuffers[cue.asset]);
  else void loadingWindCues[cue.asset]?.then(start);
}

function startPondAudio() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context || state.muted) return false;
  try {
    audioContext ??= new Context();
    if (audioContext.state !== 'running') void audioContext.resume().catch(() => {});
    if (!effectGain) {
      effectGain = audioContext.createGain();
      effectGain.connect(audioContext.destination);
    }
    prepareWindCues();
    if (pondGain) return true;

    const duration = 10;
    const sampleRate = 16000;
    const buffer = audioContext.createBuffer(1, sampleRate * duration, sampleRate);
    const samples = buffer.getChannelData(0);
    const envelope = new Float32Array(1001);
    for (let i = 0; i < envelope.length; i++) {
      const time = i / 100;
      envelope[i] = .32 + .1 * Math.sin(2 * Math.PI * time / 5) + .078 * Math.sin(2 * Math.PI * time / 2);
    }
    const samplesPerPoint = sampleRate / 100;
    for (let i = 0; i < samples.length; i++) {
      const point = Math.floor(i / samplesPerPoint);
      const fraction = (i % samplesPerPoint) / samplesPerPoint;
      const swell = envelope[point] + fraction * (envelope[point + 1] - envelope[point]);
      samples[i] = (Math.random() * 2 - 1) * swell;
    }

    const noise = audioContext.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const waterTone = audioContext.createBiquadFilter();
    waterTone.type = 'bandpass';
    waterTone.frequency.value = 560;
    waterTone.Q.value = .48;
    pondGain = audioContext.createGain();
    pondGain.gain.value = 0;
    pondGain.gain.setTargetAtTime(.055, audioContext.currentTime, .34);
    noise.connect(waterTone).connect(pondGain).connect(audioContext.destination);
    noise.start();
    return true;
  } catch {
    return false;
  }
}

function play(notes) {
  if (!startPondAudio()) return;
  try {
    for (const [frequency, end, offset, duration] of notes) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const now = audioContext.currentTime + offset;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, now);
      oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.083, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      oscillator.connect(gain).connect(effectGain);
      oscillator.start(now);
      oscillator.stop(now + duration);
    }
  } catch {
    // Audio is optional for the game loop.
  }
}

function showPondResult(phase) {
  const ink = phase === 'lost' && lossStyle === 'ink';
  if ((!ink && phase !== 'won') || reducedMotion.matches) return;
  pond.dispatchEvent(new CustomEvent('pond-round-result', {
    detail: { kind: ink ? 'ink' : 'gold' },
  }));
}

function finish(automatic) {
  const amount = payout(state.round);
  state.balance += amount;
  state.phase = 'won';
  status.textContent = (automatic ? 'All seven petals! ' : '') + 'You won ' + credits(amount) + ' credits.';
  playRoundSound('won', [[440, 460, 0, 0.22], [587, 610, 0.07, 0.23], [784, 810, 0.15, 0.31]]);
}

function focusNext(index) {
  for (let offset = 1; offset <= petals.length; offset++) {
    const petal = petals[(index + offset) % petals.length];
    if (!petal.disabled) {
      petal.focus();
      return;
    }
  }
}

function pluck(index, event) {
  const keyboard = event.detail === 0;
  const { round, phase } = state;
  if (phase !== 'playing' || round.safe.has(index)) return;

  state.hasPickedPetal = true;
  const trap = index === round.trap;
  if (trap) {
    if (lossStyle === 'wind' && !reducedMotion.matches) game.dispatchEvent(new Event('before-wind-loss'));
    if (lossStyle === 'ink' && !reducedMotion.matches) {
      const point = keyboard ? null : [event.clientX, event.clientY];
      game.dispatchEvent(new CustomEvent('before-ink-loss', { detail: { index, point } }));
    }
    if (lossStyle === 'quiet' && !reducedMotion.matches) {
      flowerFloat.style.setProperty('--quiet-start', getComputedStyle(flowerFloat).transform);
    }
    if (lossStyle === 'impact' && !reducedMotion.matches) {
      for (const petal of petals) {
        if (petal.classList.contains('torn')) continue;
        const art = petal.nextElementSibling;
        const pose = getComputedStyle(art);
        art.style.setProperty('--impact-start', pose.transform);
        art.style.setProperty('--impact-translate', pose.translate || 'none');
      }
      window.setTimeout(() => {
        if (state.phase === 'lost' && state.round === round) pond.dispatchEvent(new Event('pond-hit-stop'));
      }, 90);
    }
    state.phase = 'lost';
    status.textContent = 'Round lost. You lost ' + credits(round.stake) + ' credits.';
    if (lossStyle === 'ink') {
      playRoundSound(lossSound, []);
    } else if (reducedMotion.matches || (!windSceneReady && lossStyle !== 'quiet')) {
      playRoundSound('lost', [[204, 52, 0, 0.33], [392, 96, 0.035, 0.2]]);
    }
  } else {
    const art = petals[index].nextElementSibling;
    const pose = getComputedStyle(art);
    art.style.setProperty('--release-start', pose.transform);
    art.style.setProperty('--release-start-translate', pose.translate || 'none');
    round.safe.add(index);
    if (round.safe.size === safeCount) {
      finish(true);
    } else {
      const pitch = 430 * 1.12 ** round.safe.size;
      play([[pitch, pitch * 1.3, 0, 0.17]]);
      status.textContent = 'Pluck another petal or cash out';
    }
    if (!reducedMotion.matches) pulse(multiplier, [{ offset: .4, transform: 'scale(1.09)' }], 360);
  }

  render();
  if (!trap) showSafePick(index);
  if (keyboard) {
    if (state.phase === 'playing') focusNext(index);
    else action.focus();
  }
}

action.addEventListener('click', async event => {
  if (state.phase === 'opening') return;
  if (state.phase === 'lost') stopWindCue(.08);
  if (state.phase === 'lost' && lossStyle === 'ink') stopRoundSound();
  if (state.phase === 'playing') {
    if (state.round.safe.size === 0) return;
    finish(false);
  } else if (state.balance < unit) {
    state.balance = openingBalance;
    state.round = null;
    state.phase = 'ready';
    status.textContent = 'Demo credits refilled';
  } else {
    if (stake() > state.balance) return;
    const openBud = state.phase === 'ready' && !reducedMotion.matches;
    rewardParticles.replaceChildren();
    pressWakes.replaceChildren();
    state.balance -= stake();
    const trap = crypto.getRandomValues(new Uint8Array(1))[0] % petals.length;
    state.round = { stake: stake(), trap, safe: new Set() };
    play([[290, 480, 0, 0.2]]);
    if (openBud) {
      state.phase = 'opening';
      status.textContent = 'The flower is opening…';
      render();
      const unfolding = petals.flatMap(petal => petal.nextElementSibling.getAnimations())
        .filter(animation => animation.animationName === 'unfold-outer-petal');
      await Promise.allSettled(unfolding.map(animation => animation.finished));
    }
    state.phase = 'playing';
    status.textContent = 'Choose an outer petal';
  }
  render();
  if (event.detail === 0 && state.phase === 'playing') focusNext(-1);
});

function changeStake(step) {
  if (state.phase === 'playing' || state.phase === 'opening') return;
  state.stakeIndex = Math.max(0, Math.min(stakes.length - 1, state.stakeIndex + step));
  if (state.balance >= unit) {
    if (stake() > state.balance) status.textContent = 'Lower your stake to start a round';
    else status.textContent = 'Choose a stake and press Play';
  }
  render();
}

async function showLoadingScreen(inkReady) {
  const screen = byId('loading-screen');
  const logo = byId('loading-logo');
  const track = byId('loading-progress');
  const started = performance.now();
  let pondReadyAt = started;
  let completed = 0;
  let loading = true;
  let deadline;
  const pond = byId('pond-photo');
  const flower = new Image();
  flower.src = flowerArtwork;
  const assets = [
    logo.decode(),
    byId('loading-studio').decode(),
    pond.decode().then(() => {
      if (!loading) return;
      screen.classList.add('pond-ready');
      pondReadyAt = performance.now();
    }),
    flower.decode(),
    coinIcon.decode(),
  ];
  if (inkReady) assets.push(inkReady);
  const setProgress = progress => {
    track.style.setProperty('--load-progress', progress);
    track.setAttribute('aria-valuenow', Math.round(progress * 100));
  };
  const ready = Promise.allSettled(assets.map(asset => asset.finally(() => {
    if (loading) setProgress(++completed / assets.length);
  })));
  // A stalled image should never leave the controls behind the splash screen.
  await Promise.race([ready, new Promise(resolve => { deadline = setTimeout(resolve, 8000); })]);
  clearTimeout(deadline);
  loading = false;
  setProgress(1);

  if (!reducedMotion.matches && !document.hidden) {
    const delay = Math.max(started + 420, pondReadyAt + 140) - performance.now();
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
  }

  const from = logo.getBoundingClientRect();
  const to = byId('hud-logo').getBoundingClientRect();
  if (!reducedMotion.matches && !document.hidden && logo.naturalWidth && from.width && to.width) {
    game.dataset.boot = 'entering';
    screen.classList.add('leaving');
    const flight = logo.animate([
      { transform: 'none' },
      { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width})` },
    ], { duration: 450, easing: 'cubic-bezier(.38, 0, .18, 1)', fill: 'forwards' });
    const cancelFlight = () => flight.cancel();
    window.addEventListener('resize', cancelFlight);
    document.addEventListener('visibilitychange', cancelFlight);
    reducedMotion.addEventListener('change', cancelFlight);
    await flight.finished.catch(() => {});
    window.removeEventListener('resize', cancelFlight);
    document.removeEventListener('visibilitychange', cancelFlight);
    reducedMotion.removeEventListener('change', cancelFlight);
  }
  screen.hidden = true;
  delete game.dataset.boot;
  game.inert = false;
}

minusStake.addEventListener('click', () => changeStake(-1));
plusStake.addEventListener('click', () => changeStake(1));
byId('help').addEventListener('click', () => byId('rules').showModal());
sound.addEventListener('click', () => {
  state.muted = !state.muted;
  sound.setAttribute('aria-pressed', state.muted);
  if (pondGain) pondGain.gain.setTargetAtTime(state.muted ? 0 : .055, audioContext.currentTime, .12);
  if (effectGain) effectGain.gain.value = state.muted ? 0 : 1;
  if (state.muted) {
    stopRoundSound();
    stopWindCue();
  }
  if (!state.muted) play([[420, 510, 0, 0.12]]);
});
document.addEventListener('click', startPondAudio, { once: true });
document.addEventListener('visibilitychange', () => {
  if (!audioContext) return;
  if (document.hidden) void audioContext.suspend().catch(() => {});
  else if (!state.muted) void audioContext.resume().catch(() => {});
});
if (lossStyle === 'quiet') {
  game.addEventListener('animationstart', event => {
    if (event.animationName === 'quiet-water-veil') playWindStage('sinking');
  });
}
render();
const inkReady = lossStyle === 'ink' && !reducedMotion.matches
  ? import('./flower-ink.mjs?v=shared-motion').then(({ mountInkLoss }) => mountInkLoss({
    game, petals, directions, petalGeometry, flowerFrame, flowerCenter, flowerArtwork, heartScale, reducedMotion,
  })).catch(error => {
    console.warn('Ink animation unavailable.', error);
  })
  : null;
if (lossStyle === 'wind') {
  void import('./flower-wind.mjs?v=wind-loss-audio').then(({ mountWindLoss }) => mountWindLoss({
    game, pond, petals, directions, flowerFrame, flowerArtwork, reducedMotion,
    onStage: stage => { if (windSceneReady) playWindStage(stage); },
  })).then(() => { windSceneReady = true; }).catch(() => {
    // The flower still sinks if the skeletal renderer fails to start.
  });
}
if (lossStyle === 'toad' && gameOptions.get('toad') === '3d' && !reducedMotion.matches) {
  void import('./toad-3d.mjs?v=toad-vine').then(({ mountToad3D }) => mountToad3D(game)).catch(() => {
    // The existing toad sprite still handles the loss scene if 3D can't start.
  });
}
void showLoadingScreen(inkReady).then(() => {
  void import('./pond-motion.mjs?v=sharp-pond-leaves').then(({ mountPondMotion }) => {
    mountPondMotion(pond, {
      waterMode: gameOptions.get('water') || 'ocean',
      getResultBounds: () => flower.getBoundingClientRect(),
    });
    showPondResult(state.phase);
  }).catch(() => {
    // The pond image stays visible if the optional renderer fails.
  });
  const flowerMode = gameOptions.get('flower');
  if (reducedMotion.matches || flowerMode !== '3d') return;
  void import('./flower-3d.mjs?v=compact-center-2').then(({ mountFlower3D }) => mountFlower3D({
    game, petals, reflections, petalGeometry, flowerFrame, flowerCenter, flowerArtwork, heartScale, reducedMotion,
  })).catch(() => {
    // The vector flower remains visible if Pixi3D cannot start.
  });
});
