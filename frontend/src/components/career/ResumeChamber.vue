<template>
  <section
    class="chamber-module"
    :class="{ dragging: isDragging, hovered: isHovered, active: isParsingOrOptimizing, absorbed: hasAbsorbed }"
    aria-label="3D 简历吸收舱"
    @pointerenter="onHover(true)"
    @pointerleave="onHover(false)"
    @dragover.prevent="onDragOver"
    @dragleave.prevent="onDragLeave"
    @drop.prevent="onDrop"
  >
    <div class="chamber-stage" ref="shellEl">
      <!-- Real Three.js Luxury Industrial 3D Quartz-Glass Chamber -->
      <div ref="chamberCanvasHost" class="chamber-canvas" aria-hidden="true" />

      <!-- Volumetric emerald floor caustic projection under pedestal -->
      <div class="chamber-floor-caustic" :class="{ intense: isParsingOrOptimizing || isDragging }" aria-hidden="true" />

      <!-- Fallback silhouette only if WebGL is unavailable -->
      <div v-if="!webglReady" class="chamber-fallback-glass" aria-hidden="true">
        <div class="cap-top"><span class="plasma-ring" /></div>
        <div class="glass-body">
          <div class="floating-doc">
            <span class="doc-badge">PDF</span>
            <strong>{{ displayFileName }}</strong>
          </div>
        </div>
        <div class="cap-bottom"><span class="plasma-ring" /></div>
      </div>

      <!-- Full-cylinder drag & click hotspot -->
      <input
        ref="fileInput"
        type="file"
        class="sr-only"
        accept=".pdf,.doc,.docx,.txt,.md"
        aria-label="上传简历文件"
        @change="onFileSelect"
      />
      <button
        v-if="store.inputMode === 'upload'"
        type="button"
        class="cylinder-hotspot"
        :disabled="isBusy"
        :aria-label="`点击或拖入简历文件，当前：${displayFileName}`"
        @click="openFilePicker"
      />

      <!-- Zero-Resume Quick Start Popover -->
      <Transition name="quick-pop">
        <form v-if="store.inputMode === 'quick'" class="quick-form" @submit.prevent="store.submitQuickStart()">
          <div class="quick-head">
            <span>无简历极速启动</span>
            <button type="button" class="quick-close" aria-label="返回上传简历" @click="store.inputMode = 'upload'">
              <i class="mdi mdi-close" />
            </button>
          </div>
          <label class="quick-field">
            <span>目标岗位</span>
            <input
              v-model.trim="store.quickForm.targetRole"
              type="text"
              maxlength="40"
              placeholder="如：FDE 工程师 / Java 开发"
              required
              :disabled="isBusy"
            />
          </label>
          <div class="quick-row">
            <label class="quick-field">
              <span>工作年限</span>
              <select v-model="store.quickForm.yearsExperience" :disabled="isBusy">
                <option value="应届/1年以内">应届/1年以内</option>
                <option value="1–3年">1–3年</option>
                <option value="3–8年">3–8年</option>
                <option value="5年以上">5年以上</option>
                <option value="10年以上">10年以上</option>
              </select>
            </label>
            <label class="quick-field">
              <span>城市</span>
              <input
                v-model.trim="store.quickForm.city"
                type="text"
                maxlength="16"
                placeholder="广州"
                :disabled="isBusy"
              />
            </label>
          </div>
          <button type="submit" class="quick-submit" :disabled="isBusy">
            <i :class="isBusy ? 'mdi mdi-loading mdi-spin' : 'mdi mdi-auto-fix'" aria-hidden="true" />
            {{ isBusy ? 'AI 正在解析…' : 'AI 生成并匹配岗位' }}
          </button>
        </form>
      </Transition>

      <!-- Sculpted Obsidian-Emerald Telemetry Status Pill seated cleanly above lower pedestal -->
      <button
        type="button"
        class="chamber-status-pill"
        :class="{ scanning: isParsingOrOptimizing, done: hasAbsorbed }"
        :disabled="isBusy"
        @click="store.inputMode === 'upload' ? openFilePicker() : undefined"
      >
        <span v-if="isParsingOrOptimizing" class="eq-bars" aria-hidden="true">
          <i /><i /><i />
        </span>
        <i v-else-if="hasAbsorbed" class="mdi mdi-check-decagram" aria-hidden="true" />
        <i v-else class="mdi mdi-tray-arrow-down" aria-hidden="true" />
        <span>{{ statusLabel }}</span>
      </button>
    </div>

    <!-- Clean Floating Action Dock beneath the metallic pedestal -->
    <div class="chamber-dock" role="group" aria-label="快捷入口">
      <button
        type="button"
        class="dock-btn"
        :class="{ active: store.inputMode === 'upload' }"
        :disabled="isBusy"
        @click="store.inputMode = 'upload'; openFilePicker()"
      >
        <i class="mdi mdi-file-upload-outline" aria-hidden="true" />
        上传简历
      </button>
      <button
        type="button"
        class="dock-btn"
        :class="{ active: store.inputMode === 'quick' }"
        :disabled="isBusy"
        @click="store.inputMode = store.inputMode === 'quick' ? 'upload' : 'quick'"
      >
        <i class="mdi mdi-lightning-bolt-outline" aria-hidden="true" />
        无简历速投
      </button>
      <button
        v-if="store.phase === 'idle' || store.phase === 'failed'"
        type="button"
        class="dock-btn accent"
        :disabled="isBusy"
        @click="store.submitSampleResume()"
      >
        <i class="mdi mdi-sparkles" aria-hidden="true" />
        试用示例.pdf
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import gsap from 'gsap';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';

