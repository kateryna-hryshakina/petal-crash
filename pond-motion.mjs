import { createBoneRig, loadDragonBones } from './dragonbones-rig.mjs?v=ink-slots';

const frameRate = 30;
const renderRate = 24;
const waterPixelBudget = 270000;
const displayPixelBudget = 1920 * 1080;
const cycleSeconds = 16;
const gustLength = 2.95;
const victoryLength = 3.7;
const gustEase = value => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

// Footprints and pivots are normalized to each pond image. Travel is in source pixels.
// Move the complete leaf and its contact shadow, then blend into the neighbouring water.
const landscapeRegions = [
  { name: 'padUpperLeft', area: [.0088, .278, .0978, .1518], pivot: [.011, .2751], travel: [7, 5], rock: 1.45, lag: .02 },
  { name: 'padSmallLeft', area: [.086, .590, .065, .084], travel: [8.5, 6.8], rock: 2.55, lag: .035 },
  { name: 'padLowerLeft', area: [.0109, .9394, .1205, .1635], pivot: [.0204, .9328], travel: [6.5, 4.8], rock: 1.4, lag: .08 },
  { name: 'padUpperRight', area: [.9415, .266, .0821, .1125], travel: [7.6, 5.6], rock: 1.75, lag: .055 },
  { name: 'padLowerRight', area: [.9942, .843, .1282, .1814], travel: [6.3, 5], rock: 1.35, lag: .10 },
  { name: 'waterWest', area: [.32, .29, .29, .32], travel: [2.8, 2.1], water: true },
  { name: 'waterEast', area: [.69, .45, .31, .39], travel: [2.5, 2.6], water: true },
  { name: 'waterSouth', area: [.47, .80, .37, .32], travel: [2.3, 1.9], water: true },
];
const portraitAreas = [
  [.0161, .170, .1715, .092], [.153, .502, .0909, .0408], [.0197, .9642, .211, .0993],
  [.8971, .162, .1443, .0681], [.9921, .905, .2239, .1102],
  [.32, .29, .29, .32], [.69, .45, .31, .39], [.47, .80, .37, .32],
];
const portraitRegions = landscapeRegions.map((region, index) => ({
  ...region, pivot: undefined, area: portraitAreas[index], travel: region.travel.map(distance => distance * .67),
}));

export function createPondRig(db, regions = landscapeRegions) {
  const keyCount = 48;
  const duration = cycleSeconds * frameRate;
  const rig = createBoneRig(db, {
    name: 'Petal Crash pond',
    version: '5.6',
    compatibleVersion: '5.6',
    frameRate,
    armature: [{
      name: 'Pond', type: 'Armature',
      bone: [{ name: 'root' }, ...regions.map(({ name }) => ({ name, parent: 'root' }))],
      slot: [], skin: [],
      animation: [{
        name: 'Drift', duration, playTimes: 0,
        bone: regions.map(({ name, area, travel, rock = 0, lag = 0 }, index) => ({
          name,
          frame: Array.from({ length: keyCount }, (_, key) => {
            const t = key / keyCount - lag;
            const swell = Math.PI * 2 * (2 * t - .77 * area[0] - .31 * area[1]);
            const ripple = Math.PI * 2 * (3 * t + .45 * area[0] - .58 * area[1]);
            const drift = rock ? .60 : 1;
            const x = drift * travel[0] * (.76 * Math.sin(swell) + .24 * Math.sin(ripple));
            const y = drift * travel[1] * (.69 * Math.cos(swell + .22) + .31 * Math.sin(ripple - .7));
            const tilt = .72 * Math.sin(swell + .73) + .28 * Math.cos(ripple);
            const rotate = drift * rock * tilt * (index % 2 ? -1 : 1);
            return { duration: duration / keyCount, tweenEasing: 0, transform: {
              x, y, rotate, scX: 1 + .002 * drift * rock * tilt, scY: 1 - .004 * drift * rock * tilt,
            } };
          }),
        })),
      }],
    }],
  }, 'Pond');
  const { armature } = rig;
  const bones = regions.map(({ name }) => armature.getBone(name));
  const travel = new Float32Array(bones.length * 2);
  const affine = new Float32Array(bones.length * 4);
  const pose = { travel, affine };
  armature.animation.play('Drift', 0);
  armature.advanceTime(0);

  return {
    advance(seconds) {
      rig.advance(seconds);
      for (const [index, bone] of bones.entries()) {
        const { a, b, c, d, tx, ty } = bone.globalTransformMatrix;
        travel[2 * index] = tx;
        travel[2 * index + 1] = ty;
        affine[4 * index] = a - 1;
        affine[4 * index + 1] = b;
        affine[4 * index + 2] = c;
        affine[4 * index + 3] = d - 1;
      }
      return pose;
    },
    dispose: rig.dispose,
  };
}

