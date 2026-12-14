<template>
  <section
    class="chamber-module"
    :class="{ dragging: isDragging, active: isParsingOrOptimizing, absorbed: hasAbsorbed }"
    aria-label="简历吸收舱"
    @dragover.prevent="onDragOver"
    @dragleave.prevent="onDragLeave"
    @drop.prevent="onDrop"
  >
    <div class="chamber-shell" ref="shellEl">
      <!-- Real Three.js 3D Transparent Cylindrical Chamber -->
      <div ref="chamberCanvasHost" class="chamber-canvas" aria-hidden="true" />

      <!-- CSS Specular Glass Rim Overlay (enhances crisp reflection + works as WebGL fallback) -->
      <div class="chamber-fallback-glass" :class="{ 'webgl-ok': webglReady }" aria-hidden="true">
        <div class="cap-top"><span class="plasma-ring" /></div>
        <div class="glass-body">
          <div class="laser-scan" v-if="isParsingOrOptimizing" />
          <div class="floating-doc" :class="{ absorbing: store.phase === 'absorbing' }">
            <span class="doc-badge">PDF</span>
            <strong>{{ displayFileName }}</strong>
            <span class="doc-lines"><i /><i /></span>
          </div>
        </div>
        <div class="cap-bottom"><span class="plasma-ring" /></div>
      </div>

      <!-- Interactive Drop / Click Surface inside Chamber -->
      <div class="chamber-overlay">
        <input
          ref="fileInput"
          type="file"
          class="sr-only"
          accept=".pdf,.doc,.docx,.txt,.md"
          aria-label="上传简历文件"
          @change="onFileSelect"
        />

        <div class="mode-switch" role="tablist" aria-label="启动方式">
          <button
            type="button"
            role="tab"
            :aria-selected="store.inputMode === 'upload'"
            :class="{ active: store.inputMode === 'upload' }"
            @click="store.inputMode = 'upload'"
          >
            上传简历
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="store.inputMode === 'quick'"
            :class="{ active: store.inputMode === 'quick' }"
            @click="store.inputMode = 'quick'"
          >
            无简历速投
          </button>
        </div>

        <!-- Upload / Drag-Drop Interactive Trigger -->
        <div v-if="store.inputMode === 'upload'" class="upload-hotspot">
          <button
            type="button"
            class="drop-trigger"
            :disabled="isBusy"
            @click="openFilePicker"
          >
            <span class="sr-only">选择或拖入简历文件</span>
          </button>

          <div class="chamber-actions" v-if="store.phase === 'idle' || store.phase === 'failed'">
            <button type="button" class="mini-pill primary" @click="openFilePicker">
              <i class="mdi mdi-file-upload-outline" aria-hidden="true" />
              拖入或上传简历
            </button>
            <button type="button" class="mini-pill ghost" @click="store.submitSampleResume()">
              <i class="mdi mdi-sparkles" aria-hidden="true" />
              试用示例简历.pdf
            </button>
          </div>

          <div v-else class="chamber-actions compact">
            <button type="button" class="mini-pill subtle" :disabled="isBusy" @click="openFilePicker">
              <i class="mdi mdi-refresh" aria-hidden="true" />
              更换简历
            </button>
          </div>
        </div>

        <!-- Zero-Resume Quick Start (Role + Years + Optional City) -->
        <form v-else class="quick-form" @submit.prevent="store.submitQuickStart()">
          <p class="quick-lead">没有现成简历？填 2 项即可启动</p>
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

        <!-- Bottom Status Pill inside Chamber Base (matches screenshot's "AI 解析中 ...") -->
        <div class="chamber-status-pill" :class="{ scanning: isParsingOrOptimizing, done: hasAbsorbed }" role="status">
          <span v-if="isParsingOrOptimizing" class="pill-spinner" aria-hidden="true" />
          <i v-else-if="hasAbsorbed" class="mdi mdi-check-circle" aria-hidden="true" />
          <i v-else class="mdi mdi-tray-arrow-down" aria-hidden="true" />
          <span>{{ statusLabel }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as THREE from 'three';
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
  if (store.phase === 'optimizing') return `粒子重塑 ${store.optimizationProgress}%`;
  if (store.hasResumeReady) return `已解析 · ${displayFileName.value}`;
  if (isDragging.value) return '松开以吸入解析舱';
  return store.inputMode === 'quick' ? '极速档案就绪' : '拖入简历.pdf';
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
  if (file) {
    void store.submitResumeFile(file);
  }
  input.value = '';
}

// --- Three.js 3D Cylindrical Glass Chamber ---
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let rafId: number | null = null;
let resizeObserver: ResizeObserver | null = null;

let docMesh: THREE.Mesh | null = null;
let docTexture: THREE.CanvasTexture | null = null;
let scanPlane: THREE.Mesh | null = null;
let innerParticles: THREE.Points | null = null;
let topGlowRing: THREE.Mesh | null = null;
let bottomGlowRing: THREE.Mesh | null = null;

const clock = new THREE.Clock();

const GLASS_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewPosition = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GLASS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uEnergy;
  uniform float uHover;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vUv;

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    float fresnel = pow(1.0 - abs(dot(normal, viewDir)), 2.4);

    // Specular silver-white rim + vertical highlight streak
    float specularStreak = exp(-pow((vUv.x - 0.18) * 14.0, 2.0)) * 0.42
                         + exp(-pow((vUv.x - 0.84) * 16.0, 2.0)) * 0.34;

    // Top and bottom emerald bounce inside cylinder
    float verticalGlow = (exp(-pow((vUv.y - 0.96) * 6.0, 2.0)) + exp(-pow((vUv.y - 0.04) * 6.0, 2.0))) * (0.42 + uEnergy * 0.48);

    vec3 baseTint = mix(vec3(0.88, 0.96, 0.95), vec3(0.0, 0.784, 0.459), verticalGlow * 0.65 + uHover * 0.25);
    vec3 finalColor = mix(baseTint, vec3(1.0), clamp(fresnel * 0.85 + specularStreak, 0.0, 1.0));

    float alpha = clamp(0.11 + fresnel * 0.42 + specularStreak * 0.38 + verticalGlow * 0.28, 0.08, 0.72);
    gl_FragColor = vec4(finalColor, alpha);
  }