const store = useCareerWorkspaceStore();
const fileInput = ref<HTMLInputElement | null>(null);
const chamberCanvasHost = ref<HTMLElement | null>(null);
const shellEl = ref<HTMLElement | null>(null);
const isDragging = ref(false);
const isHovered = ref(false);
const webglReady = ref(false);

const isBusy = computed(() => ['absorbing', 'parsing', 'optimizing', 'launching'].includes(store.phase));
const isParsingOrOptimizing = computed(() => ['absorbing', 'parsing', 'optimizing'].includes(store.phase));
const hasAbsorbed = computed(() => store.hasResumeReady);
const displayFileName = computed(() => store.uploadedFileName || '简历.pdf');

const statusLabel = computed(() => {
  if (store.phase === 'absorbing') return '舱门已开启 · 吸入中';
  if (store.phase === 'parsing') return 'AI 量子解析中 ...';
  if (store.phase === 'optimizing') return `数据重塑 ${store.optimizationProgress}%`;
  if (store.hasResumeReady) return `已解析 · ${displayFileName.value}`;
  if (isDragging.value) return '松开即可吸入解析舱';
  if (isHovered.value) return '点击或拖入 PDF 简历';
  return '拖入简历.pdf';
});

function openFilePicker() {
  fileInput.value?.click();
}

function onHover(state: boolean) {
  isHovered.value = state;
  animateCapAperture(state || isDragging.value || isParsingOrOptimizing.value);
}

function onDragOver() {
  if (isBusy.value) return;
  isDragging.value = true;
  animateCapAperture(true);
}

function onDragLeave() {
  isDragging.value = false;
  animateCapAperture(isHovered.value || isParsingOrOptimizing.value);
}

function onDrop(event: DragEvent) {
  isDragging.value = false;
  if (isBusy.value) return;
  const file = event.dataTransfer?.files?.[0];
  if (file) {
    store.inputMode = 'upload';
    void store.submitResumeFile(file);
  }
}

function onFileSelect(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) void store.submitResumeFile(file);
  input.value = '';
}

// --- Luxury Industrial 3D Quantum-Glass Chamber (Three.js PBR + GLSL) ---
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let envRT: THREE.WebGLRenderTarget | null = null;
let rafId: number | null = null;
let resizeObserver: ResizeObserver | null = null;

let chamberRoot: THREE.Group | null = null;
let topCapGroup: THREE.Group | null = null;
let docGroup: THREE.Group | null = null;
let docFrontMat: THREE.MeshBasicMaterial | null = null;
let docTexture: THREE.CanvasTexture | null = null;
let hudRingTexture: THREE.CanvasTexture | null = null;

let scanCurtain: THREE.Mesh | null = null;
let scanBeamRing: THREE.Mesh | null = null;
let hudDialTop: THREE.Mesh | null = null;
let hudDialBottom: THREE.Mesh | null = null;
let gyroRingA: THREE.Mesh | null = null;
let gyroRingB: THREE.Mesh | null = null;
let topHaloGroup: THREE.Group | null = null;
let bottomHaloGroup: THREE.Group | null = null;

let coneUniforms: { uIntensity: THREE.IUniform<number>; uTime: THREE.IUniform<number> } | null = null;
let glassUniforms: { uEnergy: THREE.IUniform<number>; uHover: THREE.IUniform<number>; uTime: THREE.IUniform<number> } | null = null;
let helixUniforms: { uTime: THREE.IUniform<number>; uSpeed: THREE.IUniform<number>; uIntensity: THREE.IUniform<number>; uPixelRatio: THREE.IUniform<number> } | null = null;

let pointerX = 0;
let pointerY = 0;
const clock = new THREE.Clock();

function onChamberPointer(e: PointerEvent) {
  if (store.reducedMotion) return;
  pointerX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
  pointerY = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
}

function animateCapAperture(open: boolean) {
  if (!topCapGroup || store.reducedMotion) return;
  gsap.to(topCapGroup.position, {
    y: open ? 2.18 : 1.98,
    duration: open ? 0.55 : 0.72,
    ease: open ? 'power3.out' : 'elastic.out(1, 0.7)',
    overwrite: 'auto',
  });
}

// Volumetric emerald plasma god-ray shaft inside the cylinder
const VOLUMETRIC_CONE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const VOLUMETRIC_CONE_FRAG = /* glsl */ `
  uniform float uIntensity;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float edgeFade = pow(abs(dot(n, v)), 1.55);

    float topShaft = pow(smoothstep(0.28, 1.0, vUv.y), 2.1);
    float bottomShaft = pow(smoothstep(0.72, 0.0, vUv.y), 2.2);
    float causticBand = 0.86 + 0.14 * sin(vUv.x * 24.0 + uTime * 1.4) * sin(vUv.y * 10.0 - uTime * 2.2);

    vec3 col = mix(vec3(0.0, 0.84, 0.50), vec3(0.84, 1.0, 0.94), max(topShaft, bottomShaft) * 0.72);
    float alpha = (topShaft * 0.44 + bottomShaft * 0.38) * edgeFade * causticBand * uIntensity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// Thick studio quartz-glass wall shader with fluted specular softboxes + animated caustic shimmer
const GLASS_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GLASS_FRAG = /* glsl */ `
  uniform float uEnergy;
  uniform float uHover;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float fresnel = pow(1.0 - abs(dot(n, v)), 2.5);

    // Studio softbox crisp vertical glass highlights on left & right walls
    float barLeft = exp(-pow((vUv.x - 0.12) * 24.0, 2.0)) * 0.78
                  + exp(-pow((vUv.x - 0.19) * 42.0, 2.0)) * 0.34;
    float barRight = exp(-pow((vUv.x - 0.87) * 26.0, 2.0)) * 0.68
                   + exp(-pow((vUv.x - 0.80) * 44.0, 2.0)) * 0.28;
    float specular = barLeft + barRight;

    // Delicate animated emerald caustic wave sliding gently across glass wall
    float caustic = pow(max(0.0, sin(vUv.y * 14.0 - uTime * 1.8 + sin(vUv.x * 12.0) * 0.7)), 6.0) * 0.18 * (0.4 + uEnergy * 0.8);

    // Emerald refractive edge bounce near top & bottom metallic collars
    float capGlow = (exp(-pow((vUv.y - 0.975) * 11.0, 2.0)) + exp(-pow((vUv.y - 0.025) * 11.0, 2.0))) * (0.55 + uEnergy * 0.65);

    // Subtle dark titanium rim depth right at the outermost silhouette edge for thick-quartz realism
    float thickEdge = smoothstep(0.68, 0.96, fresnel);
    vec3 edgeTint = mix(vec3(0.76, 0.92, 0.90), vec3(0.0, 0.86, 0.52), clamp(capGlow * 0.68 + uHover * 0.28 + caustic, 0.0, 1.0));
    vec3 col = mix(edgeTint, vec3(1.0), clamp(fresnel * 0.76 + specular * 0.96, 0.0, 1.0));
    col = mix(col, vec3(0.55, 0.74, 0.72), thickEdge * 0.24);

    float alpha = clamp(0.04 + fresnel * 0.56 + specular * 0.44 + capGlow * 0.30 + caustic, 0.03, 0.84);
    gl_FragColor = vec4(col, alpha);
  }
