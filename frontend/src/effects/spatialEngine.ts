import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { EffectSignalType, PerformanceTier, WorkspacePhase } from '@/stores/careerWorkspace';

export interface SpatialEngineState {
  phase: WorkspacePhase;
  scene: 'onboarding' | 'running';
  tier: PerformanceTier;
  reducedMotion: boolean;
}

// Iridescent silky caustic aurora ribbon flowing across the 3D spatial canvas
const RIBBON_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uWaveAmp;
  uniform float uLaneOffset;
  uniform float uVortex;

  varying vec2 vUv;
  varying float vCrest;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float xNorm = uv.x;
    float env = sin(xNorm * 3.14159265);
    float phase = xNorm * 9.2 - uTime * (1.55 + uSpeed * 4.5) + uLaneOffset;

    float waveY = sin(phase) * (0.48 * uWaveAmp) * env + cos(phase * 0.52 + uLaneOffset) * 0.20 * env;
    float waveZ = cos(phase * 0.88 + uLaneOffset) * 0.42 * env;

    // Artistic helical twist surge during AI parsing/optimizing
    float twist = sin(xNorm * 14.0 - uTime * 3.2 + uLaneOffset) * 0.16 * uVortex * env;

    pos.y += waveY + twist;
    pos.z += waveZ;
    vCrest = sin(phase) * 0.5 + 0.5;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const RIBBON_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uLaneOffset;
  uniform vec3 uColorEmerald;
  uniform vec3 uColorMint;
  uniform vec3 uColorAqua;

  varying vec2 vUv;
  varying float vCrest;

  void main() {
    float edgeX = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
    float edgeY = exp(-pow((vUv.y - 0.5) * 3.6, 2.0));

    // Iridescent silky harmonic filaments
    float strands = 0.46 + 0.54 * sin(vUv.y * 38.0 + vUv.x * 12.0 - uTime * 2.8 + uLaneOffset);
    float microSilk = 0.65 + 0.35 * sin(vUv.y * 74.0 - vUv.x * 8.0 + uTime * 1.9);
    float pulseWave = 0.72 + 0.28 * sin(vUv.x * 20.0 - uTime * 4.8 + uLaneOffset * 2.0);

    vec3 col = mix(uColorEmerald, uColorAqua, vCrest * 0.42);
    col = mix(col, uColorMint, clamp(edgeY * 0.7 + vCrest * 0.3, 0.0, 1.0));
    col = mix(col, vec3(0.97, 1.0, 0.99), pow(edgeY, 3.2) * 0.62);

    float alpha = edgeX * edgeY * strands * microSilk * pulseWave * uIntensity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// Sparkling 4-point diamond star & soft bokeh dust shader
const SPARK_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uConverge;
  uniform float uBurst;
  uniform float uVortex;
  uniform float uPixelRatio;

  attribute float aPhase;
  attribute float aRadius;
  attribute float aSize;
  attribute float aLane;

  varying float vAlpha;
  varying float vSpark;

  void main() {
    float t = fract(aPhase + uTime * uSpeed);
    float x = mix(-6.2, 5.6, t);
    float env = sin(t * 3.14159265);

    float angle = t * 8.2 - uTime * (1.45 + uSpeed * 4.0) + aLane * 2.08;
    float y = sin(angle) * 0.54 * env + (aRadius - 0.5) * 0.68 * env;
    float z = cos(angle) * 0.50 * env;

    // Gentle orbital vortex swirl near chamber during intake
    if (uVortex > 0.01) {
      float swirl = uTime * 2.4 + aPhase * 6.283;
      float pull = smoothstep(0.45, 0.0, t) * uVortex;
      y += sin(swirl) * 0.28 * pull;
      z += cos(swirl) * 0.28 * pull;
    }

    vec3 centerTarget = vec3(-0.9, 0.05, 0.35);
    vec3 pos = vec3(x, y, z);
    pos = mix(pos, centerTarget + (pos - centerTarget) * 0.14, uConverge * smoothstep(0.1, 0.85, t));

    if (uBurst > 0.001) {
      vec3 dir = normalize(pos - centerTarget + vec3(0.01, 0.02, 0.01));
      pos += dir * uBurst * (1.45 + aRadius * 1.7);
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float twinkle = 0.62 + 0.38 * sin(uTime * 5.8 + aPhase * 48.0);
    gl_PointSize = clamp(aSize * twinkle * (1.0 + uBurst * 1.45) * uPixelRatio * (20.0 / max(-mvPos.z, 1.0)), 2.2, 36.0);

    float fadeX = smoothstep(0.0, 0.11, t) * smoothstep(1.0, 0.85, t);
    vAlpha = fadeX * twinkle * (0.72 + uBurst * 0.45);
    vSpark = aRadius;
  }
`;

const SPARK_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorCore;
  uniform vec3 uColorMint;

  varying float vAlpha;
  varying float vSpark;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float star = exp(-abs(uv.x) * 18.0) * exp(-abs(uv.y) * 5.2)
               + exp(-abs(uv.y) * 18.0) * exp(-abs(uv.x) * 5.2);
    float bokeh = smoothstep(0.5, 0.0, d);
    float shape = mix(bokeh, max(bokeh * 0.65, star * 1.05), step(0.62, vSpark));

    vec3 col = mix(uColorCore, uColorMint, smoothstep(0.36, 0.0, d));
    col = mix(col, vec3(1.0), smoothstep(0.16, 0.0, d) * 0.78);

    gl_FragColor = vec4(col, clamp(shape, 0.0, 1.0) * vAlpha);
  }
`;

// Aspect-corrected delicate anamorphic prism flare (replaces stretched oval shockwave)
const FLARE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLARE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uFlareProgress;
  uniform float uFlareOpacity;
  varying vec2 vUv;

  void main() {
    // True 1:1 square UV so geometry is never distorted into an oval
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p);

    // Smooth artistic fade envelope: crisp bloom in, silky long tail out
    float env = sin(clamp(uFlareProgress, 0.0, 1.0) * 3.14159265);
    float tail = pow(1.0 - clamp(uFlareProgress, 0.0, 1.0), 1.5);
    float scale = 0.55 + uFlareProgress * 0.95;
    vec2 sp = p / max(scale, 0.1);

    // Delicate 4-point optical prism star flare + soft diagonal shimmer + subtle mint aura
    float hRay = exp(-abs(sp.y) * 22.0) * exp(-abs(sp.x) * 2.6);
    float vRay = exp(-abs(sp.x) * 24.0) * exp(-abs(sp.y) * 3.4);
    vec2 diag = vec2(sp.x + sp.y, sp.x - sp.y) * 0.7071;
    float dRay = (exp(-abs(diag.x) * 26.0) * exp(-abs(diag.y) * 4.8)
                + exp(-abs(diag.y) * 26.0) * exp(-abs(diag.x) * 4.8)) * 0.42;

    float coreBloom = exp(-dot(sp, sp) * 6.5) * 0.75;
    float softAura = exp(-d * 3.2) * 0.24 * tail;

    float energy = (hRay * 0.85 + vRay * 0.72 + dRay + coreBloom + softAura) * env * uFlareOpacity;
    if (energy < 0.004) discard;

    vec3 col = mix(vec3(0.0, 0.84, 0.52), vec3(0.76, 1.0, 0.92), clamp(coreBloom + hRay * 0.5, 0.0, 1.0));
    col = mix(col, vec3(1.0), clamp(coreBloom * 0.9 + (hRay * vRay) * 0.8, 0.0, 1.0));

    gl_FragColor = vec4(col, clamp(energy, 0.0, 0.92));
  }
`;

// Zero-gravity crystalline stardust fountain bursting gently on resume completion
const FOUNTAIN_VERTEX_SHADER = /* glsl */ `
  uniform float uProgress;
  uniform float uPixelRatio;

  attribute vec3 aVelocity;
  attribute float aSize;
  attribute float aSeed;

  varying float vAlpha;
  varying float vSeed;

  void main() {
    float t = clamp(uProgress, 0.0, 1.0);
    // Ease-out radial bloom + gentle buoyant upward float like luminous champagne embers
    float easeOut = 1.0 - pow(1.0 - t, 3.0);
    vec3 pos = aVelocity * easeOut * 2.6;
    pos.y += t * t * 1.15;
    pos.x += sin(t * 7.0 + aSeed * 12.0) * 0.14 * t;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float twinkle = 0.6 + 0.4 * sin(t * 22.0 + aSeed * 40.0);
    float fade = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.42, 1.0, t));
    gl_PointSize = clamp(aSize * twinkle * (1.0 - t * 0.35) * uPixelRatio * (18.0 / max(-mvPos.z, 1.0)), 2.0, 30.0);
    vAlpha = fade * twinkle;
    vSeed = aSeed;
  }
