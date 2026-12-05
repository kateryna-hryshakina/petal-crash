// Height-field propagation adapted from three.js's webgl_gpgpu_water example.
// https://threejs.org/examples/webgl_gpgpu_water.html (MIT, see vendor/Three-LICENSE.txt)
const width = 96;
const height = 64;
const ambientSources = [[.32, .28], [.69, .51], [.52, .79], [.27, .65], [.67, .25]];

const vertex = `
  attribute vec2 aPosition;
  void main() {
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const fragment = `
  precision mediump float;
  uniform sampler2D uPrevious;
  uniform vec2 uGrid;
  uniform vec3 uRipple;
  uniform float uRadius;

  void main() {
    vec2 cell = 1.0 / uGrid;
    vec2 uv = gl_FragCoord.xy * cell;
    vec2 history = texture2D(uPrevious, uv).rg;
    float around =
      texture2D(uPrevious, uv - vec2(cell.x, 0.0)).r +
      texture2D(uPrevious, uv + vec2(cell.x, 0.0)).r +
      texture2D(uPrevious, uv - vec2(0.0, cell.y)).r +
      texture2D(uPrevious, uv + vec2(0.0, cell.y)).r;
    float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    float damping = mix(.83, .984, smoothstep(.0, .10, edge));
    float next = (.5 * around - history.y) * damping;
    float distanceToRipple = length((uv - uRipple.xy) * vec2(uGrid.x / uGrid.y, 1.0));
    float shape = .5 + .5 * cos(3.14159265 * min(distanceToRipple / uRadius, 1.0));
    gl_FragColor = vec4(clamp(next - uRipple.z * shape, -1.0, 1.0), history.x, 0.0, 1.0);
  }
`;

export function createPondWaves(gl, linkProgram) {
  const half = gl.getExtension('OES_texture_half_float');
  const type = half && gl.getExtension('EXT_color_buffer_half_float')
    ? half.HALF_FLOAT_OES
    : gl.getExtension('OES_texture_float') && gl.getExtension('WEBGL_color_buffer_float') && gl.FLOAT;
  if (!type || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) return null;

  const targets = [];
  const quad = gl.createBuffer();
  let program;
  let read = 0;
  let pending;
  let untilAmbient = 1;
  let ambient = 0;

  function dispose() {
    for (const { framebuffer, texture } of targets) {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteTexture(texture);
    }
    gl.deleteBuffer(quad);
    gl.deleteProgram(program);
  }

  try {
    program = linkProgram(gl, vertex, fragment);
    gl.activeTexture(gl.TEXTURE0);
    for (let i = 0; i < 2; i++) {
      const texture = gl.createTexture();
      const framebuffer = gl.createFramebuffer();
      targets.push({ texture, framebuffer });
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, type, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw Error('Floating-point pond height map is unavailable.');
      }
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.useProgram(program);
    gl.uniform2f(gl.getUniformLocation(program, 'uGrid'), width, height);
    const position = gl.getAttribLocation(program, 'aPosition');
    const ripple = gl.getUniformLocation(program, 'uRipple');
    const radius = gl.getUniformLocation(program, 'uRadius');

    return {
      setCellSize(location) {
        gl.uniform2f(location, 1 / width, 1 / height);
      },
      disturb(x, y, strength) {
        if (x > 0 && x < 1 && y > 0 && y < 1) pending = [x, y, strength];
      },
      step() {
        let source = pending;
        pending = undefined;
        if (--untilAmbient <= 0 && !source) {
          source = [...ambientSources[ambient], .19];
          ambient = (ambient + 1) % ambientSources.length;
          untilAmbient = 73;
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, targets[1 - read].framebuffer);
        gl.viewport(0, 0, width, height);
        gl.useProgram(program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, targets[read].texture);
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.enableVertexAttribArray(position);
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
        gl.uniform3f(ripple, source?.[0] ?? 0, source?.[1] ?? 0, source?.[2] ?? 0);
        gl.uniform1f(radius, source?.[2] > .25 ? .062 : .078);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        read = 1 - read;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      },
      bind() {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, targets[read].texture);
      },
      dispose,
    };
  } catch {
    dispose();
    return null;
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