`;

// Double-helix emerald data vortex particles rising around the floating 3D PDF tablet
const HELIX_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uIntensity;
  uniform float uPixelRatio;

  attribute float aPhase;
  attribute float aStrand;
  attribute float aRadius;
  attribute float aSize;

  varying float vAlpha;
  varying float vHot;

  void main() {
    float t = fract(aPhase + uTime * uSpeed);
    float y = mix(-1.62, 1.62, t);
    float angle = t * 12.566 + uTime * (1.2 + uSpeed * 4.5) + aStrand * 3.14159;

    // Slight hourglass pinch near center resume tablet
    float waist = 0.86 + 0.18 * abs(y / 1.62);
    float r = aRadius * waist;
    vec3 pos = vec3(cos(angle) * r, y, sin(angle) * r);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float fade = smoothstep(0.0, 0.16, t) * smoothstep(1.0, 0.84, t);
    float twinkle = 0.65 + 0.35 * sin(uTime * 6.0 + aPhase * 30.0);
    gl_PointSize = clamp(aSize * twinkle * uPixelRatio * (16.0 / max(-mvPos.z, 1.0)), 2.0, 22.0);
    vAlpha = fade * twinkle * uIntensity;
    vHot = aStrand;
  }
`;

const HELIX_FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vHot;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.0, d);
    float core = smoothstep(0.22, 0.0, d);
    vec3 base = mix(vec3(0.0, 0.86, 0.52), vec3(0.62, 1.0, 0.88), vHot * 0.55 + core * 0.45);
    vec3 col = mix(base, vec3(1.0), core * 0.72);
    gl_FragColor = vec4(col, soft * vAlpha);
  }