`;

const FOUNTAIN_FRAGMENT_SHADER = /* glsl */ `
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Crisp 4-point diamond star glint
    float star = exp(-abs(uv.x) * 16.0) * exp(-abs(uv.y) * 4.6)
               + exp(-abs(uv.y) * 16.0) * exp(-abs(uv.x) * 4.6);
    float orb = smoothstep(0.5, 0.0, d);
    float shape = mix(orb, max(orb * 0.55, star), step(0.45, vSeed));

    vec3 col = mix(vec3(0.04, 0.86, 0.54), vec3(0.78, 1.0, 0.92), smoothstep(0.35, 0.0, d));
    col = mix(col, vec3(1.0), smoothstep(0.18, 0.0, d) * 0.85);

    gl_FragColor = vec4(col, clamp(shape, 0.0, 1.0) * vAlpha);
  }
`;

// Parabolic luminous resume comet beam
const BEAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uBeamProgress;
  uniform float uBeamOpacity;
  varying vec2 vUv;

  void main() {
    float head = uBeamProgress;
    float arcOffset = sin(vUv.x * 3.14159265) * 0.24;
    float dy = vUv.y - (0.5 + arcOffset * 0.55);
    float trail = smoothstep(head - 0.42, head, vUv.x) * (1.0 - smoothstep(head, head + 0.04, vUv.x));
    float coreY = exp(-pow(dy * 9.0, 2.0));
    float headOrb = exp(-pow((vUv.x - head) * 26.0, 2.0)) * exp(-pow(dy * 12.0, 2.0));
    float alpha = (trail * coreY + headOrb * 1.2) * uBeamOpacity;
    if (alpha < 0.003) discard;
    vec3 col = mix(vec3(0.0, 0.84, 0.50), vec3(0.98, 1.0, 0.99), clamp(coreY * 0.65 + headOrb, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

interface FloatingOrbItem {
  mesh: THREE.Object3D;
  basePos: THREE.Vector3;
  speed: number;
  amp: number;
  rotSpeed: number;
  phase: number;
}

export class SpatialVisualEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private rafId: number | null = null;
  private clock = new THREE.Clock();

  private ribbonUniformsList: Array<Record<string, THREE.IUniform>> = [];
  private sparkUniforms: Record<string, THREE.IUniform> | null = null;
  private flareUniforms: Record<string, THREE.IUniform> | null = null;
  private flareMesh: THREE.Mesh | null = null;
  private fountainUniforms: Record<string, THREE.IUniform> | null = null;
  private fountainPoints: THREE.Points | null = null;
  private beamUniforms: Record<string, THREE.IUniform> | null = null;
  private beamMesh: THREE.Mesh | null = null;
  private floorGroup: THREE.Group | null = null;
  private floatingOrbs: FloatingOrbItem[] = [];

  private targetSpeed = 0.095;
  private currentSpeed = 0.095;
  private targetConverge = 0;
  private currentConverge = 0;
  private targetVortex = 0;
  private currentVortex = 0;
  private targetIntensity = 0.64;
  private currentIntensity = 0.64;
  private burstValue = 0;
  private flareProgress = 1;
  private flareOpacity = 0;
  private fountainProgress = 1;
  private beamProgress = 1;
  private beamOpacity = 0;
  private beamY = 0;

  private pointerX = 0;
  private pointerY = 0;

  private state: SpatialEngineState;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, initialState: SpatialEngineState) {
    this.container = container;
    this.state = { ...initialState };
    this.init();
  }

  private init() {
    try {
      const width = Math.max(this.container.clientWidth, 320);
      const height = Math.max(this.container.clientHeight, 320);

      const maxDpr = this.state.tier === 'high' ? 2 : this.state.tier === 'medium' ? 1.5 : 1;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

      const renderer = new THREE.WebGLRenderer({
        antialias: this.state.tier !== 'low',
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height);
      renderer.setClearColor(0x000000, 0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      this.container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = this.envRT.texture;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      camera.position.set(0, 0.28, 9.4);

      const key = new THREE.DirectionalLight(0xffffff, 1.8);
      key.position.set(4, 6, 6);
      scene.add(key);

      const emeraldLight = new THREE.PointLight(0x00e082, 2.8, 18);
      emeraldLight.position.set(-2.5, 1.5, 3.0);
      scene.add(emeraldLight);

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;

      this.buildSculpturalGlassOrbs();
      this.buildSilkyRibbons();
      this.buildSparkParticles(dpr);
      this.buildFloorPedestalRings();
      this.buildPrismFlare();
      this.buildStardustFountain(dpr);
      this.buildDeliveryBeam();

      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);

      this.syncState(this.state);
      this.animate();
    } catch {
      this.dispose();
    }
  }

  private buildSculpturalGlassOrbs() {
    if (!this.scene || this.state.tier === 'low') return;

    const glassCrystalMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#c8fae4'),
      emissive: new THREE.Color('#00c875'),
      emissiveIntensity: 0.16,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.34,
      envMapIntensity: 1.4,
    });

    const prismWireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#42f5a8'),
      transparent: true,
      opacity: 0.24,
    });

    const configs = [
      { type: 'ring', pos: new THREE.Vector3(-4.9, 2.35, -4.4), scale: 0.68, speed: 0.52, amp: 0.18, rot: 0.24, mat: glassCrystalMat },
      { type: 'octa', pos: new THREE.Vector3(5.05, 2.25, -4.2), scale: 0.34, speed: 0.68, amp: 0.16, rot: 0.28, mat: glassCrystalMat },
      { type: 'ring', pos: new THREE.Vector3(4.1, -1.85, -4.5), scale: 0.56, speed: 0.46, amp: 0.15, rot: -0.22, mat: prismWireMat },
      { type: 'octa', pos: new THREE.Vector3(-3.4, -1.9, -4.3), scale: 0.22, speed: 0.78, amp: 0.18, rot: 0.32, mat: glassCrystalMat },
      { type: 'ring', pos: new THREE.Vector3(0.45, 2.65, -5.0), scale: 0.42, speed: 0.58, amp: 0.20, rot: 0.3, mat: prismWireMat },
    ];

    configs.forEach((cfg, idx) => {
      const geo =
        cfg.type === 'ring'
          ? new THREE.TorusGeometry(cfg.scale, 0.032, 16, 72)
          : new THREE.OctahedronGeometry(cfg.scale, 0);
      const mesh = new THREE.Mesh(geo, cfg.mat);
      mesh.position.copy(cfg.pos);
      mesh.rotation.set(idx * 0.7, idx * 1.1, idx * 0.4);
      this.scene!.add(mesh);
      this.floatingOrbs.push({
        mesh,
        basePos: cfg.pos.clone(),
        speed: cfg.speed,
        amp: cfg.amp,
        rotSpeed: cfg.rot,
        phase: idx * 1.4,
      });
    });
  }

  private buildSilkyRibbons() {
    if (!this.scene) return;
    const laneConfigs = [
      { offset: 0.0, width: 1.25, y: -0.1, z: -0.35, emerald: '#00C875', mint: '#A8FFDC', aqua: '#4FE3C1' },
      { offset: 1.9, width: 0.86, y: -0.22, z: -0.12, emerald: '#10DF86', mint: '#DCFFF0', aqua: '#75F0D2' },
      { offset: 3.7, width: 0.62, y: 0.05, z: 0.08, emerald: '#00B368', mint: '#BAFCE2', aqua: '#5DE6C5' },
      { offset: 5.2, width: 0.42, y: -0.32, z: 0.22, emerald: '#25E693', mint: '#F2FFF9', aqua: '#94F7DE' },
    ];

    const segX = this.state.tier === 'low' ? 48 : 120;
    laneConfigs.forEach((cfg) => {
      const geo = new THREE.PlaneGeometry(13.0, cfg.width, segX, 14);
      const uniforms: Record<string, THREE.IUniform> = {
        uTime: { value: 0 },
        uSpeed: { value: 0.1 },
        uWaveAmp: { value: 1.0 },
        uLaneOffset: { value: cfg.offset },
        uVortex: { value: 0 },
        uIntensity: { value: 0.64 },
        uColorEmerald: { value: new THREE.Color(cfg.emerald) },
        uColorMint: { value: new THREE.Color(cfg.mint) },
        uColorAqua: { value: new THREE.Color(cfg.aqua) },
      };
      const mat = new THREE.ShaderMaterial({
        vertexShader: RIBBON_VERTEX_SHADER,
        fragmentShader: RIBBON_FRAGMENT_SHADER,
        uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(-0.3, cfg.y, cfg.z);
      this.scene!.add(mesh);
      this.ribbonUniformsList.push(uniforms);
    });
  }

  private buildSparkParticles(dpr: number) {
    if (!this.scene) return;
    const count = this.state.tier === 'high' ? 540 : this.state.tier === 'medium' ? 280 : 100;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const radii = new Float32Array(count);
    const sizes = new Float32Array(count);
    const lanes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      phases[i] = Math.random();
      radii[i] = Math.random();
      sizes[i] = 2.8 + Math.random() * 6.8;
      lanes[i] = i % 4;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aLane', new THREE.BufferAttribute(lanes, 1));

    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uSpeed: { value: 0.095 },
      uConverge: { value: 0 },
      uBurst: { value: 0 },
      uVortex: { value: 0 },
      uPixelRatio: { value: dpr },
      uColorCore: { value: new THREE.Color('#00C875') },
      uColorMint: { value: new THREE.Color('#D2FFEB') },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERTEX_SHADER,
      fragmentShader: SPARK_FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    points.position.set(-0.2, -0.05, 0.18);
    this.scene.add(points);
    this.sparkUniforms = uniforms;
  }

  private buildFloorPedestalRings() {
    if (!this.scene) return;
    const group = new THREE.Group();
    group.position.set(0, -2.52, -0.5);
    group.rotation.x = -Math.PI / 2.28;

    const specs = [
      { inner: 2.25, outer: 2.34, color: '#ffffff', opacity: 0.78 },
      { inner: 3.12, outer: 3.22, color: '#8CF7CA', opacity: 0.56 },
      { inner: 4.5, outer: 4.62, color: '#ffffff', opacity: 0.62 },
    ];
    specs.forEach((s) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(s.inner, s.outer, 128),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(s.color),
          transparent: true,
          opacity: s.opacity,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      group.add(ring);
    });

    this.scene.add(group);
    this.floorGroup = group;
  }

  private buildPrismFlare() {
    if (!this.scene) return;
    const uniforms: Record<string, THREE.IUniform> = {
      uFlareProgress: { value: 1 },
      uFlareOpacity: { value: 0 },
    };
    // True 1:1 square plane prevents any oval distortion
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 7.2),
      new THREE.ShaderMaterial({
        vertexShader: FLARE_VERTEX_SHADER,
        fragmentShader: FLARE_FRAGMENT_SHADER,
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    plane.position.set(-1.1, 0.08, 1.1);
    this.scene.add(plane);
    this.flareMesh = plane;
    this.flareUniforms = uniforms;
  }

  private buildStardustFountain(dpr: number) {
    if (!this.scene) return;
    const count = this.state.tier === 'high' ? 180 : this.state.tier === 'medium' ? 110 : 48;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.85;
      const speed = 0.45 + Math.random() * 1.15;
      velocities[i * 3] = Math.cos(theta) * Math.cos(phi) * speed;
      velocities[i * 3 + 1] = Math.sin(phi) * speed * 0.95 + 0.25;
      velocities[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * speed * 0.6;
      sizes[i] = 3.2 + Math.random() * 6.2;
      seeds[i] = Math.random();
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aVelocity', new THREE.BufferAttribute(velocities, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    const uniforms: Record<string, THREE.IUniform> = {
      uProgress: { value: 1 },
      uPixelRatio: { value: dpr },
    };
    const points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: FOUNTAIN_VERTEX_SHADER,
        fragmentShader: FOUNTAIN_FRAGMENT_SHADER,
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    points.position.set(-1.1, 0.05, 1.15);
    points.visible = false;
    this.scene.add(points);
    this.fountainPoints = points;
    this.fountainUniforms = uniforms;
  }

  private buildDeliveryBeam() {
    if (!this.scene) return;
    const uniforms: Record<string, THREE.IUniform> = {
      uBeamProgress: { value: 1 },
      uBeamOpacity: { value: 0 },
    };
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 1.35),
      new THREE.ShaderMaterial({
        vertexShader: BEAM_VERTEX_SHADER,
        fragmentShader: BEAM_FRAGMENT_SHADER,
        uniforms,
        transparent: true,
        depthWrite: false,
      }),
    );
    mesh.position.set(1.1, 0, 0.65);
    this.scene.add(mesh);
    this.beamMesh = mesh;
    this.beamUniforms = uniforms;
  }

  public setPointer(normX: number, normY: number) {
    this.pointerX = normX;
    this.pointerY = normY;
  }

  public syncState(next: SpatialEngineState) {
    this.state = { ...next };
    if (next.reducedMotion) {
      this.targetSpeed = 0.015;
      this.targetConverge = 0;
      this.targetVortex = 0;
      this.targetIntensity = 0.42;
      return;
    }

    switch (next.phase) {
      case 'idle':
        this.targetSpeed = 0.085;
        this.targetConverge = 0;
        this.targetVortex = 0;
        this.targetIntensity = 0.58;
        break;
      case 'absorbing':
      case 'parsing':
        this.targetSpeed = 0.21;
        this.targetConverge = 0.3;
        this.targetVortex = 1.0;
        this.targetIntensity = 0.88;
        break;
      case 'optimizing':
        this.targetSpeed = 0.27;
        this.targetConverge = 0.92;
        this.targetVortex = 0.65;
        this.targetIntensity = 0.98;
        break;
      case 'ready':
        this.targetSpeed = 0.125;
        this.targetConverge = 0;
        this.targetVortex = 0;
        this.targetIntensity = 0.72;
        break;
      case 'launching':
      case 'delivering':
        this.targetSpeed = 0.28;
        this.targetConverge = 0;
        this.targetVortex = 0.3;
        this.targetIntensity = 0.9;
        break;
      case 'paused':
        this.targetSpeed = 0.012;
        this.targetConverge = 0;
        this.targetVortex = 0;
        this.targetIntensity = 0.34;
        break;
      case 'completed':
        this.targetSpeed = 0.1;
        this.targetConverge = 0;
        this.targetVortex = 0;
        this.targetIntensity = 0.72;
        break;
      case 'failed':
        this.targetSpeed = 0.02;
        this.targetConverge = 0;
        this.targetVortex = 0;
        this.targetIntensity = 0.28;
        break;
    }
  }

  public trigger(type: EffectSignalType, platformId?: string) {
    if (this.state.reducedMotion) return;
    if (type === 'burst') {
      // Positioned gracefully over the AI Resume card — optical prism star flare + champagne stardust fountain
      this.burstValue = 0.72;
      this.flareProgress = 0;
      this.flareOpacity = 0.88;
      this.fountainProgress = 0;
      if (this.flareMesh) this.flareMesh.position.set(-1.1, 0.08, 1.1);
      if (this.fountainPoints) {
        this.fountainPoints.position.set(-1.1, 0.05, 1.15);
        this.fountainPoints.visible = true;
      }
    } else if (type === 'launch-wave' || type === 'complete') {
      this.burstValue = 0.82;
      this.flareProgress = 0;
      this.flareOpacity = 0.96;
      this.fountainProgress = 0;
      if (this.flareMesh) this.flareMesh.position.set(0.0, 0.05, 1.1);
      if (this.fountainPoints) {
        this.fountainPoints.position.set(0.0, 0.0, 1.15);
        this.fountainPoints.visible = true;
      }
    } else if (type === 'beam' || type === 'applied') {
      this.beamProgress = 0;
      this.beamOpacity = 1.0;
      const laneOffsets: Record<string, number> = { boss: 0.7, job51: 0.22, zhilian: -0.22, liepin: -0.7 };
      this.beamY = laneOffsets[platformId ?? 'boss'] ?? 0;
    }
  }

  private handleResize() {
    if (!this.renderer || !this.camera) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private animate = () => {
    this.rafId = window.requestAnimationFrame(this.animate);
    if (!this.renderer || !this.scene || !this.camera) return;

    const delta = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    this.currentSpeed += (this.targetSpeed - this.currentSpeed) * Math.min(1, delta * 3.5);
    this.currentConverge += (this.targetConverge - this.currentConverge) * Math.min(1, delta * 3.2);
    this.currentVortex += (this.targetVortex - this.currentVortex) * Math.min(1, delta * 3.2);
    this.currentIntensity += (this.targetIntensity - this.currentIntensity) * Math.min(1, delta * 3.5);
    this.burstValue = Math.max(0, this.burstValue - delta * 1.05);

    if (!this.state.reducedMotion) {
      const targetCamX = this.pointerX * 0.42;
      const targetCamY = 0.28 - this.pointerY * 0.24;
      this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, delta * 3.0);
      this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, delta * 3.0);
      this.camera.lookAt(0, 0, 0);

      this.floatingOrbs.forEach((orb) => {
        orb.mesh.position.y = orb.basePos.y + Math.sin(elapsed * orb.speed + orb.phase) * orb.amp;
        orb.mesh.position.x = orb.basePos.x + Math.cos(elapsed * orb.speed * 0.7 + orb.phase) * (orb.amp * 0.55);
        orb.mesh.rotation.x += delta * orb.rotSpeed * 0.65;
        orb.mesh.rotation.y += delta * orb.rotSpeed;
      });
    }

    this.ribbonUniformsList.forEach((u) => {
      u.uTime.value = elapsed;
      u.uSpeed.value = this.currentSpeed;
      u.uIntensity.value = this.currentIntensity;
      u.uVortex.value = this.currentVortex;
      u.uWaveAmp.value = this.state.scene === 'running' ? 1.3 : 1.05;
    });

    if (this.sparkUniforms) {
      this.sparkUniforms.uTime.value = elapsed;
      this.sparkUniforms.uSpeed.value = this.currentSpeed;
      this.sparkUniforms.uConverge.value = this.currentConverge;
      this.sparkUniforms.uBurst.value = this.burstValue;
      this.sparkUniforms.uVortex.value = this.currentVortex;
    }

    if (this.flareUniforms) {
      if (this.flareProgress < 1.0) {
        this.flareProgress = Math.min(1.0, this.flareProgress + delta * 0.95);
        this.flareUniforms.uFlareProgress.value = this.flareProgress;
        this.flareUniforms.uFlareOpacity.value = this.flareOpacity;
      } else {
        this.flareUniforms.uFlareOpacity.value = 0;
      }
    }

    if (this.fountainUniforms && this.fountainPoints) {
      if (this.fountainProgress < 1.0) {
        this.fountainProgress = Math.min(1.0, this.fountainProgress + delta * 0.62);
        this.fountainUniforms.uProgress.value = this.fountainProgress;
      } else {
        this.fountainPoints.visible = false;
      }
    }

    if (this.beamUniforms && this.beamMesh) {
      if (this.beamProgress < 1.0) {
        this.beamProgress = Math.min(1.0, this.beamProgress + delta * 1.65);
        this.beamUniforms.uBeamProgress.value = this.beamProgress;
        this.beamUniforms.uBeamOpacity.value = this.beamOpacity * Math.sin(this.beamProgress * Math.PI);
        this.beamMesh.position.y = this.beamY;
      } else {
        this.beamUniforms.uBeamOpacity.value = 0;
      }
    }

    if (this.floorGroup && !this.state.reducedMotion) {
      const pulse = 1 + Math.sin(elapsed * 1.4) * 0.016;
      this.floorGroup.scale.set(pulse, pulse, 1);
      this.floorGroup.rotation.z = elapsed * 0.03;
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.envRT?.dispose();
    this.envRT = null;
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
  }
}