// The layered caustics and depth-weighted refraction follow the Three.js
// Backdrop Water example (MIT); the pond artwork stands in for its scene buffer.
const backdropVertex = `
  varying mediump vec2 vRefraction;
  varying mediump vec2 vBackdrop;

  vec2 cellPoint(vec2 id) {
    vec3 seed = fract(vec3(id.xyx) * vec3(.1031, .1030, .0973));
    seed += dot(seed, seed.yzx + 33.33);
    return .15 + .7 * fract((seed.xx + seed.yz) * seed.zy);
  }

  vec2 cellPattern(vec2 p) {
    vec2 id = floor(p);
    vec2 local = fract(p);
    float first = 4.0;
    float second = 4.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 offset = vec2(float(x), float(y));
        vec2 delta = offset + cellPoint(id + offset) - local;
        float distanceSq = dot(delta, delta);
        second = min(second, max(first, distanceSq));
        first = min(first, distanceSq);
      }
    }
    return vec2(sqrt(first), sqrt(second) - sqrt(first));
  }

  void shadeBackdrop(vec2 uv, float water) {
    vec2 p = uv * vec2(1.5, 1.0);
    float t = uSurfaceTime;
    vec2 wide = cellPattern(p * 5.3 + vec2(.48 * sin(t * .48), .65 * cos(t * .37)));
    vec2 fine = cellPattern(p.yx * 10.6 + vec2(.63 * cos(t * .42), .72 * sin(t * .52)));
    float depth = smoothstep(.04, .35, min(uv.x, 1.0 - uv.x))
      * smoothstep(.03, .19, min(uv.y, 1.0 - uv.y));
    float interference = wide.x * fine.x;
    vRefraction = vec2(fine.x - wide.x, interference - .19) * vec2(.009, .031) * depth;
    float lines = 1.0 - smoothstep(.035, .23, fine.y);
    vBackdrop = vec2(water * depth, lines * smoothstep(.13, .60, wide.x));
  }
`;

const backdropFragment = `
  varying vec2 vRefraction;
  varying vec2 vBackdrop;

  vec3 applyBackdrop(vec3 source, vec2 uv) {
    vec3 refracted = texture2D(uPond, uv + vRefraction).rgb;
    float water = vBackdrop.x * (1.0 - max(foliage(source), foliage(refracted)));
    vec3 filtered = refracted * vec3(.93, 1.01, 1.055);
    float existingLight = smoothstep(.07, .39, source.g);
    filtered += vec3(.024, .067, .057) * vBackdrop.y * (.35 + .65 * existingLight);
    return mix(source, filtered, water);
  }
`;

// Adapted from the Ocean demo's layered surface normals and specular reflection.
// Analytic waves replace its normal-map texture; the original illustration stays in place.
const oceanVertex = `
  varying mediump vec2 vOceanSlope;
  varying mediump float vOceanWater;

  void shadeOcean(vec2 uv, float water) {
    vec2 p = uv * vec2(1.5, 1.0);
    float t = uSurfaceTime;
    float swell = .38 * sin(dot(p, vec2(-4.5, 7.8)) + t * .57);
    vec2 slope = vec2(.23, .10) * cos(dot(p, vec2(13.8, 5.9)) - 1.12 * t + swell);
    slope += vec2(-.12, .21) * cos(dot(p, vec2(-8.2, 16.4)) + .92 * t);
    slope += vec2(.093, -.12) * cos(dot(p, vec2(25.2, -28.6)) - 1.73 * t - swell);
    slope += vec2(.044, .055) * cos(dot(p, vec2(39.5, 41.0)) + 2.36 * t + swell);
    vOceanSlope = slope;
    vec2 edge = min(uv, 1.0 - uv);
    vOceanWater = water * smoothstep(.025, .16, edge.x) * smoothstep(.02, .12, edge.y);
  }
`;

const oceanFragment = `
  varying vec2 vOceanSlope;
  varying float vOceanWater;

  vec3 applyOcean(vec3 source, vec2 uv) {
    vec3 displaced = texture2D(uPond, uv + vOceanSlope * vec2(.012, .018)).rgb;
    float water = vOceanWater * (1.0 - max(foliage(source), foliage(displaced)));
    vec3 normal = normalize(vec3(vOceanSlope, 1.0));
    vec3 halfSun = normalize(vec3(-.23, .19, 1.0));
    float gloss = pow(max(dot(normal, halfSun), 0.0), 48.0);
    float towardViewer = 1.0 - normal.z;
    float fresnel = .02 + .98 * pow(towardViewer, 5.0);
    float lightPath = 1.0 - smoothstep(.0, .46, abs(uv.x - .35 - .23 * uv.y));
    float shine = gloss * (.28 + .72 * lightPath);
    vec3 reflected = displaced + vec3(.070, .128, .108) * shine
      + vec3(.07, .20, .19) * fresnel;
    return mix(source, reflected, water);
  }
`;

