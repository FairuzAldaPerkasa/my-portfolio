export type ChibiPose =
  | "wave"
  | "think"
  | "code"
  | "idea"
  | "coffee"
  | "peace"
  | "cheer"
  | "rocket";

interface MoodConfig {
  waveAmp: number;
  waveFreq: number;
  headTiltBias: number;
  headNodAmp: number;
  headNodFreq: number;
  swayAmp: number;
  excited: boolean;
}

const MOOD_CONFIGS: Record<ChibiPose, MoodConfig> = {
  wave:   { waveAmp: 0.085, waveFreq: 4.0, headTiltBias: -0.014, headNodAmp: 0.012, headNodFreq: 2.0, swayAmp: 0.007, excited: false },
  think:  { waveAmp: 0.0,   waveFreq: 1.8, headTiltBias:  0.036, headNodAmp: 0.008, headNodFreq: 1.1, swayAmp: 0.005, excited: false },
  code:   { waveAmp: 0.0,   waveFreq: 4.5, headTiltBias: -0.016, headNodAmp: 0.016, headNodFreq: 3.4, swayAmp: 0.006, excited: false },
  idea:   { waveAmp: 0.0,   waveFreq: 4.4, headTiltBias: -0.024, headNodAmp: 0.015, headNodFreq: 2.6, swayAmp: 0.008, excited: true  },
  coffee: { waveAmp: 0.0,   waveFreq: 1.5, headTiltBias:  0.018, headNodAmp: 0.009, headNodFreq: 1.3, swayAmp: 0.006, excited: false },
  peace:  { waveAmp: 0.0,   waveFreq: 3.0, headTiltBias: -0.028, headNodAmp: 0.011, headNodFreq: 1.8, swayAmp: 0.007, excited: false },
  cheer:  { waveAmp: 0.0,   waveFreq: 4.6, headTiltBias: -0.020, headNodAmp: 0.015, headNodFreq: 3.0, swayAmp: 0.009, excited: true  },
  rocket: { waveAmp: 0.0,   waveFreq: 5.2, headTiltBias: -0.024, headNodAmp: 0.017, headNodFreq: 3.4, swayAmp: 0.009, excited: true  },
};

const IDLE_CYCLE: ChibiPose[] = ["wave", "peace", "cheer", "coffee", "idea", "code", "think", "rocket"];

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  kind: "star" | "dot";
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const k = 1 - Math.max(0, Math.min(1, t));
  return 1 - k * k * k;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const VERT_SRC = `
attribute vec2 a_pos;
attribute vec2 a_uv;
varying vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Dual-texture smooth GPU morph shader (premultiplied alpha, subtle scale settle)
const FRAG_SRC = `
precision mediump float;
uniform sampler2D u_texA;
uniform sampler2D u_texB;
uniform float u_mix;
varying vec2 v_uv;

vec2 scaleUV(vec2 uv, float s) {
  return (uv - 0.5) / s + 0.5;
}

vec4 sampleSafe(sampler2D tex, vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    return vec4(0.0);
  }
  return texture2D(tex, uv);
}

