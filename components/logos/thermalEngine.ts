/**
 * The wordmark's hover: under the cursor the letters melt into a heat-map.
 *
 * Loaded on its own, when the browser is idle, by ThermalLogo.tsx, and only
 * where there is a mouse: nothing here is in the page's first JavaScript.
 *
 * The look is the "thermal blur" of an After Effects tutorial the owner chose
 * (2026-12-11): a blur whose strength varies across the word, bent by slow
 * noise, its brightness remapped through eight heat-map colours, with glow and
 * grain. The tutorial's layer stack, and where each step lives here:
 *   Blur_Map (soft circle, wiggling)      → the heat buffer the cursor draws into
 *   Camera Lens Blur, radius by blur map  → a pyramid of pre-blurred copies of the
 *                                           word, sampled at a per-pixel radius
 *   Displacement Map ×2 (fractal noise)   → `fnoise` and the two offsets in MAIN_FS
 *   Noise Alpha → Colorama                → grain on the brightness, then `ramp`
 *   Glow ×2, Curves, Noise                → the last lines of MAIN_FS
 *
 * SVG filters cannot blur by a different amount at each pixel, which is the heart
 * of the look, so the hover is a WebGL2 canvas laid over the SVG logo. The SVG
 * is drawn once into a texture, so letters the heat has not reached keep the
 * logo's own purple and cyan glow. Without WebGL2, or if that picture does not
 * come out right, nothing starts and the logo stays as it is.
 *
 * Notes and the reasons for the numbers: _playground/branding/logo.md.
 * Tune it at /playground/branding/v6-thermal-blur (npm run dev).
 */

// HalationLogo's box (components/logos/HalationLogo.tsx). Checked against the
// SVG itself before anything starts.
const VW = 1060;
const VH = 300;

// The canvas overhangs the logo's box, so melted edges and the rest glow are
// never cut. In the logo's own units. ThermalLogo.tsx sizes the canvas to match.
export const PADX = 90;
export const PADY = 100;
export const CW = VW + 2 * PADX;
export const CH = VH + 2 * PADY;

// The tutorial's colours, from its description, black to white. Where each one
// sits is fitted by eye to the video's frames.
const STOPS = ['#000000', '#214F89', '#4A8497', '#E5504C', '#EF7E01', '#F9BA3B', '#FDEBD1', '#FFFFFF'];
const STOP_POS = [0, 0.1, 0.22, 0.36, 0.52, 0.68, 0.84, 1];

// ─── Settings ────────────────────────────────────────────────────────────────

export interface ThermalSettings {
  mode: 'cursor' | 'intro';  // heat follows the cursor, or the whole word melts and settles
  blur: number;           // strongest blur, as a Gaussian sigma in logo units
  radius: number;         // heat radius around the cursor
  feather: number;        // softness of the heat's edge
  cool: number;           // seconds for heat to fade once the cursor has gone
  disp: number;           // displacement, logo units
  noiseScale: number;     // size of the noise's features
  noiseContrast: number;  // low = gentle sway, high = distinct tongues
  noiseSpeed: number;     // evolution, cycles per second
  drift: number;          // wiggle of the heat's size and position, 0–1
  glow: number;
  grain: number;
  gamma: number;          // the Curves step: above 1 darkens the mid-tones
}

// The owner's values, set by eye on the playground page (2026-12-11).
export const THERMAL_DEFAULTS: ThermalSettings = {
  mode: 'cursor',
  blur: 24,
  radius: 38,
  feather: 99,
  cool: 0.8,
  disp: 14,
  noiseScale: 139,
  noiseContrast: 1.1,
  noiseSpeed: 0.49,
  drift: 0.41,
  glow: 0.45,
  grain: 0.22,
  gamma: 1.02,
};

// ─── Sources for the shader: the word, and the rest logo as a picture ────────

interface Letter { ch: string; x: number; y: number; size: number }

const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => r()));

/** The logo's SVG once it has measured and drawn its letters; null if it never does. */
async function logoReady(wrap: HTMLElement, alive: () => boolean): Promise<SVGSVGElement | null> {
  // A face that fails to load must not stop this: the page draws with what it has.
  await document.fonts.load("700 130px 'Archivo'", 'THE VAULT').catch(() => undefined);
  await document.fonts.ready;
  for (let i = 0; i < 300 && alive(); i++) {
    const svg = wrap.querySelector('svg');
    if (svg && svg.querySelectorAll('text[filter]').length > 0) {
      const box = svg.viewBox.baseVal;
      return box.width === VW && box.height === VH ? svg : null;
    }
    await nextFrame();
  }
  return null;
}

