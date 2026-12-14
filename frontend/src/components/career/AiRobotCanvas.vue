<template>
  <div class="robot-stage" :class="mood" aria-hidden="true">
    <div ref="hostEl" class="robot-canvas" :class="{ ready: webglReady }" />
    <!-- Smooth instant placeholder until 1st WebGL frame renders -->
    <div class="robot-fallback" :class="{ hidden: webglReady }">
      <div class="fb-orbit" />
      <div class="fb-body">
        <div class="fb-visor"><span /><span /></div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useCareerWorkspaceStore } from '@/stores/careerWorkspace';

const props = defineProps<{
  mood: 'idle' | 'scanning' | 'delivering' | 'completed' | 'paused';
}>();

const store = useCareerWorkspaceStore();
const hostEl = ref<HTMLElement | null>(null);
const webglReady = ref(false);

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let envRT: THREE.WebGLRenderTarget | null = null;
let rafId: number | null = null;

let robotRoot: THREE.Group | null = null;
let ribbonGroup: THREE.Group | null = null;
let visorCanvas: HTMLCanvasElement | null = null;
let visorTexture: THREE.CanvasTexture | null = null;

let pointerX = 0;
let pointerY = 0;
const clock = new THREE.Clock();

function drawVisorFace(mood: string, blink: boolean) {
  if (!visorCanvas || !visorTexture) return;
  const ctx = visorCanvas.getContext('2d')!;
  const w = visorCanvas.width;
  const h = visorCanvas.height;

  // Glossy dark obsidian visor background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0c2328');
  bg.addColorStop(1, '#153a40');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle emerald visor reflection glow
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.52, 8, w * 0.5, h * 0.52, w * 0.45);
  glow.addColorStop(0, 'rgba(0, 232, 135, 0.22)');
  glow.addColorStop(1, 'rgba(0, 232, 135, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#53ffba';
  ctx.fillStyle = '#53ffba';
  ctx.shadowColor = '#00e887';
  ctx.shadowBlur = 14;
  ctx.lineCap = 'round';
  ctx.lineWidth = 10;

  if (blink) {
    // Quick cute blink
    ctx.beginPath();
    ctx.moveTo(w * 0.25, h * 0.48);
    ctx.lineTo(w * 0.39, h * 0.48);
    ctx.moveTo(w * 0.61, h * 0.48);
    ctx.lineTo(w * 0.75, h * 0.48);
    ctx.stroke();
  } else if (mood === 'paused') {
    ctx.beginPath();
    ctx.arc(w * 0.32, h * 0.47, 10, 0, Math.PI * 2);
    ctx.arc(w * 0.68, h * 0.47, 10, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Signature happy glowing ^ ^ eyes matching reference screenshot
    ctx.beginPath();
    ctx.arc(w * 0.32, h * 0.53, 20, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(w * 0.68, h * 0.53, 20, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  // Warm neon smile arc
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.58, 22, Math.PI * 0.16, Math.PI * 0.84);
  ctx.stroke();

  // Subtle glowing mint-emerald cheek blushes for extra warmth & charm
  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(0, 232, 135, 0.36)';
  ctx.beginPath();
  ctx.ellipse(w * 0.22, h * 0.65, 13, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.78, h * 0.65, 13, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  visorTexture.needsUpdate = true;
}

function createSwirlRibbon(radius: number, tiltX: number, tiltZ: number, colorHex: string): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const segs = 40;
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 1.65;
    pts.push(new THREE.Vector3(Math.cos(t) * radius, Math.sin(t * 2.0) * 0.14, Math.sin(t) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, 64, 0.048, 12, false);
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color('#00c875'),
    emissiveIntensity: 0.45,
    roughness: 0.16,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
    clearcoat: 1.0,
  });
  const mesh = new THREE.Mesh(tube, mat);
  mesh.rotation.set(tiltX, 0, tiltZ);
  return mesh;
}

function onPointerMove(e: PointerEvent) {
  if (store.reducedMotion) return;
  pointerX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
  pointerY = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
}

function initRobot3D() {
  if (!hostEl.value) return;
  try {
    const width = Math.max(hostEl.value.clientWidth, 140);
    const height = Math.max(hostEl.value.clientHeight, 124);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    hostEl.value.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 30);
    camera.position.set(0, 0.18, 4.75);
    camera.lookAt(0, 0, 0);

    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(3, 5, 5);
    scene.add(key);

    const rim = new THREE.PointLight(0x00e887, 3.2, 8);
    rim.position.set(-1.6, 1.2, 1.5);
    scene.add(rim);

    robotRoot = new THREE.Group();
    scene.add(robotRoot);

    // Glossy White Porcelain Head Shell
    const porcelainMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f7fbfb'),
      roughness: 0.12,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
    });

    const head = new THREE.Mesh(new RoundedBoxGeometry(1.48, 1.08, 1.04, 6, 0.42), porcelainMat);
    robotRoot.add(head);

    // Cute rounded ear-pods on left & right sides
    const earGeo = new THREE.SphereGeometry(0.22, 24, 24);
    const leftEar = new THREE.Mesh(earGeo, porcelainMat);
    leftEar.position.set(-0.76, 0.0, -0.04);
    leftEar.scale.set(0.65, 1.05, 0.9);
    robotRoot.add(leftEar);

    const rightEar = leftEar.clone();
    rightEar.position.x = 0.76;
    robotRoot.add(rightEar);

    // Top stem + glowing emerald antenna orb
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 0.28, 16),
      new THREE.MeshStandardMaterial({ color: '#dbe7e8', metalness: 0.75, roughness: 0.2 }),
    );
    stem.position.set(0, 0.64, 0);
    robotRoot.add(stem);

    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 24, 24),
      new THREE.MeshStandardMaterial({
        color: '#48ffb2',
        emissive: '#00d980',
        emissiveIntensity: 1.4,
        roughness: 0.1,
      }),
    );
    orb.position.set(0, 0.80, 0);
    robotRoot.add(orb);

    // Subtle floating mini-torso under head
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 28, 24), porcelainMat);
    torso.scale.set(1.05, 0.62, 0.82);
    torso.position.set(0, -0.76, -0.02);
    robotRoot.add(torso);

    // Glossy Curved Obsidian Visor Screen with Dynamic CanvasTexture Face
    visorCanvas = document.createElement('canvas');
    visorCanvas.width = 256;
    visorCanvas.height = 144;
    visorTexture = new THREE.CanvasTexture(visorCanvas);
    visorTexture.colorSpace = THREE.SRGBColorSpace;
    drawVisorFace(props.mood, false);

    const visorMesh = new THREE.Mesh(
      new RoundedBoxGeometry(1.12, 0.64, 0.16, 4, 0.22),
      new THREE.MeshPhysicalMaterial({
        map: visorTexture,
        roughness: 0.08,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
      }),
    );
    visorMesh.position.set(0, 0.02, 0.47);
    robotRoot.add(visorMesh);

    // 3D Swirling Translucent Emerald & Pearl Glass Energy Ribbons orbiting around the AI robot
    ribbonGroup = new THREE.Group();
    ribbonGroup.add(createSwirlRibbon(1.22, 0.48, 0.25, '#00dc80'));
    ribbonGroup.add(createSwirlRibbon(1.06, -0.52, -0.35, '#86fbd0'));
    ribbonGroup.add(createSwirlRibbon(1.32, 0.12, -0.85, '#e8fff5'));
    scene.add(ribbonGroup);

    // Paint 1st GPU frame before cross-fading from CSS placeholder
    renderer.render(scene, camera);
    window.requestAnimationFrame(() => {
      webglReady.value = true;
    });
    animateRobot();
  } catch {
    webglReady.value = false;
  }
}