const vertexSource = (useWaves, surface, regions) => `
  attribute vec2 aUV;
  uniform vec2 uBone[${regions.length}];
  uniform vec4 uPadAffine[${regions.filter(region => !region.water).length}];
  uniform vec2 uArtworkSize;
  uniform vec4 uFrame;
  uniform vec4 uGust;
  varying mediump vec2 vUV;
  varying mediump float vShimmer;
  varying mediump vec2 vGustSlope;
  varying mediump float vOpenWater;
  ${surface ? 'uniform float uSurfaceTime;' : ''}
  ${surface === 'backdrop' ? backdropVertex : ''}
  ${surface === 'ocean' ? oceanVertex : ''}
  ${useWaves ? `
    uniform sampler2D uHeight;
    uniform vec2 uWaterCell;
    varying mediump vec2 vSlope;
  ` : ''}

  float influence(vec2 center, vec2 radius, float inner) {
    return 1.0 - smoothstep(inner, 1.34, length((aUV - center) / radius));
  }

  void main() {
    vec2 pads = vec2(0.0);
    vec2 water = vec2(0.0);
    float padWeight = 0.0;
    float shimmer = 0.0;
    ${regions.map(({ area, pivot = area.slice(0, 2), water }, index) => {
      const weight = `weight${index}`;
      const influence = `float ${weight} = influence(vec2(${area.slice(0, 2).join(', ')}), vec2(${area.slice(2).join(', ')}), ${water ? '.76' : '1.02'});`;
      return water
        ? `${influence}
           water += ${weight} * uBone[${index}];
           shimmer += ${weight} * uBone[${index}].y;`
        : `${influence}
           vec2 local${index} = (aUV - vec2(${pivot.join(', ')})) * uArtworkSize;
           vec4 rock${index} = uPadAffine[${index}];
           pads += ${weight} * (uBone[${index}] + mat2(rock${index}) * local${index});
           padWeight += ${weight};`;
    }).join('\n')}
    float waterWeight = 1.0 - clamp(padWeight, 0.0, 1.0);
    vec2 edges = min(aUV, 1.0 - aUV);
    vec2 pinned = smoothstep(vec2(0.0), vec2(.012), edges);
    vec2 delta = (pads / max(1.0, padWeight) + water * waterWeight) * pinned;
    vec2 screen = (aUV + delta / uArtworkSize) * uFrame.zw + uFrame.xy;
    gl_Position = vec4(screen.x * 2.0 - 1.0, 1.0 - screen.y * 2.0, 0.0, 1.0);
    vUV = aUV;
    vShimmer = shimmer * waterWeight;
    vOpenWater = waterWeight;
    vGustSlope = vec2(0.0);
    if (uGust.w > 0.0) {
      vec2 gustDelta = (aUV - uGust.xy) * vec2(1.25, 1.0) - vec2(.12, -.028) * uGust.z;
      float distanceToGust = length(gustDelta);
      float crest = distanceToGust - .27 * uGust.z;
      float wave = sin(crest * 48.0 + 1.25 * sin(gustDelta.y * 14.0))
        * exp(-175.0 * crest * crest) * uGust.w;
      vGustSlope = gustDelta / max(.065, distanceToGust) * wave * waterWeight * pinned.x * pinned.y;
    }
    ${surface === 'backdrop' ? 'shadeBackdrop(aUV, waterWeight);' : ''}
    ${surface === 'ocean' ? 'shadeOcean(aUV, waterWeight);' : ''}
    ${useWaves ? `
      vec2 dx = vec2(uWaterCell.x, 0.0);
      vec2 dy = vec2(0.0, uWaterCell.y);
      vSlope = vec2(
        texture2D(uHeight, aUV + dx).r - texture2D(uHeight, aUV - dx).r,
        texture2D(uHeight, aUV + dy).r - texture2D(uHeight, aUV - dy).r
      ) * waterWeight * pinned.x * pinned.y;
    ` : ''}
  }
`;