function readLetters(svg: SVGSVGElement): Letter[] {
  return [...svg.querySelectorAll('text[filter]')].map(t => ({
    ch: t.textContent || '',
    x: Number(t.getAttribute('x')),
    y: Number(t.getAttribute('y')),
    size: Number(t.getAttribute('font-size')),
  }));
}

/** The bare word, white on nothing, at the canvas's size: what gets blurred. */
function drawWord(letters: Letter[], px: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(CW * px);
  c.height = Math.round(CH * px);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  for (const l of letters) {
    ctx.font = `700 ${l.size * px}px 'Archivo', sans-serif`;
    ctx.fillText(l.ch, (PADX + l.x) * px, (PADY + l.y) * px);
  }
  return c;
}

const FONT_URL = `${import.meta.env.BASE_URL}fonts/archivo-700-latin.woff2`;
let fontCss: Promise<string> | null = null;
/** Archivo as a data URI: an SVG drawn as an image cannot reach the page's fonts. */
function archivoCss(): Promise<string> {
  fontCss ??= fetch(FONT_URL)
    .then(r => { if (!r.ok) throw new Error(`font ${r.status}`); return r.arrayBuffer(); })
    .then(buf => {
      let bin = '';
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return `@font-face{font-family:'Archivo';font-weight:700;src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2');}`;
    });
  return fontCss;
}

/** The rest logo as the page shows it, as a canvas the shader can sample. */
async function rasteriseLogo(svg: SVGSVGElement, px: number, blurPx: number): Promise<HTMLCanvasElement> {
  const w = Math.round(CW * px);
  const h = Math.round(CH * px);
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.removeAttribute('style');
  clone.removeAttribute('class');
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `${-PADX} ${-PADY} ${CW} ${CH}`);
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = await archivoCss();
  clone.insertBefore(style, clone.firstChild);

  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
  await img.decode();

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  // The logo's own soft focus (a CSS blur on the SVG, lost with its style).
  if (blurPx > 0 && 'filter' in ctx) ctx.filter = `blur(${blurPx}px)`;
  ctx.drawImage(img, 0, 0, w, h);
  return c;
}

/**
 * How much of the word's solid white is white in the picture of the logo too
 * (0–1). A browser that draws the SVG image without its font, or without its
 * filters, gives letters that do not line up with the word; the swap from the
 * SVG to the canvas would then jump, so the hover is not started at all.
 */
function agreement(word: HTMLCanvasElement, rest: HTMLCanvasElement): number {
  const w = 256;
  const h = Math.max(1, Math.round((w * word.height) / word.width));
  const read = (source: HTMLCanvasElement) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const a = read(word);
  const b = read(rest);
  let solid = 0;
  let both = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] < 230) continue;
    solid++;
    if (b[i + 3] > 200 && Math.min(b[i], b[i + 1], b[i + 2]) > 150) both++;
  }
  return solid ? both / solid : 0;
}
const AGREEMENT_FLOOR = 0.85;

// ─── Shaders ─────────────────────────────────────────────────────────────────

const VS = `#version 300 es
layout(location = 0) in vec2 a;
out vec2 v;
void main() { v = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }`;

// One direction of a 9-tap Gaussian, sigma 1.5 texels of the target.
const BLUR_W = (() => {
  const w = [0, 1, 2, 3, 4].map(i => Math.exp(-(i * i) / (2 * 1.5 * 1.5)));
  const sum = w[0] + 2 * (w[1] + w[2] + w[3] + w[4]);
  return w.map(x => (x / sum).toFixed(6));
})();