`;

let glassUniforms: { uEnergy: THREE.IUniform<number>; uHover: THREE.IUniform<number> } | null = null;

function renderResumeCardTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 640);

  // Rounded frosted white document card
  const r = 42;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(40 + r, 32);
  ctx.lineTo(372, 32);
  ctx.lineTo(472, 132);
  ctx.lineTo(472, 608 - r);
  ctx.quadraticCurveTo(472, 608, 472 - r, 608);
  ctx.lineTo(40 + r, 608);
  ctx.quadraticCurveTo(40, 608, 40, 608 - r);
  ctx.lineTo(40, 32 + r);
  ctx.quadraticCurveTo(40, 32, 40 + r, 32);
  ctx.closePath();

  const grad = ctx.createLinearGradient(40, 32, 472, 608);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#eaf6f1');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.stroke();

  // Folded corner
  ctx.beginPath();
  ctx.moveTo(372, 32);
  ctx.lineTo(372, 132);
  ctx.lineTo(472, 132);
  ctx.closePath();
  ctx.fillStyle = '#d3eee2';
  ctx.fill();

  // Green PDF pill badge
  ctx.fillStyle = '#00A862';
  ctx.beginPath();
  ctx.roundRect(172, 198, 168, 72, 18);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 38px Inter, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PDF', 256, 236);

  // Filename label (auto-scaled so long titles never touch document edges)
  const shortLabel = label.length > 12 ? `${label.slice(0, 11)}…` : label;
  ctx.fillStyle = '#102A30';
  ctx.font = shortLabel.length > 7
    ? '600 32px Inter, "PingFang SC", sans-serif'
    : '600 42px Inter, "PingFang SC", sans-serif';
  ctx.fillText(shortLabel, 256, 344, 340);

  // Clean document placeholder bars
  ctx.fillStyle = 'rgba(16, 42, 48, 0.14)';
  ctx.beginPath();
  ctx.roundRect(116, 412, 280, 18, 9);
  ctx.roundRect(146, 452, 220, 18, 9);
  ctx.roundRect(176, 492, 160, 18, 9);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function initChamber3D() {
  if (!chamberCanvasHost.value) return;
  try {
    const width = Math.max(chamberCanvasHost.value.clientWidth, 240);
    const height = Math.max(chamberCanvasHost.value.clientHeight, 320);

    renderer = new THREE.WebGLRenderer({ antialias: store.performanceTier !== 'low', alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, store.performanceTier === 'high' ? 2 : 1.5));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    chamberCanvasHost.value.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0, 0.42, 8.15);
    camera.lookAt(0, -0.05, 0);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
    keyLight.position.set(3, 5.5, 6);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0x00c875, 3.2, 12);
    rimLight.position.set(0, 1.85, 1.6);
    scene.add(rimLight);

    const bottomLight = new THREE.PointLight(0x00c875, 2.8, 12);
    bottomLight.position.set(0, -1.85, 1.6);
    scene.add(bottomLight);

    const ambientLight = new THREE.AmbientLight(0xdce8e8, 1.45);
    scene.add(ambientLight);

    // Metallic silver brushed top & bottom caps with beveled depth
    const metalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#dce7e8'),
      metalness: 0.62,
      roughness: 0.22,
    });

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.44, 0.34, 56), metalMat);
    topCap.position.y = 1.95;
    scene.add(topCap);

    const topCapInner = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.24, 0.14, 56), metalMat);
    topCapInner.position.y = 2.16;
    scene.add(topCapInner);

    const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(1.44, 1.50, 0.38, 56), metalMat);
    bottomCap.position.y = -2.0;
    scene.add(bottomCap);

    // Glowing emerald plasma emitter rings seated cleanly inside the cylinder bore
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#00E082'),
      transparent: true,
      opacity: 0.9,
    });
    topGlowRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.065, 16, 48), ringMat);
    topGlowRing.rotation.x = Math.PI / 2;
    topGlowRing.position.y = 1.66;
    scene.add(topGlowRing);

    bottomGlowRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.065, 16, 48), ringMat.clone());
    bottomGlowRing.rotation.x = Math.PI / 2;
    bottomGlowRing.position.y = -1.7;
    scene.add(bottomGlowRing);

    // Floating 3D Resume Document
    docTexture = renderResumeCardTexture(displayFileName.value);
    const docMat = new THREE.MeshBasicMaterial({
      map: docTexture,
      transparent: true,
      side: THREE.DoubleSide,
    });
    docMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.95), docMat);
    docMesh.position.set(0, 0.12, 0.12);
    docMesh.rotation.y = 0.22;
    scene.add(docMesh);

    // Emerald laser scan ring
    const scanMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#00E082'),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    scanPlane = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.26, 0.16, 40, 1, true), scanMat);
    scene.add(scanPlane);

    // Data decomposition particles inside chamber
    const pCount = store.performanceTier === 'high' ? 90 : store.performanceTier === 'medium' ? 48 : 20;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.2 + Math.random() * 0.95;
      pPos[i * 3] = Math.cos(angle) * radius;
      pPos[i * 3 + 1] = (Math.random() - 0.5) * 3.1;
      pPos[i * 3 + 2] = Math.sin(angle) * radius;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: new THREE.Color('#00E082'),
      size: 0.07,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    innerParticles = new THREE.Points(pGeo, pMat);
    scene.add(innerParticles);

    // Transparent Glass Cylinder Wall (custom Fresnel GLSL)
    glassUniforms = {
      uEnergy: { value: 0.35 },
      uHover: { value: 0 },
    };
    const glassMat = new THREE.ShaderMaterial({
      vertexShader: GLASS_VERTEX_SHADER,
      fragmentShader: GLASS_FRAGMENT_SHADER,
      uniforms: glassUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const glassTube = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 3.74, 48, 1, true), glassMat);
    scene.add(glassTube);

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
    const targetEnergy = scanning ? 1.0 : store.hasResumeReady ? 0.65 : 0.3;
    glassUniforms.uEnergy.value += (targetEnergy - glassUniforms.uEnergy.value) * Math.min(1, delta * 4);
    const targetHover = isDragging.value ? 1.0 : 0.0;
    glassUniforms.uHover.value += (targetHover - glassUniforms.uHover.value) * Math.min(1, delta * 6);
  }

  if (docMesh && !reduced) {
    docMesh.position.y = 0.12 + Math.sin(t * (scanning ? 3.0 : 1.5)) * (scanning ? 0.14 : 0.08);
    docMesh.rotation.y = scanning ? t * 1.15 : 0.24 + Math.sin(t * 0.9) * 0.14;
    const hideDoc = store.inputMode === 'quick' && store.phase === 'idle';
    docMesh.visible = !hideDoc;
  }

  if (scanPlane) {
    const mat = scanPlane.material as THREE.MeshBasicMaterial;
    if (scanning && !reduced) {
      scanPlane.position.y = Math.sin(t * 2.8) * 1.35;
      mat.opacity = 0.58 + Math.sin(t * 6.0) * 0.18;
    } else {
      mat.opacity += (0 - mat.opacity) * Math.min(1, delta * 6);
    }
  }

  if (innerParticles && !reduced) {
    const positions = innerParticles.geometry.attributes.position as THREE.BufferAttribute;
    const riseSpeed = scanning ? 1.55 : 0.32;
    for (let i = 0; i < positions.count; i++) {
      let y = positions.getY(i) + delta * riseSpeed;
      if (y > 1.65) y = -1.65;
      positions.setY(i, y);
    }
    positions.needsUpdate = true;
    innerParticles.rotation.y += delta * (scanning ? 1.1 : 0.22);
    (innerParticles.material as THREE.PointsMaterial).opacity = scanning ? 0.88 : 0.38;
  }

  if (topGlowRing && bottomGlowRing && !reduced) {
    const pulse = 1 + Math.sin(t * (scanning ? 4.5 : 2.0)) * 0.05;
    topGlowRing.scale.set(pulse, pulse, 1);
    bottomGlowRing.scale.set(pulse, pulse, 1);
  }

  renderer.render(scene, camera);
}

watch(displayFileName, (nextName) => {
  if (!docMesh) return;
  docTexture?.dispose();
  docTexture = renderResumeCardTexture(nextName);
  const mat = docMesh.material as THREE.MeshBasicMaterial;
  mat.map = docTexture;
  mat.needsUpdate = true;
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
      if (docMesh) {
        gsap.fromTo(
          docMesh.position,
          { y: 1.85 },
          { y: 0.12, duration: 0.6, ease: 'power3.out' },
        );
      }
    }
  },
);

onMounted(() => {
  initChamber3D();
});

onBeforeUnmount(() => {
  if (rafId !== null) window.cancelAnimationFrame(rafId);
  resizeObserver?.disconnect();
  docTexture?.dispose();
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
  min-width: 0;
  height: 100%;
}

.chamber-shell {
  position: relative;
  width: min(100%, 312px);
  height: min(468px, 60vh);
  min-height: 416px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 34px;
  transition: transform 280ms ease, filter 280ms ease;
}

.chamber-module.dragging .chamber-shell {
  transform: scale(1.025);
  filter: drop-shadow(0 0 28px rgb(0 200 117 / 38%));
}

.chamber-canvas {
  position: absolute;
  inset: -14px -18px;
  z-index: 1;
  pointer-events: none;
}

.chamber-canvas :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.chamber-fallback-glass {
  position: absolute;
  inset: 14px 20px 18px;
  z-index: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  border-radius: 26px;
  border: 1.5px solid rgb(255 255 255 / 72%);
  background: linear-gradient(135deg, rgb(255 255 255 / 32%) 0%, rgb(216 247 233 / 18%) 50%, rgb(220 232 232 / 24%) 100%);
  box-shadow:
    inset 0 0 28px rgb(0 200 117 / 14%),
    0 24px 48px rgb(16 42 48 / 10%);
  pointer-events: none;
  overflow: hidden;
}

.chamber-fallback-glass.webgl-ok {
  opacity: 0;
}

.cap-top,
.cap-bottom {
  position: relative;
  height: 36px;
  background: linear-gradient(90deg, #c5d4d6 0%, #f5f9fa 35%, #dbe6e7 68%, #b9c9cb 100%);
  display: grid;
  place-items: center;
}

.plasma-ring {
  width: 58%;
  height: 10px;
  border-radius: 999px;
  background: radial-gradient(circle, #8ff7cc 0%, #00c875 65%, transparent 100%);
  filter: blur(2px);
}

.glass-body {
  position: relative;
  flex: 1;
  display: grid;
  place-items: center;
}

.laser-scan {
  position: absolute;
  left: 8%;
  right: 8%;
  height: 3px;
  border-radius: 999px;
  background: linear-gradient(90deg, transparent, #00e082, #b8ffdf, #00e082, transparent);
  box-shadow: 0 0 18px #00c875;
  animation: scan-vertical 2.2s ease-in-out infinite;
}

.floating-doc {
  width: 118px;
  padding: 18px 14px;
  border-radius: 16px;
  background: linear-gradient(160deg, #ffffff, #ebf6f1);
  box-shadow: 0 14px 30px rgb(16 42 48 / 12%);
  display: grid;
  justify-items: center;
  gap: 8px;
  text-align: center;
}

.doc-badge {
  padding: 3px 10px;
  border-radius: 6px;
  background: #00a862;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
}

.floating-doc strong {
  color: #102a30;
  font-size: 13px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.doc-lines {
  display: grid;
  gap: 5px;
  width: 72%;
}

.doc-lines i {
  display: block;
  height: 4px;
  border-radius: 999px;
  background: rgb(16 42 48 / 14%);
}

.chamber-overlay {
  position: relative;
  z-index: 3;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px 20px;
}

.mode-switch {
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 85%);
  background: rgb(255 255 255 / 72%);
  backdrop-filter: blur(14px);
  box-shadow: 0 6px 18px rgb(16 42 48 / 7%);
}

.mode-switch button {
  border: 0;
  border-radius: 999px;
  padding: 5px 12px;
  background: transparent;
  color: #4c6469;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 180ms ease, color 180ms ease;
}

.mode-switch button.active {
  background: linear-gradient(135deg, #00c875, #008c50);
  color: #ffffff;
  box-shadow: 0 4px 12px rgb(0 140 80 / 28%);
}

.upload-hotspot {
  position: relative;
  flex: 1;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  padding-bottom: 10px;
}

.drop-trigger {
  position: absolute;
  inset: 10px 18px 54px;
  border: 0;
  background: transparent;
  cursor: pointer;
  border-radius: 20px;
}

.drop-trigger:disabled {
  cursor: default;
}

.chamber-actions {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.chamber-actions.compact {
  margin-bottom: 2px;
}

.mini-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 160ms ease, box-shadow 160ms ease, background 160ms ease;
}

.mini-pill.primary {
  border: 0;
  background: linear-gradient(135deg, #00c875, #008c50);
  color: #ffffff;
  box-shadow: 0 8px 20px rgb(0 140 80 / 28%);
}

.mini-pill.primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 24px rgb(0 140 80 / 38%);
}

.mini-pill.ghost,
.mini-pill.subtle {
  border: 1px solid rgb(255 255 255 / 86%);
  background: rgb(255 255 255 / 78%);
  backdrop-filter: blur(12px);
  color: #102a30;
}

.mini-pill.ghost:hover,
.mini-pill.subtle:hover:not(:disabled) {
  background: rgb(255 255 255 / 95%);
  border-color: rgb(0 200 117 / 45%);
}

.mini-pill:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.quick-form {
  width: calc(100% - 44px);
  max-width: 238px;
  margin: auto 0 8px;
  padding: 12px;
  border-radius: 18px;
  border: 1px solid rgb(255 255 255 / 88%);
  background: rgb(255 255 255 / 86%);
  backdrop-filter: blur(18px);
  box-shadow: 0 14px 32px rgb(16 42 48 / 10%);
  display: grid;
  gap: 8px;
}

.quick-lead {
  margin: 0;
  color: #008c50;
  font-size: 11px;
  font-weight: 700;
  text-align: center;
}

.quick-field {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.quick-field span {
  color: #466166;
  font-size: 11px;
  font-weight: 600;
}

.quick-field input,
.quick-field select {
  width: 100%;
  min-width: 0;
  height: 34px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid rgb(16 42 48 / 14%);
  background: rgb(255 255 255 / 92%);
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
  height: 38px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(135deg, #00c875, #008c50);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 20px rgb(0 140 80 / 26%);
}

.quick-submit:disabled {
  opacity: 0.6;
  cursor: wait;
}

.chamber-status-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 176px;
  max-width: 92%;
  height: 40px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 45%);
  background: linear-gradient(180deg, rgb(24 52 50 / 72%) 0%, rgb(16 42 48 / 86%) 100%);
  backdrop-filter: blur(14px);
  color: #f3fbf8;
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 10px 24px rgb(16 42 48 / 20%), inset 0 1px 0 rgb(255 255 255 / 22%);
}

.chamber-status-pill span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chamber-status-pill.scanning {
  box-shadow: 0 10px 26px rgb(0 200 117 / 32%), inset 0 1px 0 rgb(216 247 233 / 42%);
}

.chamber-status-pill.done i {
  color: #36e89b;
}

.pill-spinner {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  border-radius: 50%;
  border: 2px solid rgb(255 255 255 / 26%);
  border-top-color: #36e89b;
  animation: spin 850ms linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes scan-vertical {
  0%, 100% {
    top: 16%;
  }
  50% {
    top: 80%;
  }
}

@media (max-width: 1080px) {
  .chamber-shell {
    width: min(100%, 340px);
    height: 390px;
    min-height: 360px;
  }
}
</style>