const fragmentSource = (useWaves, surface) => `
  precision mediump float;
  uniform sampler2D uPond;
  uniform sampler2D uRenderedWater;
  uniform vec2 uOutputSize;
  uniform bool uResolveDetail;
  uniform vec4 uRoundWater;
  uniform vec2 uResultScale;
  varying vec2 vUV;
  varying float vShimmer;
  varying vec2 vGustSlope;
  varying float vOpenWater;
  float foliage(vec3 rgb) { return smoothstep(.08, .23, rgb.g - rgb.b); }
  ${surface === 'backdrop' ? backdropFragment : ''}
  ${surface === 'ocean' ? oceanFragment : ''}
  ${useWaves ? 'varying vec2 vSlope;' : ''}

  void main() {
    if (uResolveDetail) {
      vec3 water = texture2D(uRenderedWater, gl_FragCoord.xy / uOutputSize).rgb;
      float detail = 1.0 - smoothstep(.13, .82, vOpenWater);
      if (detail > .0) {
        vec3 leaf = texture2D(uPond, vUV).rgb;
        water = mix(water, leaf, detail);
      }
      gl_FragColor = vec4(water, 1.0);
      return;
    }
    vec2 uv = vUV + .0032 * vGustSlope;
    ${useWaves ? 'uv -= clamp(vSlope, -.22, .22) * .015;' : ''}
    vec3 color = texture2D(uPond, uv).rgb;
    ${surface === 'backdrop' ? 'color = applyBackdrop(color, uv);' : ''}
    ${surface === 'ocean' ? 'color = applyOcean(color, uv);' : ''}
    float caustics = smoothstep(.15, .56, max(color.g, color.b));
    color *= 1.0 + .024 * caustics * vShimmer;
    color += vec3(.018, .042, .036) * dot(vGustSlope, vec2(.44, -.75)) * (.35 + .65 * caustics);
    if (uRoundWater.w != 0.0 && vOpenWater > .04) {
      vec2 offset = (vUV - uRoundWater.xy) * uResultScale;
      float age = uRoundWater.z;
      float strength = abs(uRoundWater.w);
      float water = smoothstep(.04, .92, vOpenWater) * (1.0 - foliage(color));
      float reflectionDistance = length((offset - vec2(0.0, .08)) * vec2(.91, 1.34));
      float pool = smoothstep(.08, .22, reflectionDistance) * (1.0 - smoothstep(.40, .83, reflectionDistance));
      float lowerLight = .67 + .33 * smoothstep(-.17, .22, offset.y);
      float surfacePhase = offset.y * 175.0 + offset.x * 17.0 + 2.2 * sin(offset.x * 29.0 + offset.y * 21.0 + age)
        + .8 * sin(offset.x * 55.0 - offset.y * 8.0 - age * 2.0);
      float crossPhase = offset.y * 158.0 - offset.x * 28.0 + 1.6 * sin(offset.y * 35.0 + offset.x * 19.0 - age);
      float sheen = pow(.5 + .5 * sin(surfacePhase), 14.0);
      float crossSheen = pow(.5 + .5 * cos(crossPhase), 13.0);
      float breaks = smoothstep(.22, .82, .5 + .5 * cos(offset.x * 45.0 + offset.y * 32.0 + 1.9 * sin(offset.y * 17.0 + age)));
      float seams = sheen * breaks + .68 * crossSheen * (1.0 - .58 * breaks);
      float crossings = pow(sheen * crossSheen, .72);
      float reflectedLight = smoothstep(.22, .54, max(color.g, color.b));
      bool ink = uRoundWater.w < 0.0;
      vec3 reflection = ink ? vec3(.48, .16, .69) : vec3(1.0, .62, .13);
      vec3 crossingLight = ink ? vec3(.62, .31, .79) : vec3(1.0, .81, .39);
      vec3 surfaceTint = ink ? vec3(1.0, .94, 1.0) : vec3(1.0, .88, .52);
      float reflectionPool = water * pool * lowerLight * strength;
      vec3 litWater = color * surfaceTint + reflection * (.72 * reflectedLight);
      color = mix(color, litWater, .87 * reflectionPool * reflectedLight);
      color += reflection * reflectionPool * (.026 + .37 * reflectedLight + seams * (.29 + .37 * reflectedLight));
      color += crossingLight * reflectionPool * crossings * (.68 + .34 * reflectedLight);
      if (age < ${victoryLength}) {
        float angle = atan(offset.y + .0001, offset.x + .0001);
        float distance = length(offset);
        float front = distance - (.17 + .168 * age) + .013 * sin(angle * 7.0 + age * 2.3)
          + .006 * sin(angle * 17.0 - age * 3.1);
        float follow = front + .137;
        float crests = exp(-23500.0 * front * front) + .57 * exp(-29200.0 * follow * follow);
        float halos = exp(-950.0 * front * front) + .46 * exp(-1430.0 * follow * follow);
        float swell = exp(-95.0 * front * front) * smoothstep(.08, .31, distance);
        float glints = pow(.5 + .5 * cos(angle * 13.0 + sin(angle * 5.0 + age) * 2.1 - age * 4.2), 4.0);
        float openings = .29 + .71 * smoothstep(-.52, .83, sin(angle * 4.0 - age * 1.05));
        float wave = 1.0 - smoothstep(1.72, ${victoryLength}, age);
        color += reflection * water * strength * openings * wave
          * (crests * (.21 + .79 * glints + .32 * caustics)
            + halos * (.037 + .15 * glints) + swell * (.016 + .077 * caustics));
      }
    }
    ${useWaves ? `
      vec3 normal = normalize(vec3(clamp(vSlope, -.4, .4) * 5.0, 1.0));
      vec3 light = normalize(vec3(.43, -.44, .79));
      float reflection = pow(max(dot(normal, light), 0.0), 18.0) - pow(light.z, 18.0);
      color += vec3(.076, .169, .148) * reflection;
    ` : ''}
    gl_FragColor = vec4(color, 1.0);
  }
`;