const BLUR_FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D t;
uniform vec2 d;
void main() {
  float r = texture(t, v).r * ${BLUR_W[0]};
  ${[1, 2, 3, 4].map(i => `r += (texture(t, v + d * ${i}.0).r + texture(t, v - d * ${i}.0).r) * ${BLUR_W[i]};`).join('\n  ')}
  o = vec4(r, 0.0, 0.0, 1.0);
}`;

// The heat buffer: where the cursor is, it is 1; everywhere else it spreads a
// little and cools. This is the tutorial's blur map, drawn by the pointer.
const HEAT_FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D uPrev;
uniform vec2 uTexel, uSize, uPad, uC;
uniform float uR, uF, uStamp, uDecay, uSub;
void main() {
  float h = texture(uPrev, v).r;
  float n = (texture(uPrev, v + vec2(uTexel.x, 0.0)).r + texture(uPrev, v - vec2(uTexel.x, 0.0)).r
           + texture(uPrev, v + vec2(0.0, uTexel.y)).r + texture(uPrev, v - vec2(0.0, uTexel.y)).r) * 0.25;
  h = max(mix(h, n, 0.35) * uDecay - uSub, 0.0);
  vec2 p = vec2(v.x, 1.0 - v.y) * uSize - uPad;
  float s = uStamp * (1.0 - smoothstep(uR - uF, uR + uF, length(p - uC)));
  o = vec4(max(h, s), 0.0, 0.0, 1.0);
}`;

const MAIN_FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D uL0, uL1, uL2, uL3, uL4, uL5, uL6, uHeat, uRest;
uniform float uVar[7];
uniform vec2 uSize, uPad, uIntroC;
uniform float uPx, uTime, uFrame, uBlur, uDisp, uNScale, uNContrast, uGlow, uGrain, uGamma;
uniform float uMode, uEnv, uIntroR, uIntroF;
uniform vec3 uStops[8];
uniform float uPos[8];

// Simplex noise, Ian McEwan / Ashima Arts (MIT).
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 uvOf(vec2 p) { return vec2((p.x + uPad.x) / uSize.x, 1.0 - (p.y + uPad.y) / uSize.y); }

// The tutorial's fractal noise after its box blur of 50: what is left is the
// large, soft swells (the blur removes the fine octaves and most of the contrast),
// evolving in time. Sharp noise here tears the word instead of bending it.
// Its contrast (270 in the tutorial) is what makes tongues: flat calm where the
// noise is black or white, and the picture dragged across each soft step between.
float fnoise(vec2 p) {
  vec3 q = vec3(p / uNScale, uTime);
  float n = (0.8 * snoise(q) + 0.2 * snoise(q * 2.03 + 17.0)) * 0.5 + 0.5;
  float w = 0.5 / max(uNContrast, 0.5);
  return smoothstep(0.5 - w, 0.5 + w, n);
}

// The blur map: 1 where the word melts, 0 where it stays crisp.
float heatAt(vec2 p) {
  if (uMode < 0.5) return textureLod(uHeat, uvOf(p), 0.0).r;
  return smoothstep(uIntroR - uIntroF, uIntroR + uIntroF, length(p - uIntroC)) * uEnv;
}

float tap(int i, vec2 uv) {
  if (i == 0) return textureLod(uL0, uv, 0.0).r;
  if (i == 1) return textureLod(uL1, uv, 0.0).r;
  if (i == 2) return textureLod(uL2, uv, 0.0).r;
  if (i == 3) return textureLod(uL3, uv, 0.0).r;
  if (i == 4) return textureLod(uL4, uv, 0.0).r;
  if (i == 5) return textureLod(uL5, uv, 0.0).r;
  return textureLod(uL6, uv, 0.0).r;
}

// The word blurred by a Gaussian of the given sigma (device px): the two
// pre-blurred copies either side of it, mixed so the variance is right.
float lumAt(vec2 uv, float sigma) {
  float x = min(sigma * sigma, uVar[6]);
  float r = 0.0;
  for (int i = 0; i < 6; i++) {
    if (x >= uVar[i] && (x < uVar[i + 1] || i == 5)) {
      r = mix(tap(i, uv), tap(i + 1, uv), clamp((x - uVar[i]) / (uVar[i + 1] - uVar[i]), 0.0, 1.0));
    }
  }
  return r;
}

// Colorama: brightness to the heat-map colours.
vec3 ramp(float L) {
  L = clamp(L, 0.0, 1.0);
  vec3 c = uStops[0];
  for (int i = 0; i < 7; i++) c = mix(c, uStops[i + 1], clamp((L - uPos[i]) / (uPos[i + 1] - uPos[i]), 0.0, 1.0));
  return c;
}