`;

// Crisp rounded-corner holographic resume face texture (alpha masked to match beveled 3D slab!)
function renderResumeCardTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 640);

  const r = 46;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 616, r);
  ctx.clip();

  // Frosted pearl-white ceramic gradient
  const grad = ctx.createLinearGradient(0, 0, 512, 640);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, '#f6fcf9');
  grad.addColorStop(1, '#dcf3ea');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 640);

  // Subtle folded top-right translucent corner
  ctx.beginPath();
  ctx.moveTo(378, 12);
  ctx.lineTo(500, 134);
  ctx.lineTo(378, 134);
  ctx.closePath();
  ctx.fillStyle = '#c4ebd9';
  ctx.fill();

  // Top emerald micro status dots
  ctx.fillStyle = '#00c875';
  ctx.beginPath();
  ctx.arc(62, 64, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 200, 117, 0.35)';
  ctx.beginPath();
  ctx.arc(88, 64, 8, 0, Math.PI * 2);
  ctx.fill();

  // Soft emerald icon card backdrop
  ctx.fillStyle = 'rgba(0, 200, 117, 0.11)';
  ctx.beginPath();
  ctx.roundRect(150, 132, 212, 152, 30);
  ctx.fill();

  // Glossy emerald PDF seal
  const pillGrad = ctx.createLinearGradient(176, 174, 336, 246);
  pillGrad.addColorStop(0, '#14e38c');
  pillGrad.addColorStop(1, '#009152');
  ctx.fillStyle = pillGrad;
  ctx.beginPath();
  ctx.roundRect(178, 176, 156, 70, 18);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 36px Inter, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PDF', 256, 213);

  // High-contrast dark title
  const shortLabel = label.length > 11 ? `${label.slice(0, 10)}…` : label;
  ctx.fillStyle = '#0d262c';
  ctx.font = shortLabel.length > 7
    ? '700 35px Inter, "PingFang SC", sans-serif'
    : '800 44px Inter, "PingFang SC", sans-serif';
  ctx.fillText(shortLabel, 256, 344, 396);

  // Sculpted structured resume bars (with emerald accent bar)
  ctx.fillStyle = '#00c875';
  ctx.beginPath();
  ctx.roundRect(112, 412, 92, 16, 8);
  ctx.fill();

  ctx.fillStyle = 'rgba(16, 42, 48, 0.16)';
  ctx.beginPath();
  ctx.roundRect(216, 412, 184, 16, 8);
  ctx.roundRect(112, 454, 288, 16, 8);
  ctx.roundRect(152, 496, 208, 16, 8);
  ctx.fill();

  // Crisp luminous border
  ctx.strokeStyle = 'rgba(0, 200, 117, 0.32)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(14, 14, 484, 612, r - 2);
  ctx.stroke();

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Precision circular holographic HUD calibration dial texture
function createHudDialTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 256;

  // Segmented precision emerald outer arcs
  ctx.strokeStyle = 'rgba(0, 232, 135, 0.72)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    const start = i * (Math.PI / 2) + 0.18;
    const end = start + Math.PI / 2 - 0.36;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, start, end);
    ctx.stroke();
  }

  // Fine radial calibration ticks
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2;
    const major = i % 6 === 0;
    const r0 = major ? 186 : 196;
    const r1 = 210;
    ctx.strokeStyle = major ? 'rgba(216, 255, 238, 0.92)' : 'rgba(0, 218, 128, 0.42)';
    ctx.lineWidth = major ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
    ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPrecisionTitaniumCap(isTop: boolean): THREE.LatheGeometry {
  // Multi-tiered precision CNC-machined aerospace aluminum/titanium bevels
  const pts: THREE.Vector2[] = isTop
    ? [
        new THREE.Vector2(0.0, 0.30),
        new THREE.Vector2(0.98, 0.30),
        new THREE.Vector2(1.06, 0.25),
        new THREE.Vector2(1.06, 0.18),
        new THREE.Vector2(1.26, 0.16),
        new THREE.Vector2(1.36, 0.10),
        new THREE.Vector2(1.44, 0.04),
        new THREE.Vector2(1.44, -0.05),
        new THREE.Vector2(1.40, -0.08),
        new THREE.Vector2(1.44, -0.11),
        new THREE.Vector2(1.44, -0.19),
        new THREE.Vector2(1.35, -0.24),
        new THREE.Vector2(1.16, -0.24),
        new THREE.Vector2(1.10, -0.14),
        new THREE.Vector2(0.0, -0.14),
      ]
    : [
        new THREE.Vector2(0.0, 0.16),
        new THREE.Vector2(1.12, 0.16),
        new THREE.Vector2(1.18, 0.24),
        new THREE.Vector2(1.36, 0.24),
        new THREE.Vector2(1.45, 0.18),
        new THREE.Vector2(1.45, 0.08),
        new THREE.Vector2(1.41, 0.05),
        new THREE.Vector2(1.46, 0.01),
        new THREE.Vector2(1.46, -0.08),
        new THREE.Vector2(1.58, -0.15),
        new THREE.Vector2(1.58, -0.27),
        new THREE.Vector2(1.50, -0.32),
        new THREE.Vector2(0.0, -0.32),
      ];
  return new THREE.LatheGeometry(pts, 80);
}

function createPlasmaAperture(): THREE.Group {
  const group = new THREE.Group();

  // Deep obsidian-emerald optical reflector cavity
  const cavity = new THREE.Mesh(
    new THREE.CircleGeometry(1.12, 64),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#06241b'),
      metalness: 0.82,
      roughness: 0.16,
    }),
  );
  cavity.rotation.x = -Math.PI / 2;
  group.add(cavity);

  // Brushed dark-titanium inner turbine ring
  const irisRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.055, 16, 64),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1a3b36'),
      metalness: 0.88,
      roughness: 0.22,
    }),
  );
  irisRing.rotation.x = Math.PI / 2;
  irisRing.position.y = 0.02;
  group.add(irisRing);

  // Outer vibrant emerald plasma bloom ring
  const outerBloom = new THREE.Mesh(
    new THREE.TorusGeometry(0.66, 0.105, 22, 64),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#00EB89'),
      transparent: true,
      opacity: 0.92,
    }),
  );
  outerBloom.rotation.x = Math.PI / 2;
  outerBloom.position.y = 0.03;
  group.add(outerBloom);

  // Pure white-mint hot plasma filament core
  const innerCore = new THREE.Mesh(
    new THREE.TorusGeometry(0.66, 0.042, 16, 64),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#F2FFF9'),
    }),
  );
  innerCore.rotation.x = Math.PI / 2;
  innerCore.position.y = 0.05;
  group.add(innerCore);

  return group;
}

function initChamber3D() {
  if (!chamberCanvasHost.value) return;
  try {
    const width = Math.max(chamberCanvasHost.value.clientWidth, 280);
    const height = Math.max(chamberCanvasHost.value.clientHeight, 380);

    renderer = new THREE.WebGLRenderer({
      antialias: store.performanceTier !== 'low',
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, store.performanceTier === 'high' ? 2 : 1.5));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    chamberCanvasHost.value.appendChild(renderer.domElement);

    scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    camera = new THREE.PerspectiveCamera(31, width / height, 0.1, 50);
    camera.position.set(0, 0.64, 8.85);
    camera.lookAt(0, -0.02, 0);

    // Sculpted 3-point + emerald core studio lighting
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(4.5, 6.5, 6);
    scene.add(keyLight);

    const coolRim = new THREE.DirectionalLight(0xcbe8ee, 1.5);
    coolRim.position.set(-5.5, 3, -3);
    scene.add(coolRim);

    const topEmerald = new THREE.PointLight(0x00eb89, 5.2, 10);
    topEmerald.position.set(0, 1.62, 0.45);
    scene.add(topEmerald);

    const bottomEmerald = new THREE.PointLight(0x00eb89, 4.8, 10);
    bottomEmerald.position.set(0, -1.62, 0.45);
    scene.add(bottomEmerald);

    chamberRoot = new THREE.Group();
    scene.add(chamberRoot);

    // High-contrast anodized brushed silver-titanium material
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#dfe9ec'),
      metalness: 0.90,
      roughness: 0.16,
      envMapIntensity: 1.55,
    });

    const darkChromeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#32484d'),
      metalness: 0.92,
      roughness: 0.22,
      envMapIntensity: 1.35,
    });

    const glowingSeamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38ffab'),
      transparent: true,
      opacity: 0.88,
    });

    // --- TOP CAP ASSEMBLY (levitates open smoothly on hover/drag!) ---
    topCapGroup = new THREE.Group();
    topCapGroup.position.y = 1.98;

    const topCap = new THREE.Mesh(createPrecisionTitaniumCap(true), titaniumMat);
    topCapGroup.add(topCap);

    // Recessed dark-chrome accent crown band
    const topDarkBand = new THREE.Mesh(new THREE.CylinderGeometry(1.09, 1.12, 0.08, 64), darkChromeMat);
    topDarkBand.position.y = 0.21;
    topCapGroup.add(topDarkBand);

    // Optical-fiber glowing emerald seam milled into top collar
    const topSeam = new THREE.Mesh(new THREE.TorusGeometry(1.425, 0.022, 14, 72), glowingSeamMat);
    topSeam.rotation.x = Math.PI / 2;
    topSeam.position.y = -0.08;
    topCapGroup.add(topSeam);

    topHaloGroup = createPlasmaAperture();
    topHaloGroup.position.y = -0.20;
    topHaloGroup.rotation.x = Math.PI;
    topCapGroup.add(topHaloGroup);

    chamberRoot.add(topCapGroup);

    // --- BOTTOM PEDESTAL ASSEMBLY ---
    const bottomCapGroup = new THREE.Group();
    bottomCapGroup.position.y = -1.96;

    const bottomCap = new THREE.Mesh(createPrecisionTitaniumCap(false), titaniumMat);
    bottomCapGroup.add(bottomCap);

    const bottomDarkCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.54, 0.06, 64), darkChromeMat);
    bottomDarkCollar.position.y = -0.12;
    bottomCapGroup.add(bottomDarkCollar);

    const bottomSeam = new THREE.Mesh(new THREE.TorusGeometry(1.44, 0.022, 14, 72), glowingSeamMat);
    bottomSeam.rotation.x = Math.PI / 2;
    bottomSeam.position.y = 0.05;
    bottomCapGroup.add(bottomSeam);

    bottomHaloGroup = createPlasmaAperture();
    bottomHaloGroup.position.y = 0.18;
    bottomCapGroup.add(bottomHaloGroup);

    chamberRoot.add(bottomCapGroup);

    // --- 3 ULTRA-SLENDER ARCHITECTURAL CHROME MICRO-PILLARS (rear azimuths for true industrial 3D depth) ---
    const pillarGeo = new THREE.CylinderGeometry(0.036, 0.036, 3.68, 16);
    const pillarAngles = [Math.PI * 0.82, Math.PI * 1.18, Math.PI * 1.5];
    pillarAngles.forEach((ang) => {
      const pillar = new THREE.Mesh(pillarGeo, titaniumMat);
      pillar.position.set(Math.cos(ang) * 1.37, 0.0, Math.sin(ang) * 1.37);
      chamberRoot!.add(pillar);
    });

    // --- PRECISION ROTATING HOLOGRAPHIC HUD CALIBRATION DIALS ---
    hudRingTexture = createHudDialTexture();
    const hudMat = new THREE.MeshBasicMaterial({
      map: hudRingTexture,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    hudDialTop = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 2.26), hudMat);
    hudDialTop.rotation.x = -Math.PI / 2;
    hudDialTop.position.y = 1.48;
    chamberRoot.add(hudDialTop);

    hudDialBottom = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 2.26), hudMat.clone());
    hudDialBottom.rotation.x = -Math.PI / 2;
    hudDialBottom.position.y = -1.48;
    chamberRoot.add(hudDialBottom);

    // --- VOLUMETRIC EMERALD PLASMA LIGHT SHAFT ---
    coneUniforms = {
      uIntensity: { value: 0.9 },
      uTime: { value: 0 },
    };
    const lightShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.94, 1.04, 3.54, 48, 1, true),
      new THREE.ShaderMaterial({
        vertexShader: VOLUMETRIC_CONE_VERT,
        fragmentShader: VOLUMETRIC_CONE_FRAG,
        uniforms: coneUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    chamberRoot.add(lightShaft);

    // --- DOUBLE-HELIX EMERALD DATA VORTEX PARTICLES ---
    const hCount = store.performanceTier === 'high' ? 180 : store.performanceTier === 'medium' ? 96 : 36;
    const hGeo = new THREE.BufferGeometry();
    const hPos = new Float32Array(hCount * 3);
    const hPhase = new Float32Array(hCount);
    const hStrand = new Float32Array(hCount);
    const hRadius = new Float32Array(hCount);
    const hSize = new Float32Array(hCount);
    for (let i = 0; i < hCount; i++) {
      hPhase[i] = Math.random();
      hStrand[i] = i % 2;
      hRadius[i] = 0.88 + (Math.random() - 0.5) * 0.24;
      hSize[i] = 2.6 + Math.random() * 4.4;
    }
    hGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3));
    hGeo.setAttribute('aPhase', new THREE.BufferAttribute(hPhase, 1));
    hGeo.setAttribute('aStrand', new THREE.BufferAttribute(hStrand, 1));
    hGeo.setAttribute('aRadius', new THREE.BufferAttribute(hRadius, 1));
    hGeo.setAttribute('aSize', new THREE.BufferAttribute(hSize, 1));

    helixUniforms = {
      uTime: { value: 0 },
      uSpeed: { value: 0.14 },
      uIntensity: { value: 0.72 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };
    const helixPoints = new THREE.Points(
      hGeo,
      new THREE.ShaderMaterial({
        vertexShader: HELIX_VERT,
        fragmentShader: HELIX_FRAG,
        uniforms: helixUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    chamberRoot.add(helixPoints);

    // --- SCULPTED 3D BEVELED HOLOGRAPHIC RESUME TABLET ---
    docGroup = new THREE.Group();
    docGroup.position.set(0, 0.18, 0.08);
    docGroup.rotation.set(0.06, 0.34, -0.04);

    const slabGeo = new RoundedBoxGeometry(1.56, 1.96, 0.13, 6, 0.11);
    const slabMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#eefaf5'),
      emissive: new THREE.Color('#00c875'),
      emissiveIntensity: 0.08,
      roughness: 0.10,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    docGroup.add(slab);

    docTexture = renderResumeCardTexture(displayFileName.value);
    docFrontMat = new THREE.MeshBasicMaterial({
      map: docTexture,
      transparent: true,
      toneMapped: false,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 1.88), docFrontMat);
    facePlane.position.z = 0.068;
    docGroup.add(facePlane);

    const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 1.88), docFrontMat);
    backPlane.position.z = -0.068;
    backPlane.rotation.y = Math.PI;
    docGroup.add(backPlane);

    chamberRoot.add(docGroup);

    // --- DUAL COUNTER-ROTATING PRECISION GYRO RINGS ---
    gyroRingA = new THREE.Mesh(
      new THREE.TorusGeometry(1.08, 0.013, 12, 72),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#6effc6'),
        transparent: true,
        opacity: 0.52,
      }),
    );
    gyroRingA.position.y = 0.18;
    gyroRingA.rotation.set(1.16, 0.32, 0.18);
    chamberRoot.add(gyroRingA);

    gyroRingB = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.010, 12, 72),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffffff'),
        transparent: true,
        opacity: 0.42,
      }),
    );
    gyroRingB.position.y = 0.18;
    gyroRingB.rotation.set(-1.02, -0.44, 0.28);
    chamberRoot.add(gyroRingB);

    // --- VOLUMETRIC LASER SCAN CURTAIN & RING (lights up during parsing/optimizing) ---
    scanBeamRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.036, 16, 64),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#66ffc1'),
        transparent: true,
        opacity: 0,
      }),
    );
    scanBeamRing.rotation.x = Math.PI / 2;
    chamberRoot.add(scanBeamRing);

    scanCurtain = new THREE.Mesh(
      new THREE.CircleGeometry(1.20, 48),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#00eb89'),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    scanCurtain.rotation.x = Math.PI / 2;
    chamberRoot.add(scanCurtain);

    // --- DOUBLE-WALLED CRYSTAL QUARTZ GLASS CYLINDER ---
    const innerGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.27, 1.27, 3.64, 56, 1, true),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#9ff7d4'),
        transparent: true,
        opacity: 0.075,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    chamberRoot.add(innerGlass);

    glassUniforms = {
      uEnergy: { value: 0.56 },
      uHover: { value: 0 },
      uTime: { value: 0 },
    };
    const outerGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.34, 1.34, 3.68, 72, 1, true),
      new THREE.ShaderMaterial({
        vertexShader: GLASS_VERT,
        fragmentShader: GLASS_FRAG,
        uniforms: glassUniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
      }),
    );
    chamberRoot.add(outerGlass);

    webglReady.value = true;

    resizeObserver = new ResizeObserver(() => {
      if (!renderer || !camera || !chamberCanvasHost.value) return;
      const w = Math.max(chamberCanvasHost.value.clientWidth, 220);
      const h = Math.max(chamberCanvasHost.value.clientHeight, 300);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(chamberCanvasHost.value);

    animateChamber();
  } catch {
    webglReady.value = false;
  }
}

function animateChamber() {
  rafId = window.requestAnimationFrame(animateChamber);
  if (!renderer || !scene || !camera) return;

  const delta = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsedTime();
  const scanning = isParsingOrOptimizing.value;
  const reduced = store.reducedMotion;

  if (glassUniforms) {
    glassUniforms.uTime.value = t;
    const targetEnergy = scanning ? 1.15 : store.hasResumeReady ? 0.82 : 0.55;
    glassUniforms.uEnergy.value += (targetEnergy - glassUniforms.uEnergy.value) * Math.min(1, delta * 4);
    const targetHover = isDragging.value || isHovered.value ? 1.0 : 0.0;
    glassUniforms.uHover.value += (targetHover - glassUniforms.uHover.value) * Math.min(1, delta * 6);
  }

  if (coneUniforms) {
    coneUniforms.uTime.value = t;
    const targetIntensity = scanning ? 1.38 : isHovered.value ? 1.05 : 0.88;
    coneUniforms.uIntensity.value += (targetIntensity - coneUniforms.uIntensity.value) * Math.min(1, delta * 4);
  }

  if (helixUniforms) {
    helixUniforms.uTime.value = t;
    const targetSpd = reduced ? 0.02 : scanning ? 0.48 : isHovered.value ? 0.22 : 0.13;
    helixUniforms.uSpeed.value += (targetSpd - helixUniforms.uSpeed.value) * Math.min(1, delta * 3.5);
    const targetInt = scanning ? 1.0 : isHovered.value ? 0.85 : 0.65;
    helixUniforms.uIntensity.value += (targetInt - helixUniforms.uIntensity.value) * Math.min(1, delta * 4);
  }

  if (docGroup) {
    docGroup.visible = store.inputMode !== 'quick' || store.phase !== 'idle';
    if (!reduced) {
      docGroup.position.y = 0.2 + Math.sin(t * (scanning ? 3.2 : 1.55)) * (scanning ? 0.14 : 0.08);
      docGroup.rotation.y = scanning ? 0.34 + t * 1.6 : 0.34 + Math.sin(t * 0.85) * 0.16 + pointerX * 0.18;
      docGroup.rotation.x = 0.06 - pointerY * 0.09;
    }
  }

  if (hudDialTop && hudDialBottom && !reduced) {
    const hudSpin = scanning ? 1.25 : 0.24;
    hudDialTop.rotation.z += delta * hudSpin;
    hudDialBottom.rotation.z -= delta * (hudSpin * 0.85);
  }

  if (gyroRingA && gyroRingB && !reduced) {
    const spin = scanning ? 2.4 : isHovered.value ? 0.85 : 0.45;
    gyroRingA.rotation.z += delta * spin;
    gyroRingA.rotation.x = 1.16 + Math.sin(t * 0.9) * 0.18;
    gyroRingB.rotation.z -= delta * (spin * 1.25);
    gyroRingB.rotation.y += delta * (spin * 0.62);
    (gyroRingA.material as THREE.MeshBasicMaterial).opacity = scanning ? 0.88 : isHovered.value ? 0.68 : 0.46;
    (gyroRingB.material as THREE.MeshBasicMaterial).opacity = scanning ? 0.72 : isHovered.value ? 0.56 : 0.36;
  }

  if (scanBeamRing && scanCurtain) {
    const ringMat = scanBeamRing.material as THREE.MeshBasicMaterial;
    const curtainMat = scanCurtain.material as THREE.MeshBasicMaterial;
    if (scanning && !reduced) {
      const scanY = Math.sin(t * 3.1) * 1.38;
      scanBeamRing.position.y = scanY;
      scanCurtain.position.y = scanY;
      ringMat.opacity = 0.88 + Math.sin(t * 7.5) * 0.12;
      curtainMat.opacity = 0.22;
    } else {
      ringMat.opacity += (0 - ringMat.opacity) * Math.min(1, delta * 6);
      curtainMat.opacity += (0 - curtainMat.opacity) * Math.min(1, delta * 6);
    }
  }

  if (topHaloGroup && bottomHaloGroup && !reduced) {
    const pulse = 1 + Math.sin(t * (scanning ? 4.6 : 2.1)) * 0.045;
    topHaloGroup.scale.set(pulse, 1, pulse);
    bottomHaloGroup.scale.set(pulse, 1, pulse);
  }

  if (!reduced && camera) {
    const targetCamX = pointerX * 0.32;
    const targetCamY = 0.64 - pointerY * 0.2;
    camera.position.x += (targetCamX - camera.position.x) * Math.min(1, delta * 3.5);
    camera.position.y += (targetCamY - camera.position.y) * Math.min(1, delta * 3.5);
    camera.lookAt(0, -0.02, 0);
  }

  renderer.render(scene, camera);
}

watch(displayFileName, (nextName) => {
  if (!docFrontMat) return;
  docTexture?.dispose();
  docTexture = renderResumeCardTexture(nextName);
  docFrontMat.map = docTexture;
  docFrontMat.needsUpdate = true;
});

watch(
  () => store.phase,
  (nextPhase) => {
    animateCapAperture(['absorbing', 'parsing', 'optimizing'].includes(nextPhase) || isHovered.value);
    if (nextPhase === 'absorbing' && !store.reducedMotion && shellEl.value) {
      gsap.fromTo(
        shellEl.value,
        { scale: 1.035 },
        { scale: 1, duration: 0.65, ease: 'elastic.out(1, 0.55)' },
      );
      if (docGroup) {
        gsap.fromTo(docGroup.position, { y: 2.15 }, { y: 0.2, duration: 0.65, ease: 'power3.out' });
      }
    }
  },
);

onMounted(() => {
  initChamber3D();
  window.addEventListener('pointermove', onChamberPointer, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onChamberPointer);
  if (rafId !== null) window.cancelAnimationFrame(rafId);
  resizeObserver?.disconnect();
  docTexture?.dispose();
  hudRingTexture?.dispose();
  envRT?.dispose();
  if (renderer) {
    renderer.dispose();
    renderer.domElement.remove();
  }
});
</script>

<style scoped lang="scss">
.chamber-module {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 0;
  height: 100%;
}

.chamber-stage {
  position: relative;
  width: min(100%, 356px);
  height: clamp(430px, 53vh, 526px);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 280ms ease, filter 280ms ease;
}

.chamber-module.dragging .chamber-stage {
  transform: scale(1.03);
  filter: drop-shadow(0 0 36px rgb(0 220 130 / 48%));
}

.chamber-canvas {
  position: absolute;
  inset: -18px -26px -14px;
  z-index: 1;
  pointer-events: none;
}

.chamber-canvas :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.chamber-floor-caustic {
  position: absolute;
  bottom: 4px;
  left: 50%;
  width: 84%;
  height: 44px;
  transform: translateX(-50%);
  border-radius: 50%;
  background:
    radial-gradient(ellipse at center, rgb(0 232 135 / 44%) 0%, rgb(16 42 48 / 16%) 46%, transparent 74%);
  filter: blur(10px);
  pointer-events: none;
  z-index: 0;
  transition: opacity 320ms ease, transform 320ms ease;
}

.chamber-floor-caustic.intense {
  transform: translateX(-50%) scale(1.14);
  background:
    radial-gradient(ellipse at center, rgb(0 240 142 / 64%) 0%, rgb(0 180 105 / 22%) 48%, transparent 76%);
}

.cylinder-hotspot {
  position: absolute;
  inset: 26px 34px 72px;
  z-index: 2;
  border: 0;
  border-radius: 26px;
  background: transparent;
  cursor: pointer;
}

.cylinder-hotspot:disabled {
  cursor: default;
}

.chamber-fallback-glass {
  position: absolute;
  inset: 20px 32px 24px;
  z-index: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  border-radius: 28px;
  border: 1.5px solid rgb(255 255 255 / 80%);
  background: linear-gradient(135deg, rgb(255 255 255 / 35%), rgb(216 247 233 / 24%));
  overflow: hidden;
  pointer-events: none;
}

.cap-top,
.cap-bottom {
  height: 38px;
  background: linear-gradient(90deg, #c2d1d3 0%, #f8fbfc 36%, #dce6e8 68%, #b3c4c7 100%);
  display: grid;
  place-items: center;
}

.plasma-ring {
  width: 56%;
  height: 10px;
  border-radius: 999px;
  background: radial-gradient(circle, #b0ffe0 0%, #00c875 65%, transparent 100%);
}

.glass-body {
  flex: 1;
  display: grid;
  place-items: center;
}

.floating-doc {
  width: 112px;
  padding: 18px 12px;
  border-radius: 16px;
  background: #ffffff;
  box-shadow: 0 12px 26px rgb(16 42 48 / 14%);
  display: grid;
  justify-items: center;
  gap: 8px;
}

.doc-badge {
  padding: 3px 10px;
  border-radius: 6px;
  background: #00a862;
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
}

.floating-doc strong {
  color: #102a30;
  font-size: 13px;
}

.quick-form {
  position: relative;
  z-index: 4;
  width: calc(100% - 56px);
  max-width: 248px;
  margin-bottom: 42px;
  padding: 14px;
  border-radius: 20px;
  border: 1.5px solid rgb(255 255 255 / 92%);
  background: rgb(255 255 255 / 90%);
  backdrop-filter: blur(22px);
  box-shadow: 0 20px 40px rgb(16 42 48 / 15%), 0 0 28px rgb(0 200 117 / 18%);
  display: grid;
  gap: 9px;
}

.quick-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #008c50;
  font-size: 12px;
  font-weight: 750;
}

.quick-close {
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: 50%;
  background: rgb(16 42 48 / 7%);
  color: #466166;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.quick-field {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.quick-field span {
  color: #466166;
  font-size: 11px;
  font-weight: 650;
}

.quick-field input,
.quick-field select {
  width: 100%;
  min-width: 0;
  height: 34px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid rgb(16 42 48 / 14%);
  background: #ffffff;
  color: #102a30;
  font-size: 12px;
  outline: none;
}

.quick-field input:focus,
.quick-field select:focus {
  border-color: #00c875;
  box-shadow: 0 0 0 3px rgb(0 200 117 / 16%);
}

.quick-row {
  display: grid;
  grid-template-columns: 1.25fr 0.9fr;
  gap: 8px;
}

.quick-submit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(135deg, #00d27b, #008c50);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 18px rgb(0 140 80 / 28%);
}

.chamber-status-pill {
  position: absolute;
  bottom: 58px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 184px;
  max-width: 80%;
  height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid rgb(168 255 220 / 54%);
  background: linear-gradient(180deg, rgb(18 52 46 / 74%) 0%, rgb(9 32 32 / 88%) 100%);
  backdrop-filter: blur(18px);
  color: #f4fff9;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  box-shadow:
    0 14px 28px rgb(0 45 32 / 28%),
    0 0 26px rgb(0 220 130 / 28%),
    inset 0 1px 0 rgb(255 255 255 / 34%);
  transition: transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease;
}

.chamber-status-pill:hover:not(:disabled) {
  transform: translateX(-50%) translateY(-2px);
  border-color: rgb(116 255 202 / 82%);
  box-shadow: 0 16px 34px rgb(0 160 92 / 38%), inset 0 1px 0 rgb(255 255 255 / 44%);
}

.chamber-status-pill span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chamber-status-pill.done i {
  color: #4affb5;
}

/* Animated audio-like telemetry equalizer bars while AI parses */
.eq-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2.5px;
  height: 14px;
}

.eq-bars i {
  display: block;
  width: 2.8px;
  height: 100%;
  border-radius: 999px;
  background: #4affb5;
  animation: eq-bounce 780ms ease-in-out infinite;
}

.eq-bars i:nth-child(2) {
  animation-delay: 160ms;
}

.eq-bars i:nth-child(3) {
  animation-delay: 320ms;
}

.chamber-dock {
  position: relative;
  z-index: 4;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin-top: -10px;
}

.dock-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 92%);
  background: rgb(255 255 255 / 78%);
  backdrop-filter: blur(14px);
  color: #325056;
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
  transition: background 160ms ease, border-color 160ms ease, color 160ms ease, transform 160ms ease;
}

.dock-btn:hover:not(:disabled) {
  background: rgb(255 255 255 / 98%);
  border-color: rgb(0 200 117 / 52%);
  color: #007d48;
  transform: translateY(-1px);
}

.dock-btn.active {
  border-color: #00c875;
  background: #e1faee;
  color: #007a46;
}

.dock-btn.accent {
  border: 0;
  background: linear-gradient(135deg, #00d47d, #008c50);
  color: #ffffff;
  box-shadow: 0 6px 16px rgb(0 140 80 / 28%);
}

.dock-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.quick-pop-enter-active,
.quick-pop-leave-active {
  transition: opacity 200ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.quick-pop-enter-from,
.quick-pop-leave-to {
  opacity: 0;
  transform: scale(0.94) translateY(8px);
}

@keyframes eq-bounce {
  0%, 100% {
    transform: scaleY(0.35);
  }
  50% {
    transform: scaleY(1);
  }
}

@media (max-width: 1080px) {
  .chamber-stage {
    width: min(100%, 340px);
    height: 410px;
    min-height: 380px;
  }
}
</style>