let lastBlinkState = false;
function animateRobot() {
  rafId = window.requestAnimationFrame(animateRobot);
  if (!renderer || !scene || !camera) return;

  const delta = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsedTime();
  const paused = props.mood === 'paused';
  const active = props.mood === 'delivering' || props.mood === 'scanning';

  if (robotRoot && !store.reducedMotion) {
    const floatSpeed = active ? 2.8 : 1.65;
    robotRoot.position.y = paused ? 0 : Math.sin(t * floatSpeed) * 0.09;

    const targetRotY = paused ? 0 : pointerX * 0.26 + Math.sin(t * 0.9) * 0.08;
    const targetRotX = paused ? 0 : pointerY * 0.14;
    robotRoot.rotation.y += (targetRotY - robotRoot.rotation.y) * Math.min(1, delta * 4.5);
    robotRoot.rotation.x += (targetRotX - robotRoot.rotation.x) * Math.min(1, delta * 4.5);
  }

  if (ribbonGroup && !store.reducedMotion && !paused) {
    const spin = active ? 1.55 : 0.72;
    ribbonGroup.rotation.y += delta * spin;
    ribbonGroup.rotation.z = Math.sin(t * 0.9) * 0.15;
  }

  // Periodic natural blink every ~4.2 seconds
  const blinkCycle = t % 4.2;
  const shouldBlink = !paused && blinkCycle > 4.02;
  if (shouldBlink !== lastBlinkState) {
    lastBlinkState = shouldBlink;
    drawVisorFace(props.mood, shouldBlink);
  }

  renderer.render(scene, camera);
}

watch(
  () => props.mood,
  (nextMood) => {
    drawVisorFace(nextMood, false);
  },
);

onMounted(() => {
  initRobot3D();
  window.addEventListener('pointermove', onPointerMove, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onPointerMove);
  if (rafId !== null) window.cancelAnimationFrame(rafId);
  visorTexture?.dispose();
  envRT?.dispose();
  if (renderer) {
    renderer.dispose();
    renderer.domElement.remove();
  }
});
</script>

<style scoped lang="scss">
.robot-stage {
  position: relative;
  width: 100%;
  height: 122px;
  display: grid;
  place-items: center;
}

.robot-canvas {
  width: 164px;
  height: 132px;
  margin-top: -6px;
  opacity: 0;
  transition: opacity 260ms ease;
}

.robot-canvas.ready {
  opacity: 1;
}

.robot-canvas :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.robot-fallback {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  opacity: 1;
  transition: opacity 280ms ease;
  pointer-events: none;
}

.robot-fallback.hidden {
  opacity: 0;
}

.fb-orbit {
  position: absolute;
  width: 92px;
  height: 92px;
  border-radius: 50%;
  border: 2px solid rgb(0 200 117 / 24%);
  border-top-color: #00d27b;
}

.fb-body {
  width: 72px;
  height: 58px;
  border-radius: 26px;
  background: linear-gradient(155deg, #ffffff, #d7e7e8);
  box-shadow: 0 12px 24px rgb(0 140 80 / 18%);
  display: grid;
  place-items: center;
}

.fb-visor {
  width: 52px;
  height: 30px;
  border-radius: 14px;
  background: #102a30;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.fb-visor span {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #48ffb2;
}
</style>
