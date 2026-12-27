// Turns the car smoothly. public/car/ holds a light copy of its 3D shape, path-traced pictures of it every 2 degrees
// (large ones in hd/, half size for phones), and its shadow. Every point of the shape looks itself up in the two nearest pictures, so nothing ever doubles.
const COUNT = 28, FROM = 32, TURN = 60; // pictures, first angle and total turn in degrees
const hd = Math.max(innerWidth, screen.width) * Math.min(devicePixelRatio, 2) > 1100, W = hd ? 2000 : 1000, CROP = [.04, .22, .92, .64]; // the pictures show this part of the view
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const base = `${import.meta.env.BASE_URL}car/`, name = i => `${hd ? 'hd/' : ''}${String(i).padStart(2, '0')}.avif`;

const POINTS = `#version 300 es
in vec3 p; uniform mat4 now, A, B; uniform vec3 lo, size; out vec4 a, b;
void main() { vec4 v = vec4(lo + p * size, 1); gl_Position = now * v; a = A * v; b = B * v; }`;
const HEAD = `#version 300 es
precision highp float; in vec4 a, b; uniform float t; out vec4 o;
vec2 at(vec4 c) { vec2 u = c.xy / c.w * .5 + .5; return vec2(u.x, 1. - u.y); }`;
// Bicubic sampling keeps the picture equally sharp between two pictures as on one
const CAR = `${HEAD} uniform sampler2D ka, kb;
vec4 pick(sampler2D k, vec2 u) {
  vec2 z = vec2(textureSize(k, 0)), p = u * z, c = floor(p - .5) + .5, f = p - c, f2 = f * f, f3 = f2 * f;
  vec2 w0 = -.5 * f3 + f2 - .5 * f, w3 = .5 * f3 - .5 * f2, w1 = 1.5 * f3 - 2.5 * f2 + 1., w2 = 1. - w0 - w1 - w3, s = w1 + w2, q = (c + w2 / s) / z, m = (c - 1.) / z, n = (c + 2.) / z;
  vec4 r = texture(k, vec2(q.x, m.y)) * s.x * w0.y + texture(k, vec2(m.x, q.y)) * w0.x * s.y + texture(k, q) * s.x * s.y + texture(k, vec2(n.x, q.y)) * w3.x * s.y + texture(k, vec2(q.x, n.y)) * s.x * w3.y;
  return clamp(r / (s.x * w0.y + w0.x * s.y + s.x * s.y + w3.x * s.y + s.x * w3.y), 0., 1.);
}
const vec4 crop = vec4(${CROP.map(v => v.toFixed(3))});
vec2 cut(vec2 u) { return (u - crop.xy) / crop.zw; }
void main() { o = mix(pick(ka, cut(at(a))), pick(kb, cut(at(b))), t); o.rgb = min(o.rgb, o.a); }`;
const SHADOW = `${HEAD} uniform sampler2D sheet; uniform vec2 ca, cb;
float dark(vec2 u, vec2 c) { if (u != clamp(u, 0., 1.)) return 0.; vec2 e = smoothstep(0., .14, u) * smoothstep(0., .14, 1. - u); u = clamp(u, vec2(.004), vec2(.996)); return texture(sheet, (c + u) / vec2(4, 7)).r * e.x * e.y; }
void main() { o = vec4(0, 0, 0, mix(dark(at(a), ca), dark(at(b), cb), t)); }`;

