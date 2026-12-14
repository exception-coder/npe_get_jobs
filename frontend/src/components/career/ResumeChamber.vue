<template>
  <section
    class="chamber-module"
    :class="{ dragging: isDragging, active: isParsingOrOptimizing, absorbed: hasAbsorbed }"
    aria-label="简历吸收舱"
    @dragover.prevent="onDragOver"
    @dragleave.prevent="onDragLeave"
    @drop.prevent="onDrop"
  >
    <div class="chamber-stage" ref="shellEl">
      <!-- Real Three.js PBR 3D Cylindrical Glass Chamber -->
      <div ref="chamberCanvasHost" class="chamber-canvas" aria-hidden="true" />

      <!-- Floor emerald light pool reflection under the silver base -->
      <div class="chamber-floor-reflection" aria-hidden="true" />

      <!-- Fallback glass silhouette only if WebGL is unavailable -->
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

      <!-- Invisible full-cylinder drag & click hotspot -->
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

      <!-- Zero-Resume Quick Start Popover (only appears when user switches to 无简历速投) -->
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

      <!-- Iconic Glass Status Capsule seated inside lower cylinder (matches screenshot's "AI 解析中 ...") -->
      <button
        type="button"
        class="chamber-status-pill"
        :class="{ scanning: isParsingOrOptimizing, done: hasAbsorbed }"
        :disabled="isBusy"
        @click="store.inputMode === 'upload' ? openFilePicker() : undefined"
      >
        <span v-if="isParsingOrOptimizing" class="pill-spinner" aria-hidden="true" />
        <i v-else-if="hasAbsorbed" class="mdi mdi-check-circle" aria-hidden="true" />
        <i v-else class="mdi mdi-upload" aria-hidden="true" />
        <span>{{ statusLabel }}</span>
      </button>
    </div>

    <!-- Clean Minimal Control Dock BELOW the gleaming 3D cylinder base (never blocks the 3D metal lid) -->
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
const webglReady = ref(false);

const isBusy = computed(() => ['absorbing', 'parsing', 'optimizing', 'launching'].includes(store.phase));
const isParsingOrOptimizing = computed(() => ['absorbing', 'parsing', 'optimizing'].includes(store.phase));
const hasAbsorbed = computed(() => store.hasResumeReady);
const displayFileName = computed(() => store.uploadedFileName || '简历.pdf');

const statusLabel = computed(() => {
  if (store.phase === 'absorbing') return '正在吸入简历…';
  if (store.phase === 'parsing') return 'AI 解析中 ...';
  if (store.phase === 'optimizing') return `AI 解析中 ${store.optimizationProgress}%`;
  if (store.hasResumeReady) return `已解析 · ${displayFileName.value}`;
  if (isDragging.value) return '松开以吸入解析舱';
  return '拖入简历.pdf';
});

function openFilePicker() {
  fileInput.value?.click();
}

function onDragOver() {
  if (isBusy.value) return;
  isDragging.value = true;
}

function onDragLeave() {
  isDragging.value = false;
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

// --- Studio PBR Three.js 3D Cylindrical Glass Chamber ---
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let envRT: THREE.WebGLRenderTarget | null = null;
let rafId: number | null = null;
let resizeObserver: ResizeObserver | null = null;

let docGroup: THREE.Group | null = null;
let docFrontMat: THREE.MeshBasicMaterial | null = null;
let docTexture: THREE.CanvasTexture | null = null;
let scanRing: THREE.Mesh | null = null;
let gyroRingA: THREE.Mesh | null = null;
let gyroRingB: THREE.Mesh | null = null;
let innerParticles: THREE.Points | null = null;
let topHaloGroup: THREE.Group | null = null;
let bottomHaloGroup: THREE.Group | null = null;
let coneUniforms: { uIntensity: THREE.IUniform<number>; uTime: THREE.IUniform<number> } | null = null;
let glassUniforms: { uEnergy: THREE.IUniform<number>; uHover: THREE.IUniform<number> } | null = null;
let pointerX = 0;
let pointerY = 0;

function onChamberPointer(e: PointerEvent) {
  if (store.reducedMotion) return;
  pointerX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
  pointerY = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
}

const clock = new THREE.Clock();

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
    float edgeFade = pow(abs(dot(n, v)), 1.35);

    // Brightest near top & bottom emitters, soft translucent mist in center
    float topShaft = pow(smoothstep(0.32, 1.0, vUv.y), 1.9);
    float bottomShaft = pow(smoothstep(0.68, 0.0, vUv.y), 2.0);
    float shimmer = 0.88 + 0.12 * sin(vUv.y * 12.0 - uTime * 3.0);

    vec3 col = mix(vec3(0.0, 0.82, 0.49), vec3(0.76, 1.0, 0.90), max(topShaft, bottomShaft) * 0.65);
    float alpha = (topShaft * 0.42 + bottomShaft * 0.36) * edgeFade * shimmer * uIntensity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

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
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float fresnel = pow(1.0 - abs(dot(n, v)), 2.8);

    // Crisp studio softbox vertical reflection bars on left & right cylinder walls
    float barLeft = exp(-pow((vUv.x - 0.14) * 20.0, 2.0)) * 0.62
                  + exp(-pow((vUv.x - 0.21) * 32.0, 2.0)) * 0.26;
    float barRight = exp(-pow((vUv.x - 0.85) * 22.0, 2.0)) * 0.54
                   + exp(-pow((vUv.x - 0.78) * 34.0, 2.0)) * 0.22;
    float specular = barLeft + barRight;

    // Emerald refractive edge bounce near top & bottom metallic collars
    float capGlow = (exp(-pow((vUv.y - 0.97) * 9.0, 2.0)) + exp(-pow((vUv.y - 0.03) * 9.0, 2.0))) * (0.45 + uEnergy * 0.55);

    vec3 rimCol = mix(vec3(0.86, 0.96, 0.95), vec3(0.0, 0.84, 0.50), capGlow * 0.65 + uHover * 0.3);
    vec3 col = mix(rimCol, vec3(1.0), clamp(fresnel * 0.8 + specular * 0.95, 0.0, 1.0));

    // Keep cylinder center crystal-clear so the floating 3D PDF slab pops sharply
    float alpha = clamp(0.05 + fresnel * 0.52 + specular * 0.42 + capGlow * 0.25, 0.04, 0.78);
    gl_FragColor = vec4(col, alpha);
  }
`;

function renderResumeCardTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 640);

  // Crisp glossy acrylic white surface
  const grad = ctx.createLinearGradient(0, 0, 512, 640);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, '#f6fcf9');
  grad.addColorStop(1, '#e1f4ec');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 640);

  // Subtle folded top-right dog-ear highlight
  ctx.beginPath();
  ctx.moveTo(392, 0);
  ctx.lineTo(512, 120);
  ctx.lineTo(392, 120);
  ctx.closePath();
  ctx.fillStyle = '#cdece0';
  ctx.fill();

  // Inner document glyph frame
  ctx.fillStyle = 'rgba(0, 200, 117, 0.10)';
  ctx.beginPath();
  ctx.roundRect(156, 122, 200, 148, 28);
  ctx.fill();

  // Vibrant emerald PDF pill
  const pillGrad = ctx.createLinearGradient(176, 168, 336, 240);
  pillGrad.addColorStop(0, '#09D980');
  pillGrad.addColorStop(1, '#009656');
  ctx.fillStyle = pillGrad;
  ctx.beginPath();
  ctx.roundRect(178, 174, 156, 68, 18);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 36px Inter, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PDF', 256, 210);

  // Crisp filename label
  const shortLabel = label.length > 11 ? `${label.slice(0, 10)}…` : label;
  ctx.fillStyle = '#102A30';
  ctx.font = shortLabel.length > 7
    ? '700 36px Inter, "PingFang SC", sans-serif'
    : '700 46px Inter, "PingFang SC", sans-serif';
  ctx.fillText(shortLabel, 256, 338, 410);

  // Minimal clean lines
  ctx.fillStyle = 'rgba(16, 42, 48, 0.14)';
  ctx.beginPath();
  ctx.roundRect(108, 418, 296, 18, 9);
  ctx.roundRect(142, 460, 228, 18, 9);
  ctx.roundRect(174, 502, 164, 18, 9);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createSteppedMetalCap(isTop: boolean): THREE.LatheGeometry {
  // Sculpted machined-silver stepped cylinder flange profile
  const pts: THREE.Vector2[] = isTop
    ? [
        new THREE.Vector2(0.0, 0.24),
        new THREE.Vector2(1.12, 0.24),
        new THREE.Vector2(1.18, 0.20),
        new THREE.Vector2(1.18, 0.14),
        new THREE.Vector2(1.36, 0.12),
        new THREE.Vector2(1.44, 0.06),
        new THREE.Vector2(1.44, -0.14),
        new THREE.Vector2(1.38, -0.20),
        new THREE.Vector2(1.18, -0.20),
        new THREE.Vector2(1.12, -0.12),
        new THREE.Vector2(0.0, -0.12),
      ]
    : [
        new THREE.Vector2(0.0, 0.14),
        new THREE.Vector2(1.14, 0.14),
        new THREE.Vector2(1.20, 0.20),
        new THREE.Vector2(1.38, 0.20),
        new THREE.Vector2(1.46, 0.14),
        new THREE.Vector2(1.46, -0.06),
        new THREE.Vector2(1.56, -0.12),
        new THREE.Vector2(1.56, -0.24),
        new THREE.Vector2(1.48, -0.28),
        new THREE.Vector2(0.0, -0.28),
      ];
  return new THREE.LatheGeometry(pts, 72);
}

function createPlasmaHalo(): THREE.Group {
  const group = new THREE.Group();
  // Deep dark-emerald reflective cavity disc for high contrast bloom
  const cavity = new THREE.Mesh(
    new THREE.CircleGeometry(1.14, 48),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#072c20'),
      metalness: 0.72,
      roughness: 0.2,
    }),
  );
  cavity.rotation.x = -Math.PI / 2;
  group.add(cavity);

  // Outer emerald neon halo
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.10, 20, 64),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#00E887'),
      transparent: true,
      opacity: 0.92,
    }),
  );
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = 0.02;
  group.add(outerRing);

  // Blinding white-mint inner plasma core
  const innerCore = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.042, 16, 64),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#EEFFF7'),
    }),
  );
  innerCore.rotation.x = Math.PI / 2;
  innerCore.position.y = 0.04;
  group.add(innerCore);

  return group;
}

function initChamber3D() {
  if (!chamberCanvasHost.value) return;
  try {
    const width = Math.max(chamberCanvasHost.value.clientWidth, 260);
    const height = Math.max(chamberCanvasHost.value.clientHeight, 360);

    renderer = new THREE.WebGLRenderer({
      antialias: store.performanceTier !== 'low',
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, store.performanceTier === 'high' ? 2 : 1.5));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    chamberCanvasHost.value.appendChild(renderer.domElement);

    scene = new THREE.Scene();

    // Real studio HDRI lighting via RoomEnvironment so metallic silver gleams like anodized chrome
    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 50);
    camera.position.set(0, 0.62, 8.65);
    camera.lookAt(0, -0.04, 0);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(4, 6, 6);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdaf7eb, 1.4);
    fillLight.position.set(-5, 2, 4);
    scene.add(fillLight);

    const topEmerald = new THREE.PointLight(0x00e887, 4.5, 9);
    topEmerald.position.set(0, 1.65, 0.5);
    scene.add(topEmerald);

    const bottomEmerald = new THREE.PointLight(0x00e887, 4.2, 9);
    bottomEmerald.position.set(0, -1.65, 0.5);
    scene.add(bottomEmerald);

    // Sculpted Brushed Silver-Chrome Top & Bottom Caps
    const silverMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#eef4f5'),
      metalness: 0.85,
      roughness: 0.18,
      envMapIntensity: 1.45,
    });

    const topCap = new THREE.Mesh(createSteppedMetalCap(true), silverMat);
    topCap.position.y = 1.98;
    scene.add(topCap);

    const bottomCap = new THREE.Mesh(createSteppedMetalCap(false), silverMat);
    bottomCap.position.y = -1.96;
    scene.add(bottomCap);

    // Precision glowing emerald accent seams milled into top & bottom titanium collars
    const seamMat = new THREE.MeshBasicMaterial({ color: '#2effa4', transparent: true, opacity: 0.72 });
    const topSeam = new THREE.Mesh(new THREE.TorusGeometry(1.44, 0.018, 12, 64), seamMat);
    topSeam.rotation.x = Math.PI / 2;
    topSeam.position.y = 1.92;
    scene.add(topSeam);

    const bottomSeam = new THREE.Mesh(new THREE.TorusGeometry(1.46, 0.018, 12, 64), seamMat);
    bottomSeam.rotation.x = Math.PI / 2;
    bottomSeam.position.y = -1.90;
    scene.add(bottomSeam);

    // Recessed Dark-Emerald Plasma Emitter Halos
    topHaloGroup = createPlasmaHalo();
    topHaloGroup.position.y = 1.78;
    topHaloGroup.rotation.x = Math.PI;
    scene.add(topHaloGroup);

    bottomHaloGroup = createPlasmaHalo();
    bottomHaloGroup.position.y = -1.78;
    scene.add(bottomHaloGroup);

    // Volumetric Vertical Emerald Light Shaft inside Chamber
    coneUniforms = {
      uIntensity: { value: 0.85 },
      uTime: { value: 0 },
    };
    const coneMat = new THREE.ShaderMaterial({
      vertexShader: VOLUMETRIC_CONE_VERT,
      fragmentShader: VOLUMETRIC_CONE_FRAG,
      uniforms: coneUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const lightShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.06, 3.52, 48, 1, true), coneMat);
    scene.add(lightShaft);

    // True 3D Extruded Acrylic PDF Document Slab
    docGroup = new THREE.Group();
    docGroup.position.set(0, 0.18, 0.08);
    docGroup.rotation.set(0.06, 0.34, -0.05);

    const slabGeo = new RoundedBoxGeometry(1.52, 1.92, 0.12, 5, 0.09);
    const slabMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.2,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    docGroup.add(slab);

    docTexture = renderResumeCardTexture(displayFileName.value);
    docFrontMat = new THREE.MeshBasicMaterial({
      map: docTexture,
      transparent: true,
      toneMapped: false,
    });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.40, 1.80), docFrontMat);
    facePlane.position.z = 0.064;
    docGroup.add(facePlane);

    const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.40, 1.80), docFrontMat);
    backPlane.position.z = -0.064;
    backPlane.rotation.y = Math.PI;
    docGroup.add(backPlane);

    scene.add(docGroup);

    // Animated Emerald Laser Scan Ring + Dual Holographic Data Gyro Rings
    scanRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.032, 14, 64),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#4EFFB2'),
        transparent: true,
        opacity: 0,
      }),
    );
    scanRing.rotation.x = Math.PI / 2;
    scene.add(scanRing);

    gyroRingA = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.012, 10, 72),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#74ffca'),
        transparent: true,
        opacity: 0.48,
      }),
    );
    gyroRingA.position.y = 0.16;
    gyroRingA.rotation.set(1.12, 0.35, 0.2);
    scene.add(gyroRingA);

    gyroRingB = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.010, 10, 72),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffffff'),
        transparent: true,
        opacity: 0.36,
      }),
    );
    gyroRingB.position.y = 0.16;
    gyroRingB.rotation.set(-0.98, -0.45, 0.3);
    scene.add(gyroRingB);

    // Rising Data Decomposition Particles inside Cylinder
    const pCount = store.performanceTier === 'high' ? 120 : store.performanceTier === 'medium' ? 60 : 24;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.24 + Math.random() * 0.92;
      pPos[i * 3] = Math.cos(a) * r;
      pPos[i * 3 + 1] = (Math.random() - 0.5) * 3.2;
      pPos[i * 3 + 2] = Math.sin(a) * r;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    innerParticles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: new THREE.Color('#3EFFAE'),
        size: 0.065,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    scene.add(innerParticles);

    // Outer Crystal Glass Cylinder Wall (Studio Fresnel Shader)
    glassUniforms = {
      uEnergy: { value: 0.52 },
      uHover: { value: 0 },
    };
    const glassWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1.33, 1.33, 3.66, 64, 1, true),
      new THREE.ShaderMaterial({
        vertexShader: GLASS_VERT,
        fragmentShader: GLASS_FRAG,
        uniforms: glassUniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
      }),
    );
    scene.add(glassWall);

    webglReady.value = true;

    resizeObserver = new ResizeObserver(() => {
      if (!renderer || !camera || !chamberCanvasHost.value) return;
      const w = Math.max(chamberCanvasHost.value.clientWidth, 200);
      const h = Math.max(chamberCanvasHost.value.clientHeight, 260);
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
    const targetEnergy = scanning ? 1.0 : store.hasResumeReady ? 0.78 : 0.48;
    glassUniforms.uEnergy.value += (targetEnergy - glassUniforms.uEnergy.value) * Math.min(1, delta * 4);
    const targetHover = isDragging.value ? 1.0 : 0.0;
    glassUniforms.uHover.value += (targetHover - glassUniforms.uHover.value) * Math.min(1, delta * 6);
  }

  if (coneUniforms) {
    coneUniforms.uTime.value = t;
    const targetIntensity = scanning ? 1.25 : 0.85;
    coneUniforms.uIntensity.value += (targetIntensity - coneUniforms.uIntensity.value) * Math.min(1, delta * 4);
  }

  if (docGroup) {
    docGroup.visible = store.inputMode !== 'quick' || store.phase !== 'idle';
    if (!reduced) {
      docGroup.position.y = 0.2 + Math.sin(t * (scanning ? 3.2 : 1.55)) * (scanning ? 0.13 : 0.075);
      docGroup.rotation.y = scanning ? 0.34 + t * 1.45 : 0.34 + Math.sin(t * 0.85) * 0.16 + pointerX * 0.14;
      docGroup.rotation.x = 0.06 - pointerY * 0.08;
    }
  }

  if (gyroRingA && gyroRingB && !reduced) {
    const spin = scanning ? 2.2 : 0.45;
    gyroRingA.rotation.z += delta * spin;
    gyroRingA.rotation.x = 1.12 + Math.sin(t * 0.9) * 0.18;
    gyroRingB.rotation.z -= delta * (spin * 1.25);
    gyroRingB.rotation.y += delta * (spin * 0.6);
    (gyroRingA.material as THREE.MeshBasicMaterial).opacity = scanning ? 0.82 : 0.42;
    (gyroRingB.material as THREE.MeshBasicMaterial).opacity = scanning ? 0.68 : 0.32;
  }

  if (!reduced && camera) {
    const targetCamX = pointerX * 0.26;
    const targetCamY = 0.62 - pointerY * 0.18;
    camera.position.x += (targetCamX - camera.position.x) * Math.min(1, delta * 3.5);
    camera.position.y += (targetCamY - camera.position.y) * Math.min(1, delta * 3.5);
    camera.lookAt(0, -0.04, 0);
  }

  if (scanRing) {
    const mat = scanRing.material as THREE.MeshBasicMaterial;
    if (scanning && !reduced) {
      scanRing.position.y = Math.sin(t * 3.0) * 1.38;
      mat.opacity = 0.78 + Math.sin(t * 7.0) * 0.18;
    } else {
      mat.opacity += (0 - mat.opacity) * Math.min(1, delta * 6);
    }
  }

  if (innerParticles && !reduced) {
    const positions = innerParticles.geometry.attributes.position as THREE.BufferAttribute;
    const rise = scanning ? 1.75 : 0.38;
    for (let i = 0; i < positions.count; i++) {
      let y = positions.getY(i) + delta * rise;
      if (y > 1.65) y = -1.65;
      positions.setY(i, y);
    }
    positions.needsUpdate = true;
    innerParticles.rotation.y += delta * (scanning ? 1.15 : 0.24);
    (innerParticles.material as THREE.PointsMaterial).opacity = scanning ? 0.92 : 0.44;
  }

  if (topHaloGroup && bottomHaloGroup && !reduced) {
    const pulse = 1 + Math.sin(t * (scanning ? 4.4 : 2.1)) * 0.045;
    topHaloGroup.scale.set(pulse, 1, pulse);
    bottomHaloGroup.scale.set(pulse, 1, pulse);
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
    if (nextPhase === 'absorbing' && !store.reducedMotion && shellEl.value) {
      gsap.fromTo(
        shellEl.value,
        { scale: 1.03 },
        { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.55)' },
      );
      if (docGroup) {
        gsap.fromTo(docGroup.position, { y: 1.95 }, { y: 0.2, duration: 0.6, ease: 'power3.out' });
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
  width: min(100%, 350px);
  height: clamp(420px, 52vh, 520px);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 280ms ease, filter 280ms ease;
}

.chamber-module.dragging .chamber-stage {
  transform: scale(1.03);
  filter: drop-shadow(0 0 32px rgb(0 200 117 / 42%));
}

.chamber-canvas {
  position: absolute;
  inset: -16px -22px -12px;
  z-index: 1;
  pointer-events: none;
}

.chamber-canvas :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.chamber-floor-reflection {
  position: absolute;
  bottom: 10px;
  left: 50%;
  width: 78%;
  height: 36px;
  transform: translateX(-50%);
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgb(0 200 117 / 32%) 0%, rgb(16 42 48 / 12%) 46%, transparent 74%);
  filter: blur(8px);
  pointer-events: none;
  z-index: 0;
}

.cylinder-hotspot {
  position: absolute;
  inset: 28px 34px 74px;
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
  margin-bottom: 40px;
  padding: 14px;
  border-radius: 20px;
  border: 1.5px solid rgb(255 255 255 / 92%);
  background: rgb(255 255 255 / 88%);
  backdrop-filter: blur(20px);
  box-shadow: 0 18px 36px rgb(16 42 48 / 14%), 0 0 24px rgb(0 200 117 / 16%);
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
  bottom: 62px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 176px;
  max-width: 78%;
  height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  border: 1px solid rgb(198 255 232 / 48%);
  background: linear-gradient(180deg, rgb(28 62 56 / 68%) 0%, rgb(14 42 40 / 82%) 100%);
  backdrop-filter: blur(16px);
  color: #f4fff9;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  box-shadow:
    0 12px 26px rgb(0 45 32 / 24%),
    0 0 22px rgb(0 200 117 / 24%),
    inset 0 1px 0 rgb(255 255 255 / 32%);
  transition: transform 180ms ease, box-shadow 180ms ease;
}

.chamber-status-pill:hover:not(:disabled) {
  transform: translateX(-50%) translateY(-1px);
  box-shadow: 0 14px 30px rgb(0 140 80 / 34%), inset 0 1px 0 rgb(255 255 255 / 42%);
}

.chamber-status-pill span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chamber-status-pill.done i {
  color: #4affb5;
}

.pill-spinner {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  border-radius: 50%;
  border: 2px solid rgb(255 255 255 / 26%);
  border-top-color: #4affb5;
  animation: spin 850ms linear infinite;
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
  border: 1px solid rgb(255 255 255 / 88%);
  background: rgb(255 255 255 / 72%);
  backdrop-filter: blur(14px);
  color: #365258;
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
  transition: background 160ms ease, border-color 160ms ease, color 160ms ease, transform 160ms ease;
}

.dock-btn:hover:not(:disabled) {
  background: rgb(255 255 255 / 95%);
  border-color: rgb(0 200 117 / 48%);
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
  background: linear-gradient(135deg, #00cf79, #008c50);
  color: #ffffff;
  box-shadow: 0 6px 16px rgb(0 140 80 / 26%);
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

@keyframes spin {
  to {
    transform: rotate(360deg);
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