function pondMesh(useWaves) {
  const columns = useWaves ? 72 : 48;
  const rows = useWaves ? 48 : 32;
  const points = [];
  const triangles = [];
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= columns; x++) {
      points.push(x / columns, y / rows);
      if (x === columns || y === rows) continue;
      const top = y * (columns + 1) + x;
      const bottom = top + columns + 1;
      triangles.push(top, bottom, top + 1, top + 1, bottom, bottom + 1);
    }
  }
  return { points: new Float32Array(points), triangles: new Uint16Array(triangles) };
}

function linkProgram(gl, vertexSource, fragmentSource) {
  const vertex = gl.createShader(gl.VERTEX_SHADER);
  const fragment = gl.createShader(gl.FRAGMENT_SHADER);
  const program = gl.createProgram();
  try {
    for (const [shader, source] of [[vertex, vertexSource], [fragment, fragmentSource]]) {
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
  }
}

function createRenderer(canvas, image, waveFactory, surface, regions, getResultBounds) {
  const gl = canvas.getContext('webgl', {
    alpha: false, antialias: false, depth: false, powerPreference: 'low-power',
  });
  if (!gl) return null;

  let waves;
  let program;
  const uvBuffer = gl.createBuffer();
  const indexBuffer = gl.createBuffer();
  const texture = gl.createTexture();
  const waterTexture = gl.createTexture();
  const waterFramebuffer = gl.createFramebuffer();
  function dispose() {
    waves?.dispose();
    if (program) gl.deleteProgram(program);
    gl.deleteBuffer(uvBuffer);
    gl.deleteBuffer(indexBuffer);
    gl.deleteTexture(texture);
    gl.deleteTexture(waterTexture);
    gl.deleteFramebuffer(waterFramebuffer);
  }
  try {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    if (gl.getError() !== gl.NO_ERROR) throw Error('Pond texture upload failed.');
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, waterTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.activeTexture(gl.TEXTURE0);
    waves = waveFactory?.(gl, linkProgram);
    try {
      program = linkProgram(gl, vertexSource(Boolean(waves), surface, regions), fragmentSource(Boolean(waves), surface));
    } catch (error) {
      if (!waves && !surface) throw error;
      waves?.dispose();
      waves = null;
      surface = null;
      program = linkProgram(gl, vertexSource(false, null, regions), fragmentSource(false, null));
    }
    gl.useProgram(program);
    const mesh = pondMesh(Boolean(waves));
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.points, gl.STATIC_DRAW);
    const uvLocation = gl.getAttribLocation(program, 'aUV');
    gl.enableVertexAttribArray(uvLocation);
    gl.vertexAttribPointer(uvLocation, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.triangles, gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (waves) {
      gl.uniform1i(gl.getUniformLocation(program, 'uHeight'), 1);
      waves.setCellSize(gl.getUniformLocation(program, 'uWaterCell'));
    }
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    gl.uniform2f(gl.getUniformLocation(program, 'uArtworkSize'), width, height);
    const frame = gl.getUniformLocation(program, 'uFrame');
    const bones = gl.getUniformLocation(program, 'uBone[0]');
    const padAffine = gl.getUniformLocation(program, 'uPadAffine[0]');
    const gustUniform = gl.getUniformLocation(program, 'uGust');
    const roundWaterUniform = gl.getUniformLocation(program, 'uRoundWater');
    const resultScaleUniform = gl.getUniformLocation(program, 'uResultScale');
    const outputSizeUniform = gl.getUniformLocation(program, 'uOutputSize');
    const resolveDetailUniform = gl.getUniformLocation(program, 'uResolveDetail');
    gl.uniform1i(gl.getUniformLocation(program, 'uRenderedWater'), 2);
    const displacedPose = new Float32Array(regions.length * 2);
    const padCount = regions.filter(region => !region.water).length;
    const rockedPose = new Float32Array(padCount * 4);
    const disturbances = [];
    const surfaceTime = surface ? gl.getUniformLocation(program, 'uSurfaceTime') : null;
    let seconds = 0;
    let artwork;
    let gust;
    let roundWater;
    let waterWidth = 0;
    let waterHeight = 0;
    let usesDetailPass = false;
    function resizeWater(width, height) {
      if (width === waterWidth && height === waterHeight) return;
      waterWidth = width;
      waterHeight = height;
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, waterTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, waterFramebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, waterTexture, 0);
      usesDetailPass = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE0);
    }
    function positionResult() {
      if (!roundWater || !artwork) return;
      const { left, top, width, height } = getResultBounds();
      roundWater.x = (left + width / 2 - artwork.left) / artwork.width;
      roundWater.y = (top + height / 2 - artwork.top) / artwork.height;
      // The reflection has the same proportions relative to the flower in both pond images.
      const diameter = 2 * Math.max(1, width);
      gl.uniform2f(resultScaleUniform, artwork.width / diameter, artwork.height / diameter);
    }

    function wake(x, y, strength, isGust = false) {
      if (!artwork) return;
      const origin = { x: (x - artwork.left) / artwork.width, y: (y - artwork.top) / artwork.height, age: 0, isGust };
      const arrivals = regions.slice(0, padCount).map(({ area, rock }, index) => {
        const dx = (area[0] - origin.x) * 1.25;
        const dy = area[1] - origin.y;
        const distance = Math.hypot(dx, dy);
        const rate = isGust ? .29 + .11 * Math.sign(dx) : .54;
        return { delay: distance / rate, dx: dx / Math.max(.06, distance), dy: dy / Math.max(.06, distance),
          gain: strength / (1 + 1.5 * distance), turn: rock * .008 * (index % 2 ? -1 : 1) };
      });
      disturbances.push({ origin, arrivals, duration: Math.max(...arrivals.map(({ delay }) => delay)) + 1.28 });
      if (disturbances.length > 5) disturbances.shift();
      return origin;
    }

    return {
      waterMode: waves ? 'gpgpu' : surface,
      resize() {
        const viewport = canvas.parentElement.getBoundingClientRect();
        if (!viewport.width || !viewport.height) return false;
        const picture = image.getBoundingClientRect();
        const cover = getComputedStyle(image).objectFit === 'cover';
        const scale = Math.max(picture.width / width, picture.height / height);
        const paintedWidth = cover ? width * scale : picture.width;
        const paintedHeight = cover ? height * scale : picture.height;
        const left = picture.left - viewport.left + (picture.width - paintedWidth) / 2;
        const top = picture.top - viewport.top + (picture.height - paintedHeight) / 2;
        artwork = {
          left: viewport.left + left,
          top: viewport.top + top,
          width: paintedWidth,
          height: paintedHeight,
        };
        const area = viewport.width * viewport.height;
        const displayRatio = Math.min(devicePixelRatio || 1, 1.25, Math.sqrt(displayPixelBudget / area));
        const waterRatio = Math.min(displayRatio, Math.sqrt(waterPixelBudget / area));
        const waterW = Math.max(1, Math.round(viewport.width * waterRatio));
        const waterH = Math.max(1, Math.round(viewport.height * waterRatio));
        resizeWater(waterW, waterH);
        const w = usesDetailPass ? Math.max(1, Math.round(viewport.width * displayRatio)) : waterW;
        const h = usesDetailPass ? Math.max(1, Math.round(viewport.height * displayRatio)) : waterH;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(outputSizeUniform, w, h);
        gl.uniform4f(frame, left / viewport.width, top / viewport.height,
          paintedWidth / viewport.width, paintedHeight / viewport.height);
        positionResult();
        return true;
      },
      disturb(x, y, strength) {
        const origin = wake(x, y, 3.6 * strength);
        if (origin && waves) waves.disturb(origin.x, origin.y, strength);
      },
      gust(x, y) {
        gust = wake(x, y, 12, true);
      },
      settleGust() {
        disturbances.forEach(({ origin }) => {
          if (origin.isGust) origin.settlingAt = origin.age;
        });
      },
      showResult(kind) {
        roundWater = { x: 0, y: 0, age: 0, kind };
        positionResult();
      },
      clearResult() { roundWater = undefined; },
      draw(pose, elapsed = 0) {
        if (waves) {
          if (elapsed) waves.step();
          gl.useProgram(program);
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
          gl.enableVertexAttribArray(uvLocation);
          gl.vertexAttribPointer(uvLocation, 2, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          waves.bind();
        }
        if (surfaceTime) {
          seconds += elapsed;
          gl.uniform1f(surfaceTime, seconds);
        }
        if (gust) {
          const strength = gustEase(gust.age / .64) * (1 - gustEase((gust.age - .70) / (gustLength - .70)));
          gl.uniform4f(gustUniform, gust.x, gust.y, gust.age, strength);
          if (gust.age >= gustLength) gust = undefined;
        } else gl.uniform4f(gustUniform, 0, 0, 0, 0);
        if (roundWater) {
          roundWater.age += elapsed;
          if (roundWater.age >= victoryLength + Math.PI * 2) roundWater.age -= Math.PI * 2;
          const ink = roundWater.kind === 'ink';
          const age = ink ? Math.max(0, roundWater.age - .32) : roundWater.age;
          const strength = gustEase(age / (ink ? .73 : .39)) * (ink ? -1 : 1);
          gl.uniform4f(roundWaterUniform, roundWater.x, roundWater.y, age, strength);
        } else gl.uniform4f(roundWaterUniform, 0, 0, 0, 0);
        displacedPose.set(pose.travel);
        rockedPose.set(pose.affine.subarray(0, padCount * 4));
        for (let i = disturbances.length - 1; i >= 0; i--) {
          const { origin, arrivals, duration } = disturbances[i];
          origin.age += elapsed;
          const strength = origin.settlingAt === undefined ? 1 : 1 - gustEase((origin.age - origin.settlingAt) / .34);
          if (origin.age >= duration || strength === 0) {
            disturbances.splice(i, 1);
            continue;
          }
          arrivals.forEach(({ delay, dx, dy, gain, turn }, index) => {
            const time = origin.age - delay;
            if (time <= 0 || time >= 1.28) return;
            const wave = origin.isGust
              ? Math.sin(time * 5.2) * gustEase(time / .31) * (1 - gustEase((time - .57) / .71))
              : gustEase(time / .34) * (1 - gustEase((time - .34) / .94));
            const impulse = wave * gain * strength;
            displacedPose[2 * index] += dx * impulse;
            displacedPose[2 * index + 1] += (.62 * dy - .32) * impulse;
            rockedPose[4 * index + 1] += turn * impulse;
            rockedPose[4 * index + 2] -= turn * impulse;
          });
        }
        gl.uniform2fv(bones, displacedPose);
        gl.uniform4fv(padAffine, rockedPose);
        gl.uniform1i(resolveDetailUniform, 0);
        if (usesDetailPass) {
          // Draw the expensive water once, then restore leaf detail at display resolution.
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.bindFramebuffer(gl.FRAMEBUFFER, waterFramebuffer);
          gl.viewport(0, 0, waterWidth, waterHeight);
          gl.drawElements(gl.TRIANGLES, mesh.triangles.length, gl.UNSIGNED_SHORT, 0);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.bindTexture(gl.TEXTURE_2D, waterTexture);
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.uniform1i(resolveDetailUniform, 1);
          gl.activeTexture(gl.TEXTURE0);
        }
        gl.drawElements(gl.TRIANGLES, mesh.triangles.length, gl.UNSIGNED_SHORT, 0);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

export function mountPondMotion(pond, { waterMode, getResultBounds }) {
  const experimentalWaves = waterMode === 'gpgpu';
  const surface = ['backdrop', 'ocean'].includes(waterMode) ? waterMode : null;
  const canvas = pond.querySelector('canvas');
  const image = pond.querySelector('img');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const lifecycle = new AbortController();
  const options = { signal: lifecycle.signal };
  let rig;
  let dragonBones;
  let artworkSource;
  let activeRegions;
  let display;
  let frame = 0;
  let lastPaint = 0;
  let nextPaint = 0;
  let suspended = false;
  let contextLost = false;
  let unavailable = false;
  let loading;
  let waveFactory;
  let result;
  let hitStopUntil = 0;

  function stop() {
    cancelAnimationFrame(frame);
    frame = lastPaint = nextPaint = 0;
  }

  function showStill(useCss = false) {
    canvas.hidden = true;
    delete pond.dataset.water;
    delete pond.dataset.resultRenderer;
    if (useCss) pond.dataset.renderer = 'css';
    else delete pond.dataset.renderer;
  }

  function paint(now) {
    frame = requestAnimationFrame(paint);
    if (now < hitStopUntil) {
      lastPaint = nextPaint = now;
      return;
    }
    if (now + .5 < nextPaint) return;
    const interval = 1000 / (display.waterMode === 'gpgpu' ? frameRate : renderRate);
    const elapsed = lastPaint ? now - lastPaint : interval;
    nextPaint = Math.max(now, nextPaint ? nextPaint + interval : now + interval);
    lastPaint = now;
    const seconds = Math.min(elapsed, 80) / 1000;
    display.draw(rig.advance(seconds), seconds);
  }

  function resize() {
    if (!display || !rig || document.hidden || suspended || preference.matches) return;
    if (display.resize()) {
      display.draw(rig.advance(0));
      if (canvas.hidden) {
        canvas.hidden = false;
        // On context restore the transparent layer must be laid out before fading in.
        void canvas.offsetWidth;
      }
      pond.dataset.renderer = 'dragonbones';
      pond.dataset.resultRenderer = 'webgl';
      if (display.waterMode) pond.dataset.water = display.waterMode;
    }
  }

  function sync() {
    const paused = document.hidden || suspended || preference.matches;
    pond.dataset.motion = paused ? 'paused' : 'playing';
    if (paused || unavailable || contextLost) {
      stop();
      if (preference.matches) showStill();
      else if (unavailable || contextLost) showStill(true);
      return;
    }
    if (!dragonBones && !loading) {
      const waveModule = experimentalWaves ? import('./pond-waves.mjs?v=water-test').catch(() => null) : null;
      loading = Promise.all([loadDragonBones(), image.decode(), waveModule])
        .then(([db, , simulation]) => {
          if (lifecycle.signal.aborted) return;
          waveFactory = simulation?.createPondWaves;
          dragonBones = db;
          sync();
        }).catch(() => {
          unavailable = true;
          if (!lifecycle.signal.aborted) showStill(true);
        });
      return;
    }
    if (!dragonBones || frame || !image.complete || !image.naturalWidth) return;
    try {
      const source = image.currentSrc;
      if (!rig) {
        activeRegions = source.endsWith('/pond-portrait-small.webp') ? portraitRegions : landscapeRegions;
        rig = createPondRig(dragonBones, activeRegions);
      }
      const isNewDisplay = !display;
      display ??= createRenderer(canvas, image, waveFactory, surface, activeRegions, getResultBounds);
      if (!display) throw Error('WebGL is unavailable.');
      artworkSource = source;
      resize();
      if (isNewDisplay && result) display.showResult(result);
      frame = requestAnimationFrame(paint);
    } catch (error) {
      unavailable = true;
      showStill(true);
      console.warn('Pond animation unavailable.', error);
    }
  }

  const observer = new ResizeObserver(resize);
  observer.observe(pond);
  function resetArtwork() {
    if (!dragonBones || contextLost) return;
    stop();
    display?.dispose();
    rig?.dispose();
    display = rig = undefined;
    unavailable = false;
    showStill();
    sync();
  }
  image.addEventListener('load', () => {
    if (image.currentSrc !== artworkSource) resetArtwork();
  }, options);
  document.addEventListener('visibilitychange', sync, options);
  preference.addEventListener('change', sync, options);
  window.addEventListener('pageshow', () => {
    suspended = false;
    sync();
  }, options);
  window.addEventListener('pagehide', event => {
    if (event.persisted) {
      suspended = true;
      sync();
      return;
    }
    stop();
    observer.disconnect();
    display?.dispose();
    rig?.dispose();
    showStill();
    delete pond.dataset.motion;
    lifecycle.abort();
  }, options);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    contextLost = true;
    stop();
    showStill(true);
    display?.dispose();
    display = undefined;
  }, options);
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    resetArtwork();
  }, options);
  pond.addEventListener('pond-gust', ({ detail }) => {
    if (frame) display.gust(detail.x, detail.y);
  }, options);
  pond.addEventListener('pond-gust-settle', () => display?.settleGust(), options);
  pond.addEventListener('pond-hit-stop', () => { hitStopUntil = performance.now() + 100; }, options);
  pond.addEventListener('pond-round-result', ({ detail }) => {
    result = detail.kind;
    display?.showResult(result);
  }, options);
  pond.addEventListener('pond-round-clear', () => {
    result = undefined;
    display?.clearResult();
  }, options);
  pond.addEventListener('pond-impulse', ({ detail }) => {
    if (frame) display.disturb(detail.x, detail.y, .53);
  }, options);
  if (experimentalWaves) {
    const field = document.querySelector('.field');
    let lastImpulse = -Infinity;
    const disturbWater = event => {
      if (!event.isPrimary || !frame || display.waterMode !== 'gpgpu' || event.target.closest('.petal')) return;
      if (event.timeStamp - lastImpulse < 115) return;
      display.disturb(event.clientX, event.clientY, event.type === 'pointerdown' ? .52 : .28);
      lastImpulse = event.timeStamp;
    };
    field.addEventListener('pointerdown', event => {
      if (event.button === 0) disturbWater(event);
    }, options);
    field.addEventListener('pointermove', event => {
      if (event.buttons === 1) disturbWater(event);
    }, options);
  }
  sync();
}