class Car {
  constructor() {
    this.canvas = document.createElement('canvas'); this.canvas.width = W; this.canvas.height = W / 2;
    const gl = this.gl = this.canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.frames = new Array(COUNT);
    this.canvas.addEventListener('webglcontextlost', () => { this.ready = false; }); // the last picture stays up
    // Middle first, then ever finer steps, so it can move before everything has loaded
    this.mid = COUNT >> 1; this.order = [this.mid];
    for (let step = 16; step >= 1; step /= 2) for (let i = 0; i < COUNT; i += step) if (!this.order.includes(i)) this.order.push(i);
    this.car = this.program(CAR); this.floor = this.program(SHADOW);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  program(fragment) {
    const { gl } = this, p = gl.createProgram(), at = {};
    for (const [type, code] of [[gl.VERTEX_SHADER, POINTS], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const { name } = gl.getActiveUniform(p, i); at[name] = gl.getUniformLocation(p, name); }
    return { p, at };
  }
  shape(points, type, normalized, index) {
    const { gl } = this, vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, type, normalized, 0, 0);
    if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
    return vao;
  }
  async texture(file) {
    const { gl } = this, blob = await (await fetch(base + file)).blob(), img = await createImageBitmap(blob, { premultiplyAlpha: 'premultiply' }), t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); img.close();
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  async load() {
    const { gl } = this, frame = async i => { this.frames[i] = await this.texture(name(i)); };
    const [file, sheet] = await Promise.all([fetch(base + 'shape.bin').then(r => r.arrayBuffer()), this.texture('shadow.webp'), frame(this.mid)]);
    // shape.bin: corner count, triangle count, camera, lowest corner, size, then corners and triangles
    const [corners, triangles] = new Uint32Array(file, 0, 2), f = new Float32Array(file, 8, 22);
    this.view = f.subarray(0, 16); this.box = [f.subarray(16, 19), f.subarray(19, 22)]; this.sheet = sheet; this.triangles = triangles * 3;
    this.body = this.shape(new Uint16Array(file, 96, corners * 3), gl.UNSIGNED_SHORT, true, new Uint16Array(file, 96 + corners * 6 + (corners * 6) % 4, triangles * 3));
    this.ground = this.shape(new Float32Array([-9, -9, 0, 9, -9, 0, -9, 9, 0, 9, 9, 0]), gl.FLOAT, false);
    this.ready = true;
    if (!still) for (let k = 1; k < COUNT; k += 4) await Promise.all(this.order.slice(k, k + 4).map(i => frame(i).catch(() => {})));
  }
  near(i, dir) { for (let k = i; k >= 0 && k < COUNT; k += dir) if (this.frames[k]) return k; return -1; }
  // The camera with the car turned to picture number i
  turned(i) {
    const a = (FROM + TURN * i / (COUNT - 1)) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), v = this.view, m = new Float32Array(v);
    for (let r = 0; r < 4; r++) { m[r] = v[r] * c + v[4 + r] * s; m[4 + r] = v[4 + r] * c - v[r] * s; }
    return m;
  }
  draw(at) {
    const { gl, frames } = this, lo = this.near(Math.floor(at), -1), hi = this.near(Math.ceil(at), 1), a = lo < 0 ? hi : lo, b = hi < 0 ? lo : hi;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const use = ({ p, at: u }) => {
      gl.useProgram(p);
      gl.uniformMatrix4fv(u.now, false, this.turned(at)); gl.uniformMatrix4fv(u.A, false, this.turned(a)); gl.uniformMatrix4fv(u.B, false, this.turned(b));
      gl.uniform1f(u.t, a === b ? 0 : Math.min(1, Math.max(0, (at - a) / (b - a))));
      return u;
    };
    let u = use(this.floor);
    gl.uniform3f(u.lo, 0, 0, 0); gl.uniform3f(u.size, 1, 1, 1); gl.uniform2f(u.ca, a % 4, a >> 2); gl.uniform2f(u.cb, b % 4, b >> 2); gl.uniform1i(u.sheet, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sheet);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.ground); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    u = use(this.car);
    gl.uniform3fv(u.lo, this.box[0]); gl.uniform3fv(u.size, this.box[1]); gl.uniform1i(u.ka, 0); gl.uniform1i(u.kb, 1);
    gl.bindTexture(gl.TEXTURE_2D, frames[a]); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, frames[b]);
    gl.enable(gl.DEPTH_TEST); gl.bindVertexArray(this.body); gl.drawElements(gl.TRIANGLES, this.triangles, gl.UNSIGNED_SHORT, 0);
  }
}

export function start() {
  const mouse = { x: 0, s: 0 }, views = [...document.querySelectorAll('[data-sculpture]')].map((spot, n) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = W / 2; c.style.aspectRatio = '2'; c.setAttribute('aria-hidden', 'true');
    spot.append(c);
    return { spot, n, c, g: c.getContext('2d'), at: COUNT / 2 - .5, shown: -1 };
  });
  if (!still) addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; }, { passive: true });
  let last = performance.now(), car;
  const plain = err => { // no 3D here: show one picture of it instead
    console.warn('The car stands still:', err);
    const img = new Image(); img.onload = () => views.forEach(({ g, c: { width: w, height: h } }) => g.drawImage(img, CROP[0] * w, CROP[1] * h, CROP[2] * w, CROP[3] * h)); img.src = `${base}still.webp`;
  };
  requestAnimationFrame(function tick(now) {
    requestAnimationFrame(tick);
    const dt = (now - last) / 1000; last = now;
    mouse.s += (mouse.x - mouse.s) * (1 - Math.exp(-dt * 4));
    for (const v of views) {
      const r = v.spot.getBoundingClientRect();
      if (r.bottom < -innerHeight || r.top > innerHeight * 2) continue;
      if (!car) try { car = new Car(); car.load().catch(plain); } catch (err) { car = {}; plain(err); } // only once it is close
      if (!car.ready || !r.width || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      const scroll = (r.top + r.height / 2 - innerHeight / 2) / innerHeight, k = COUNT / 32;
      const want = still ? car.mid : COUNT / 2 - .5 + k * (9 * Math.sin(now / 2600 + v.n * 2) + mouse.s * 6 - scroll * 9);
      v.at += (Math.min(COUNT - 1, Math.max(0, want)) - v.at) * (still ? 1 : 1 - Math.exp(-dt * 5));
      if (Math.abs(v.at - v.shown) < .001 && car.frames[car.near(Math.floor(v.at), -1)] === v.from) continue;
      v.shown = v.at; v.from = car.frames[car.near(Math.floor(v.at), -1)];
      car.draw(v.at);
      v.g.globalCompositeOperation = 'copy';
      v.g.drawImage(car.canvas, 0, 0);
    }
  });
}