void main() {
  float m = clamp(u_mix, 0.0, 1.0);
  vec2 uvA = scaleUV(v_uv, 1.0 + m * 0.035);
  vec2 uvB = scaleUV(v_uv, 0.965 + m * 0.035);
  vec4 colA = sampleSafe(u_texA, uvA);
  vec4 colB = sampleSafe(u_texB, uvB);
  gl_FragColor = mix(colA, colB, m);
}
`;

const GRID = 32;
const VERTS_X = GRID + 1;
const VERTS_Y = GRID + 1;
const VERT_COUNT = VERTS_X * VERTS_Y;
const INDEX_COUNT = GRID * GRID * 6;

const BASE_UVS = new Float32Array(VERT_COUNT * 2);
const MESH_INDICES = new Uint16Array(INDEX_COUNT);

(() => {
  let ptr = 0;
  for (let iy = 0; iy < VERTS_Y; iy++) {
    const v = iy / GRID;
    for (let ix = 0; ix < VERTS_X; ix++) {
      const u = ix / GRID;
      BASE_UVS[ptr++] = u;
      BASE_UVS[ptr++] = v;
    }
  }
  let idx = 0;
  for (let iy = 0; iy < GRID; iy++) {
    for (let ix = 0; ix < GRID; ix++) {
      const a = iy * VERTS_X + ix;
      const b = a + 1;
      const c = a + VERTS_X;
      const d = c + 1;
      MESH_INDICES[idx++] = a;
      MESH_INDICES[idx++] = b;
      MESH_INDICES[idx++] = c;
      MESH_INDICES[idx++] = b;
      MESH_INDICES[idx++] = d;
      MESH_INDICES[idx++] = c;
    }
  }
})();

interface Live2DInstance {
  root: HTMLElement;
  glCanvas: HTMLCanvasElement;
  fxCanvas: HTMLCanvasElement;
  gl: WebGLRenderingContext | null;
  fxCtx: CanvasRenderingContext2D | null;
  posBuffer: WebGLBuffer | null;
  uTexALoc: WebGLUniformLocation | null;
  uTexBLoc: WebGLUniformLocation | null;
  uMixLoc: WebGLUniformLocation | null;
  textures: Partial<Record<ChibiPose, WebGLTexture>>;
  positions: Float32Array;
  ready: boolean;
  visible: boolean;
  prevPose: ChibiPose;
  pose: ChibiPose;
  morphT: number; // 0 -> 1 smooth transition progress
  idleElapsed: number;
  allowIdleCycle: boolean;
  liveFollow: boolean;
  // Smooth interpolated state
  waveAmp: number;
  waveFreq: number;
  headTiltBias: number;
  headNodAmp: number;
  headNodFreq: number;
  swayAmp: number;
  lookX: number;
  lookY: number;
  targetLookX: number;
  targetLookY: number;
  // Interactive physics
  hoverEnergy: number;
  targetHover: number;
  pokeEnergy: number;
  scrollTilt: number;
  particles: SparkParticle[];
  phase: number;
  usingVideo: boolean;
}

const instances = new Map<HTMLElement, Live2DInstance>();
let rafId = 0;
let lastTime = 0;
let pointerBound = false;
let targetScrollVel = 0;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function uploadTexture(gl: WebGLRenderingContext, img: HTMLImageElement): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  return tex;
}

function setupWebGL(inst: Live2DInstance): boolean {
  const gl = inst.glCanvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  if (!gl) return false;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return false;

  const prog = gl.createProgram();
  if (!prog) return false;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;

  gl.useProgram(prog);

  const uvBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, BASE_UVS, gl.STATIC_DRAW);
  const aUv = gl.getAttribLocation(prog, "a_uv");
  gl.enableVertexAttribArray(aUv);
  gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);

  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, inst.positions, gl.DYNAMIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const idxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, MESH_INDICES, gl.STATIC_DRAW);

  inst.uTexALoc = gl.getUniformLocation(prog, "u_texA");
  inst.uTexBLoc = gl.getUniformLocation(prog, "u_texB");
  inst.uMixLoc = gl.getUniformLocation(prog, "u_mix");

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  inst.gl = gl;
  inst.posBuffer = posBuf;
  return true;
}

function spawnBurst(inst: Live2DInstance, count = 8): void {
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
    const speed = 0.18 + Math.random() * 0.22;
    inst.particles.push({
      x: 0.48 + (Math.random() - 0.5) * 0.28,
      y: 0.24 + (Math.random() - 0.5) * 0.14,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.08,
      life: 0,
      maxLife: 0.55 + Math.random() * 0.35,
      size: 0.018 + Math.random() * 0.017,
      kind: i % 2 === 0 ? "star" : "dot",
    });
  }
}

/**
 * Clean, zero-dent 60fps deformation that works cleanly across ALL 8 poses!
 * - Subtle wrist wave ONLY when `pose === "wave"` (strictly outside ear/cheek gap).
 * - Smooth grounded sway, organic breathing, cursor 2.5D head tilt, and spring poke settle.
 */
function deformPoint(
  u: number,
  v: number,
  t: number,
  inst: Live2DInstance,
  out: [number, number]
): void {
  let x = u;
  let y = v;

  const breath = Math.sin(t * 2.1 + inst.phase);
  const boost = 1 + inst.hoverEnergy * 0.25 + inst.pokeEnergy * 0.35;
  const sway = Math.sin(t * 1.35 + inst.phase) * inst.swayAmp + inst.scrollTilt * 0.013;

  // 1. Gentle hand wave strictly when active pose is `wave` (and fully settled)
  let armWeight = 0;
  if (inst.waveAmp > 0.005) {
    const sepU = 0.312 + Math.max(0, v - 0.33) * 0.42;
    const armMaskU = 1 - smoothstep(sepU - 0.02, sepU + 0.004, u);
    const armMaskV = smoothstep(0.28, 0.34, v) * (1 - smoothstep(0.46, 0.51, v));
    armWeight = armMaskU * armMaskV;

    if (armWeight > 0.001) {
      const px = 0.342;
      const py = 0.492;
      const amp = Math.min(0.11, inst.waveAmp * boost);
      const waveAngle = Math.sin(t * inst.waveFreq + inst.phase) * amp * armWeight;
      const c = Math.cos(waveAngle);
      const s = Math.sin(waveAngle);
      const dx = x - px;
      const dy = y - py;
      x = px + dx * c - dy * s;
      y = py + dx * s + dy * c;
    }
  }

  // 2. Smooth upper-body / head tilt & nod (rigid curve, zero pinching on any pose)
  const upperWeight = (1 - smoothstep(0.46, 0.62, v)) * (1 - armWeight);
  if (upperWeight > 0.001) {
    const pivotX = 0.5;
    const pivotY = 0.58;
    const tilt =
      (inst.headTiltBias +
        Math.sin(t * 1.35 + inst.phase) * 0.02 +
        inst.lookX * 0.04 +
        inst.scrollTilt * 0.024) *
      upperWeight;
    const c = Math.cos(tilt);
    const s = Math.sin(tilt);
    const dx = x - pivotX;
    const dy = y - pivotY;
    x = pivotX + dx * c - dy * s;
    y = pivotY + dx * s + dy * c;

    x += inst.lookX * 0.007 * upperWeight;
    y += (inst.lookY * 0.006 + Math.sin(t * inst.headNodFreq + inst.phase) * inst.headNodAmp * 0.25) * upperWeight;
  }

  // 3. Organic breathing + crisp spring settle on pose morph or poke (feet planted at v=0.94)
  const groundMask = 1 - smoothstep(0.84, 0.96, v);
  const morphBounce = inst.morphT < 1 ? Math.sin(inst.morphT * Math.PI) * 0.012 : 0;
  const pokeSpring = Math.sin(inst.pokeEnergy * Math.PI * 2.4) * inst.pokeEnergy;
  const chestLift = (-breath * 0.0045 - pokeSpring * 0.016 - morphBounce) * groundMask;
  const chestExpand =
    1 +
    breath * 0.005 * smoothstep(0.45, 0.75, v) * (1 - smoothstep(0.78, 0.94, v)) +
    pokeSpring * 0.02 * groundMask;

  x = 0.5 + (x - 0.5) * chestExpand + sway * groundMask;
  y += chestLift;

  out[0] = x;
  out[1] = y;
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, sx: number, sy: number, r: number, alpha: number): void {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = `rgba(214, 178, 114, ${alpha})`;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.fill();
  ctx.restore();
}

function drawFXOverlay(inst: Live2DInstance, dt: number, t: number): void {
  const ctx = inst.fxCtx;
  if (!ctx) return;

  const W = inst.fxCanvas.width;
  const H = inst.fxCanvas.height;
  ctx.clearRect(0, 0, W, H);

  // --- 1. Mood-Specific Floating Micro-FX ---
  const floatY = Math.sin(t * 2.6 + inst.phase) * H * 0.014;
  ctx.save();
  if (inst.pose === "think") {
    for (let i = 0; i < 3; i++) {
      const a = 0.35 + 0.55 * Math.max(0, Math.sin(t * 3.2 - i * 0.8));
      ctx.fillStyle = `rgba(214, 178, 114, ${a})`;
      ctx.beginPath();
      ctx.arc(W * (0.76 + i * 0.045), H * (0.24 - i * 0.032) + floatY * 0.5, W * (0.011 + i * 0.003), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (inst.pose === "code") {
    ctx.font = `700 ${Math.round(W * 0.075)}px ui-monospace, SFMono-Regular, monospace`;
    ctx.fillStyle = "rgba(214, 178, 114, 0.88)";
    ctx.textAlign = "center";
    ctx.fillText("</>", W * 0.82, H * 0.22 + floatY);
  } else if (inst.pose === "coffee") {
    ctx.strokeStyle = "rgba(214, 178, 114, 0.65)";
    ctx.lineWidth = Math.max(1.4, W * 0.008);
    ctx.lineCap = "round";
    for (let i = 0; i < 2; i++) {
      const sx = W * (0.79 + i * 0.055);
      const drift = Math.sin(t * 2.5 + i * 1.6) * W * 0.012;
      ctx.beginPath();
      ctx.moveTo(sx, H * 0.29);
      ctx.quadraticCurveTo(sx + drift, H * 0.23, sx - drift * 0.6, H * 0.17);
      ctx.stroke();
    }
  } else if (inst.pose === "idea" || inst.pose === "cheer" || inst.pose === "rocket" || inst.hoverEnergy > 0.3) {
    const p1 = 0.5 + 0.5 * Math.sin(t * 4.2);
    const p2 = 0.5 + 0.5 * Math.sin(t * 4.2 + 2.1);
    drawFourPointStar(ctx, W * 0.82, H * 0.19 + floatY, W * 0.034 * (0.7 + 0.35 * p1), 0.5 + 0.45 * p1);
    drawFourPointStar(ctx, W * 0.17, H * 0.23 - floatY * 0.7, W * 0.026 * (0.7 + 0.35 * p2), 0.45 + 0.45 * p2);
  }
  ctx.restore();

  // --- 2. Interactive Click/Poke Particle Burst ---
  if (inst.particles.length > 0) {
    for (let i = inst.particles.length - 1; i >= 0; i--) {
      const p = inst.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        inst.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.32 * dt;
      const alpha = 1 - p.life / p.maxLife;
      const sx = p.x * W;
      const sy = p.y * H;
      if (p.kind === "star") {
        drawFourPointStar(ctx, sx, sy, p.size * W * (0.6 + 0.5 * alpha), alpha);
      } else {
        ctx.fillStyle = `rgba(244, 239, 230, ${alpha * 0.9})`;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * W * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function transitionPose(inst: Live2DInstance, nextPose: ChibiPose, withBurst = false): void {
  if (inst.pose === nextPose) return;
  inst.prevPose = inst.pose;
  inst.pose = nextPose;
  inst.morphT = 0;
  inst.idleElapsed = 0;
  inst.root.dataset.pose = nextPose;
  if (withBurst || nextPose === "idea" || nextPose === "cheer" || nextPose === "rocket") {
    spawnBurst(inst, 6);
  }
}

function renderInstance(inst: Live2DInstance, dt: number, t: number): void {
  if (!inst.ready || !inst.visible || inst.usingVideo) return;

  // Smooth idle pose choreography so the chibi doesn't stay stuck on one pose forever
  if (inst.allowIdleCycle && inst.targetHover === 0) {
    inst.idleElapsed += dt;
    if (inst.idleElapsed > 6.2) {
      const nextIdx = (IDLE_CYCLE.indexOf(inst.pose) + 1) % IDLE_CYCLE.length;
      const candidate = IDLE_CYCLE[nextIdx];
      if (inst.textures[candidate]) {
        transitionPose(inst, candidate, false);
      } else {
        inst.idleElapsed = 0;
      }
    }
  }

  // Advance GPU pose morph smoothly (0.52s cubic ease)
  if (inst.morphT < 1) {
    inst.morphT = Math.min(1, inst.morphT + dt / 0.52);
  }

  const cfg = MOOD_CONFIGS[inst.pose] || MOOD_CONFIGS.wave;
  const smooth = Math.min(1, dt * 6.5);

  inst.waveAmp = lerp(inst.waveAmp, cfg.waveAmp, smooth);
  inst.waveFreq = lerp(inst.waveFreq, cfg.waveFreq, smooth);
  inst.headTiltBias = lerp(inst.headTiltBias, cfg.headTiltBias, smooth);
  inst.headNodAmp = lerp(inst.headNodAmp, cfg.headNodAmp, smooth);
  inst.headNodFreq = lerp(inst.headNodFreq, cfg.headNodFreq, smooth);
  inst.swayAmp = lerp(inst.swayAmp, cfg.swayAmp, smooth);
  inst.lookX = lerp(inst.lookX, inst.targetLookX, Math.min(1, dt * 7.5));
  inst.lookY = lerp(inst.lookY, inst.targetLookY, Math.min(1, dt * 7.5));
  inst.hoverEnergy = lerp(inst.hoverEnergy, inst.targetHover, Math.min(1, dt * 8));
  inst.pokeEnergy = Math.max(0, inst.pokeEnergy - dt * 1.45);
  inst.scrollTilt = lerp(inst.scrollTilt, targetScrollVel, Math.min(1, dt * 7));

  const gl = inst.gl;
  const texB = inst.textures[inst.pose] ?? inst.textures.wave;
  const texA = inst.textures[inst.prevPose] ?? texB;

  if (gl && inst.posBuffer && texA && texB) {
    const out: [number, number] = [0, 0];
    let p = 0;
    for (let iy = 0; iy < VERTS_Y; iy++) {
      const v = iy / GRID;
      for (let ix = 0; ix < VERTS_X; ix++) {
        const u = ix / GRID;
        deformPoint(u, v, t, inst, out);
        inst.positions[p++] = out[0] * 2 - 1;
        inst.positions[p++] = 1 - out[1] * 2;
      }
    }

    gl.viewport(0, 0, inst.glCanvas.width, inst.glCanvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.uniform1i(inst.uTexALoc, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texB);
    gl.uniform1i(inst.uTexBLoc, 1);

    gl.uniform1f(inst.uMixLoc, easeOutCubic(inst.morphT));

    gl.bindBuffer(gl.ARRAY_BUFFER, inst.posBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.positions);
    gl.drawElements(gl.TRIANGLES, INDEX_COUNT, gl.UNSIGNED_SHORT, 0);
  }

  drawFXOverlay(inst, dt, t);
}

function tick(now: number): void {
  if (document.hidden) {
    lastTime = now;
    rafId = requestAnimationFrame(tick);
    return;
  }

  const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
  lastTime = now;
  const t = now / 1000;
  targetScrollVel *= Math.pow(0.08, dt);

  instances.forEach((inst) => {
    if (!document.contains(inst.root)) {
      instances.delete(inst.root);
      return;
    }
    renderInstance(inst, dt, t);
  });

  if (instances.size > 0) {
    rafId = requestAnimationFrame(tick);
  } else {
    rafId = 0;
  }
}

function bindPointerTracking(): void {
  if (pointerBound) return;
  pointerBound = true;
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  window.addEventListener(
    "mousemove",
    (e) => {
      instances.forEach((inst) => {
        if (!inst.liveFollow || !inst.visible || inst.usingVideo) return;
        const rect = inst.root.getBoundingClientRect();
        if (rect.width === 0) return;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        inst.targetLookX = Math.max(-1, Math.min(1, dx / 360));
        inst.targetLookY = Math.max(-1, Math.min(1, dy / 360));
        const dist = Math.hypot(dx, dy);
        inst.targetHover = dist < rect.width * 1.15 ? 1 : 0;
      });
    },
    { passive: true }
  );
}

export function setChibiScrollVelocity(velocity: number): void {
  targetScrollVel = Math.max(-1, Math.min(1, velocity / 36));
}

export function triggerChibiPoke(root: HTMLElement | null | undefined): void {
  if (!root) return;
  const inst = instances.get(root);
  if (!inst || inst.usingVideo) return;
  inst.pokeEnergy = 1;
  spawnBurst(inst, 9);
}

export function setChibiPose(root: HTMLElement | null | undefined, pose: ChibiPose | string): void {
  if (!root) return;
  const validPose = (pose in MOOD_CONFIGS ? pose : "wave") as ChibiPose;
  root.dataset.pose = validPose;
  const inst = instances.get(root);
  if (inst) {
    transitionPose(inst, validPose, false);
  }
}

export function initChibiAnimators(): void {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const roots = Array.from(document.querySelectorAll<HTMLElement>("[data-chibi-sprite]"));
  if (!roots.length) return;

  bindPointerTracking();

  const visObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const inst = instances.get(entry.target as HTMLElement);
        if (inst) inst.visible = entry.isIntersecting;
      });
    },
    { rootMargin: "120px" }
  );

  for (const root of roots) {
    if (instances.has(root)) continue;

    const glCanvas = root.querySelector<HTMLCanvasElement>("[data-chibi-webgl]");
    const fxCanvas = root.querySelector<HTMLCanvasElement>("[data-chibi-fx]");
    const fallbackImg = root.querySelector<HTMLImageElement>("[data-chibi-fallback]");
    const videoEl = root.querySelector<HTMLVideoElement>("[data-chibi-video]");
    const videoUrl = root.dataset.videoSrc || "";
    const initialPose = ((root.dataset.pose || "wave") in MOOD_CONFIGS
      ? root.dataset.pose
      : "wave") as ChibiPose;
    const cfg = MOOD_CONFIGS[initialPose];

    let poseMap: Partial<Record<ChibiPose, string>> = {};
    try {
      poseMap = JSON.parse(root.dataset.chibiPoses || "{}");
    } catch {
      poseMap = {};
    }

    if (!glCanvas || !fxCanvas || !Object.keys(poseMap).length) continue;

    const rect = root.getBoundingClientRect();
    const res = Math.max(256, Math.min(512, Math.round((rect.width || 160) * Math.min(window.devicePixelRatio || 1, 2))));
    glCanvas.width = res;
    glCanvas.height = res;
    fxCanvas.width = res;
    fxCanvas.height = res;

    // Guide chibi gently cycles poses while idle; process-tab chibi stays synced to selected tab
    const isGuide = Boolean(root.closest("#chibi-guide"));

    const inst: Live2DInstance = {
      root,
      glCanvas,
      fxCanvas,
      gl: null,
      fxCtx: fxCanvas.getContext("2d"),
      posBuffer: null,
      uTexALoc: null,
      uTexBLoc: null,
      uMixLoc: null,
      textures: {},
      positions: new Float32Array(VERT_COUNT * 2),
      ready: false,
      visible: true,
      prevPose: initialPose,
      pose: initialPose,
      morphT: 1,
      idleElapsed: 0,
      allowIdleCycle: isGuide,
      liveFollow: root.dataset.chibiFollow === "true",
      waveAmp: cfg.waveAmp,
      waveFreq: cfg.waveFreq,
      headTiltBias: cfg.headTiltBias,
      headNodAmp: cfg.headNodAmp,
      headNodFreq: cfg.headNodFreq,
      swayAmp: cfg.swayAmp,
      lookX: 0,
      lookY: 0,
      targetLookX: 0,
      targetLookY: 0,
      hoverEnergy: 0,
      targetHover: 0,
      pokeEnergy: 0,
      scrollTilt: 0,
      particles: [],
      phase: Math.random() * Math.PI * 2,
      usingVideo: false,
    };

    instances.set(root, inst);
    visObserver.observe(root);

    const clickableParent = root.closest("button") ?? root;
    clickableParent.addEventListener("click", () => {
      triggerChibiPoke(root);
      if (isGuide) {
        const nextIdx = (IDLE_CYCLE.indexOf(inst.pose) + 1) % IDLE_CYCLE.length;
        const candidate = IDLE_CYCLE[nextIdx];
        if (inst.textures[candidate]) {
          transitionPose(inst, candidate, true);
        }
      }
    });

    if (videoEl && videoUrl && !prefersReduced) {
      videoEl.src = videoUrl;
      videoEl.addEventListener(
        "loadeddata",
        () => {
          inst.usingVideo = true;
          videoEl.classList.remove("hidden");
          glCanvas.classList.add("hidden");
          fxCanvas.classList.add("hidden");
          fallbackImg?.classList.add("hidden");
          videoEl.play().catch(() => {
            inst.usingVideo = false;
            videoEl.classList.add("hidden");
            glCanvas.classList.remove("hidden");
            fxCanvas.classList.remove("hidden");
          });
        },
        { once: true }
      );
    }

    if (prefersReduced) continue;
    if (!setupWebGL(inst) || !inst.gl) continue;

    // Load all 8 textures smoothly into WebGL; activate immediately once initial pose is ready
    const gl = inst.gl;
    (Object.entries(poseMap) as Array<[ChibiPose, string]>).forEach(([poseId, url]) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (inst.usingVideo) return;
        const tex = uploadTexture(gl, img);
        if (tex) {
          inst.textures[poseId] = tex;
          if (!inst.ready && (poseId === initialPose || poseId === "wave")) {
            inst.ready = true;
            glCanvas.classList.remove("hidden");
            fxCanvas.classList.remove("hidden");
            fallbackImg?.classList.add("hidden");
            renderInstance(inst, 0.016, performance.now() / 1000);
          }
        }
      };
      img.src = url;
    });
  }

  if (!prefersReduced && !rafId && instances.size > 0) {
    rafId = requestAnimationFrame(tick);
  }
}