void main() {
  vec2 p = vec2(v.x, 1.0 - v.y) * uSize - uPad;   // logo units, y down
  float hP = heatAt(p);

  // Displacement Map twice, +max then -max, both axes from the noise's brightness:
  // the picture is pushed along the diagonal and pulled back by the noise it finds
  // there, which bends edges but leaves the word where it was.
  float gate = smoothstep(0.0, 0.5, hP);
  vec2 q = p + uDisp * (2.0 * fnoise(p) - 1.0) * gate;
  vec2 s = q - uDisp * (2.0 * fnoise(q) - 1.0) * gate;

  // Camera Lens Blur, its radius read from the blur map.
  float hS = heatAt(s);
  float hot = smoothstep(0.0, 0.15, hS);
  float sigma = uBlur * hS * uPx;
  vec2 uv = uvOf(s);
  float L = lumAt(uv, sigma);

  // Noise Alpha, squared random, before the colours: the grain sits in the ramp.
  float g = hash(gl_FragCoord.xy + uFrame * vec2(37.0, 17.0));
  L *= 1.0 - uGrain * g * g * hot * (1.0 - 0.85 * smoothstep(0.8, 1.0, L));

  vec3 col = ramp(L);

  // Glow ×2 (threshold 60%, radius 43 then wider, added): the hottest colours bloom.
  vec3 g1 = max(ramp(lumAt(uv, length(vec2(sigma, 8.0 * uPx)))) - 0.6, 0.0) / 0.4;
  vec3 g2 = max(ramp(lumAt(uv, length(vec2(sigma, 20.0 * uPx)))) - 0.6, 0.0) / 0.4;
  col += (g1 * 0.4 + g2 * 0.25) * uGlow * hot;

  // Curves, then the last 10% of mono noise.
  col = pow(clamp(col, 0.0, 1.0), vec3(uGamma));
  float peak = max(col.r, max(col.g, col.b));
  col += (hash(gl_FragCoord.yx + uFrame * vec2(11.0, 53.0)) - 0.5) * 0.43 * uGrain * hot * smoothstep(0.0, 0.3, peak);
  col = clamp(col, 0.0, 1.0);

  // Light on a dark page: colour as it is, as opaque as it is bright.
  peak = max(col.r, max(col.g, col.b));
  vec4 thermal = vec4(col, clamp(peak * 1.5, 0.0, 1.0));

  // Where the heat has not reached, the rest logo untouched.
  // The heat is laid over the rest logo, whose own glow shows through the halo
  // and only goes out where the letters are properly alight: no seam at the edge.
  float hm = max(hP, hS);
  vec4 T = thermal * smoothstep(0.0, 0.25, hm);
  vec4 R = texture(uRest, v) * (1.0 - smoothstep(0.15, 0.7, hm));
  o = T + R * (1.0 - T.a);
}`;

// ─── The engine ──────────────────────────────────────────────────────────────

interface Frame {
  ctrl: ThermalSettings;
  time: number;        // noise evolution
  frame: number;       // grain seed
  dt: number;
  cursor: [number, number];
  stamp: number;       // 0–1, how hard the cursor is heating
  radius: number;
  env: number;         // intro mode: overall strength
  introR: number;
  introC: [number, number];
}

interface Engine {
  setSources(word: HTMLCanvasElement, rest: HTMLCanvasElement, px: number): void;
  render(f: Frame): void;
  clearHeat(): void;
  dispose(): void;
  ready: boolean;
}

function createEngine(canvas: HTMLCanvasElement): Engine | null {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  // Half-float targets, as the tutorial's "16 bits per channel": the ramp is
  // steep, and 8 bits of blurred brightness would band through it.
  const float = !!gl.getExtension('EXT_color_buffer_float');
  const IF = float ? gl.R16F : gl.R8;
  const TYPE = float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader failed');
    return s;
  };
  const program = (fs: string) => {
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link failed');
    const loc = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (name: string) => { if (!loc.has(name)) loc.set(name, gl.getUniformLocation(p, name)); return loc.get(name)!; } };
  };

  let blurP: ReturnType<typeof program>, heatP: ReturnType<typeof program>, mainP: ReturnType<typeof program>;
  try {
    blurP = program(BLUR_FS);
    heatP = program(HEAT_FS);
    mainP = program(MAIN_FS);
  } catch (err) {
    console.error('thermal logo: shader', err);
    return null;
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const fbo = gl.createFramebuffer();
  const tex = (w: number, h: number, source?: HTMLCanvasElement) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (source) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, IF, w, h, 0, gl.RED, TYPE, null);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const into = (t: WebGLTexture, w: number, h: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, w, h);
  };
  const bind = (unit: number, t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  let levels: WebGLTexture[] = [];
  let rest: WebGLTexture | null = null;
  let heat: WebGLTexture[] = [];
  let heatSize: [number, number] = [1, 1];
  let variances = new Float32Array(7);
  let px = 1;
  const stops = new Float32Array(STOPS.flatMap(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)));
  const positions = new Float32Array(STOP_POS);

  const engine: Engine = {
    ready: false,

    setSources(word, restCanvas, pxPerUnit) {
      px = pxPerUnit;
      const w = word.width;
      const h = word.height;
      canvas.width = w;
      canvas.height = h;
      [...levels, ...heat, ...(rest ? [rest] : [])].forEach(t => gl.deleteTexture(t));

      // The blur pyramid. Level 0 is the word; each level after is the one
      // before, halved (from level 2) and blurred by sigma 1.5 of its own
      // texels, so the blur doubles each step at a quarter of the cost.
      levels = [tex(w, h, word)];
      variances = new Float32Array(7);
      let lw = w, lh = h, acc = 0;
      gl.useProgram(blurP.p);
      gl.uniform1i(blurP.u('t'), 0);
      for (let k = 1; k < 7; k++) {
        if (k > 1) { lw = Math.max(1, Math.ceil(lw / 2)); lh = Math.max(1, Math.ceil(lh / 2)); }
        const tmp = tex(lw, lh);
        const out = tex(lw, lh);
        into(tmp, lw, lh);
        bind(0, levels[k - 1]);
        gl.uniform2f(blurP.u('d'), 1 / lw, 0);
        draw();
        into(out, lw, lh);
        bind(0, tmp);
        gl.uniform2f(blurP.u('d'), 0, 1 / lh);
        draw();
        gl.deleteTexture(tmp);
        levels.push(out);
        const step = 1.5 * (w / lw);
        acc += step * step;
        variances[k] = acc;
      }

      rest = tex(w, h, restCanvas);
      heatSize = [Math.ceil(CW / 3), Math.ceil(CH / 3)];
      heat = [tex(...heatSize), tex(...heatSize)];
      engine.clearHeat();
      engine.ready = true;
    },

    clearHeat() {
      gl.clearColor(0, 0, 0, 0);
      for (const t of heat) { into(t, ...heatSize); gl.clear(gl.COLOR_BUFFER_BIT); }
    },

    render(f) {
      if (!engine.ready || !rest) return;
      const c = f.ctrl;
      gl.bindVertexArray(vao);
      gl.disable(gl.BLEND);

      if (c.mode === 'cursor') {
        gl.useProgram(heatP.p);
        into(heat[1], ...heatSize);
        bind(0, heat[0]);
        gl.uniform1i(heatP.u('uPrev'), 0);
        gl.uniform2f(heatP.u('uTexel'), 1 / heatSize[0], 1 / heatSize[1]);
        gl.uniform2f(heatP.u('uSize'), CW, CH);
        gl.uniform2f(heatP.u('uPad'), PADX, PADY);
        gl.uniform2f(heatP.u('uC'), f.cursor[0], f.cursor[1]);
        gl.uniform1f(heatP.u('uR'), f.radius);
        gl.uniform1f(heatP.u('uF'), c.feather);
        gl.uniform1f(heatP.u('uStamp'), f.stamp);
        gl.uniform1f(heatP.u('uDecay'), Math.exp(-f.dt / Math.max(c.cool, 0.05)));
        gl.uniform1f(heatP.u('uSub'), (0.2 * f.dt) / Math.max(c.cool, 0.05));
        draw();
        heat.reverse();
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(mainP.p);
      levels.forEach((t, i) => { bind(i, t); gl.uniform1i(mainP.u(`uL${i}`), i); });
      bind(7, heat[0]); gl.uniform1i(mainP.u('uHeat'), 7);
      bind(8, rest); gl.uniform1i(mainP.u('uRest'), 8);
      gl.uniform1fv(mainP.u('uVar'), variances);
      gl.uniform3fv(mainP.u('uStops'), stops);
      gl.uniform1fv(mainP.u('uPos'), positions);
      gl.uniform2f(mainP.u('uSize'), CW, CH);
      gl.uniform2f(mainP.u('uPad'), PADX, PADY);
      gl.uniform1f(mainP.u('uPx'), px);
      gl.uniform1f(mainP.u('uTime'), f.time);
      gl.uniform1f(mainP.u('uFrame'), f.frame);
      gl.uniform1f(mainP.u('uBlur'), c.blur);
      gl.uniform1f(mainP.u('uDisp'), c.disp);
      gl.uniform1f(mainP.u('uNScale'), c.noiseScale);
      gl.uniform1f(mainP.u('uNContrast'), c.noiseContrast);
      gl.uniform1f(mainP.u('uGlow'), c.glow);
      gl.uniform1f(mainP.u('uGrain'), c.grain);
      gl.uniform1f(mainP.u('uGamma'), c.gamma);
      gl.uniform1f(mainP.u('uMode'), c.mode === 'cursor' ? 0 : 1);
      gl.uniform1f(mainP.u('uEnv'), f.env);
      gl.uniform1f(mainP.u('uIntroR'), f.introR);
      gl.uniform1f(mainP.u('uIntroF'), 80);
      gl.uniform2f(mainP.u('uIntroC'), f.introC[0], f.introC[1]);
      draw();
    },

    dispose() {
      engine.ready = false;
      [...levels, ...heat, ...(rest ? [rest] : [])].forEach(t => gl.deleteTexture(t));
      levels = []; heat = []; rest = null;
      gl.deleteFramebuffer(fbo);
      gl.deleteBuffer(vbo);
      gl.deleteVertexArray(vao);
      [blurP, heatP, mainP].forEach(x => gl.deleteProgram(x.p));
    },
  };
  return engine;
}

// ─── The hover: SVG at rest, canvas while warm ───────────────────────────────

/** After Effects' wiggle(): smooth random drift between -1 and 1. */
function wiggle(t: number, seed: number): number {
  const r = (n: number) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  return r(i) * (1 - u) + r(i + 1) * u;
}

const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// The word's centre, and the intro's crisp circle at full size: wide enough that
// only the outer letters' edges still catch heat as it wiggles.
const CENTRE: [number, number] = [VW / 2, 165];   // mid cap-height: the baseline is at 210
const INTRO_R = 420;
const INTRO_SECONDS = 50 / 30;   // the tutorial's 50 frames at 30 fps

export interface Thermal { dispose(): void }

/**
 * Wire the hover to a logo: `wrap` holds HalationLogo's SVG and `canvas` lies
 * over it. `onWarm(true)` means the canvas now shows the logo (hide the SVG);
 * `onWarm(false)` that the heat has gone (show the SVG again). Resolves to null
 * where the hover cannot run.
 */
export async function startThermal({ wrap, canvas, settings, onWarm, alive }: {
  wrap: HTMLElement;
  canvas: HTMLCanvasElement;
  settings: () => ThermalSettings;
  onWarm: (warm: boolean) => void;
  alive: () => boolean;
}): Promise<Thermal | null> {
  const svg = await logoReady(wrap, alive);
  if (!svg || !alive()) return null;
  const engine = createEngine(canvas);
  if (!engine) return null;

  const st = {
    hover: false, running: false, warm: false, raf: 0, last: 0, time: 0, clock: 0, frame: 0,
    x: CENTRE[0], y: CENTRE[1], sx: CENTRE[0], sy: CENTRE[1],
    entered: 0, left: -1e9, env: 0,
  };
  let disposed = false;
  let builtFor = 0;
  let timer = 0;

  const setWarm = (warm: boolean) => { if (st.warm !== warm) { st.warm = warm; onWarm(warm); } };

  // The engine's pictures, built now and again whenever the logo's size changes.
  const build = async () => {
    const width = svg.getBoundingClientRect().width;
    if (disposed || !width || Math.abs(width - builtFor) < 0.5) return;
    builtFor = width;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = (width / VW) * dpr;
    try {
      const word = drawWord(readLetters(svg), px);
      // The logo's blur is in CSS pixels whatever its size.
      const cssBlur = Number(/blur\(([\d.]+)px\)/.exec(svg.style.filter)?.[1] ?? 0);
      const rest = await rasteriseLogo(svg, px, cssBlur * dpr);
      if (disposed || builtFor !== width) return;
      if (agreement(word, rest) < AGREEMENT_FLOOR) { engine.ready = false; return; }
      engine.setSources(word, rest, px);
    } catch {
      engine.ready = false;
    }
  };

  const tick = (now: number) => {
    if (disposed) return;
    const c = settings();
    const dt = Math.min(0.05, (now - st.last) / 1000);
    st.last = now;
    st.clock += dt;
    st.time += dt * c.noiseSpeed;
    st.frame = Math.floor(st.clock * 24);   // grain changes 24 times a second, like film

    // The cursor leads; the heat follows a beat behind.
    const follow = 1 - Math.exp(-dt * 14);
    st.sx += (st.x - st.sx) * follow;
    st.sy += (st.y - st.sy) * follow;

    // Intro mode: on in a blink, off over 0.6 s.
    st.env = st.hover ? Math.min(1, st.env + dt / 0.12) : Math.max(0, st.env - dt / 0.6);

    const d = c.drift;
    const intro = easeInOut(Math.min(1, (st.clock - st.entered) / INTRO_SECONDS));
    engine.render({
      ctrl: c,
      time: st.time,
      frame: st.frame,
      dt,
      cursor: [st.sx + wiggle(st.clock * 1.3, 1) * 14 * d, st.sy + wiggle(st.clock * 1.3, 2) * 10 * d],
      stamp: st.hover ? 1 : 0,
      radius: c.radius * (1 + 0.22 * d * wiggle(st.clock, 3)),
      env: st.env,
      // From everything melted (the circle not yet there) to the circle at full size.
      introR: (-80 + (INTRO_R + 80) * intro) * (1 + 0.3 * d * wiggle(st.clock, 4)),
      introC: [CENTRE[0] + wiggle(st.clock, 5) * 60 * d, CENTRE[1] + wiggle(st.clock, 6) * 30 * d],
    });
    if (engine.ready) setWarm(true);

    const cold = c.mode === 'cursor' ? st.clock - st.left > c.cool * 2.4 + 0.3 : st.env === 0;
    if (!engine.ready || (!st.hover && cold)) {
      st.running = false;
      setWarm(false);
      if (engine.ready) engine.clearHeat();
      return;
    }
    st.raf = requestAnimationFrame(tick);
  };

  const place = (e: PointerEvent) => {
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    st.x = ((e.clientX - r.left) / r.width) * VW;
    st.y = ((e.clientY - r.top) / r.height) * VH;
  };
  // Pointer moves count as arriving too: the cursor may already be on the logo
  // when this loads, and no "enter" comes for a cursor that is already there.
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    place(e);
    if (st.hover) return;
    st.sx = st.x;
    st.sy = st.y;
    st.hover = true;
    st.entered = st.clock;
    if (!st.running && engine.ready) {
      st.running = true;
      st.last = performance.now();
      st.raf = requestAnimationFrame(tick);
    }
  };
  const leave = () => {
    if (!st.hover) return;
    st.hover = false;
    st.left = st.clock;
  };

  wrap.addEventListener('pointerenter', move);
  wrap.addEventListener('pointermove', move);
  wrap.addEventListener('pointerleave', leave);

  const resized = new ResizeObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(build, 120); });
  resized.observe(wrap);
  // The masthead folds away when a search starts, under a cursor that has not
  // moved: no "leave" comes, so being out of sight counts as one.
  const seen = new IntersectionObserver(entries => { if (!entries[entries.length - 1].isIntersecting) leave(); });
  seen.observe(wrap);
  // A lost graphics context (the GPU reset, the tab was long asleep): back to the SVG.
  const lost = (e: Event) => { e.preventDefault(); engine.ready = false; builtFor = 0; setWarm(false); };
  const restored = () => { void build(); };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);

  await build();

  return {
    dispose() {
      disposed = true;
      wrap.removeEventListener('pointerenter', move);
      wrap.removeEventListener('pointermove', move);
      wrap.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      resized.disconnect();
      seen.disconnect();
      window.clearTimeout(timer);
      cancelAnimationFrame(st.raf);
      setWarm(false);
      engine.dispose();
    },
  };
}
