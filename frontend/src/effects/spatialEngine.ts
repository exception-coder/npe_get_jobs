import * as THREE from 'three';
import type { EffectSignalType, PerformanceTier, WorkspacePhase } from '@/stores/careerWorkspace';

export interface SpatialEngineState {
  phase: WorkspacePhase;
  scene: 'onboarding' | 'running';
  tier: PerformanceTier;
  reducedMotion: boolean;
}

// Silky braided emerald volumetric ribbon shader (flows from chamber into AI resume & across stage)
const RIBBON_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uWaveAmp;
  uniform float uLaneOffset;

  varying vec2 vUv;
  varying float vCrest;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float xNorm = uv.x;
    float env = sin(xNorm * 3.14159265);
    float phase = xNorm * 8.4 - uTime * (1.5 + uSpeed * 4.2) + uLaneOffset;
    float waveY = sin(phase) * (0.42 * uWaveAmp) * env + cos(phase * 0.55 + uLaneOffset) * 0.16 * env;
    float waveZ = cos(phase * 0.9 + uLaneOffset) * 0.35 * env;

    pos.y += waveY;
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

  varying vec2 vUv;
  varying float vCrest;

  void main() {
    // Taper smoothly at both ends and vertically across ribbon thickness
    float edgeX = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.80, vUv.x);
    float edgeY = exp(-pow((vUv.y - 0.5) * 3.8, 2.0));

    // Fine silky longitudinal filaments inside the energy ribbon
    float strands = 0.52 + 0.48 * sin(vUv.y * 34.0 + vUv.x * 10.0 - uTime * 2.4 + uLaneOffset);
    float shimmer = 0.72 + 0.28 * sin(vUv.x * 22.0 - uTime * 4.5 + uLaneOffset * 2.0);

    vec3 col = mix(uColorEmerald, uColorMint, clamp(edgeY * 0.65 + vCrest * 0.35, 0.0, 1.0));
    col = mix(col, vec3(0.95, 1.0, 0.98), pow(edgeY, 3.0) * 0.55);

    float alpha = edgeX * edgeY * strands * shimmer * uIntensity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// Luminous star-sparkle particle shader floating along the energy ribbon
const SPARK_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uConverge;
  uniform float uBurst;
  uniform float uPixelRatio;

  attribute float aPhase;
  attribute float aRadius;
  attribute float aSize;
  attribute float aLane;

  varying float vAlpha;
  varying float vSpark;

  void main() {
    float t = fract(aPhase + uTime * uSpeed);
    float x = mix(-5.8, 5.2, t);
    float env = sin(t * 3.14159265);

    float angle = t * 7.8 - uTime * (1.4 + uSpeed * 3.8) + aLane * 2.05;
    float y = sin(angle) * 0.48 * env + (aRadius - 0.5) * 0.55 * env;
    float z = cos(angle) * 0.42 * env;

    vec3 centerTarget = vec3(-0.9, 0.1, 0.35);
    vec3 pos = vec3(x, y, z);
    pos = mix(pos, centerTarget + (pos - centerTarget) * 0.16, uConverge * smoothstep(0.1, 0.85, t));

    if (uBurst > 0.001) {
      vec3 dir = normalize(pos - centerTarget + vec3(0.01, 0.02, 0.01));
      pos += dir * uBurst * (1.25 + aRadius * 1.4);
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float twinkle = 0.65 + 0.35 * sin(uTime * 5.2 + aPhase * 40.0);
    gl_PointSize = clamp(aSize * twinkle * (1.0 + uBurst * 1.3) * uPixelRatio * (19.0 / max(-mvPos.z, 1.0)), 2.0, 34.0);

    float fadeX = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.84, t);
    vAlpha = fadeX * twinkle * (0.68 + uBurst * 0.4);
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

    // 4-point diamond star glint blended with soft bokeh orb
    float star = exp(-abs(uv.x) * 16.0) * exp(-abs(uv.y) * 5.0)
               + exp(-abs(uv.y) * 16.0) * exp(-abs(uv.x) * 5.0);
    float bokeh = smoothstep(0.5, 0.0, d);
    float shape = mix(bokeh, max(bokeh * 0.7, star * 0.9), step(0.68, vSpark));

    vec3 col = mix(uColorCore, uColorMint, smoothstep(0.35, 0.0, d));
    col = mix(col, vec3(1.0), smoothstep(0.18, 0.0, d) * 0.72);

    gl_FragColor = vec4(col, clamp(shape, 0.0, 1.0) * vAlpha);
  }
`;

// Expanding emerald energy wave & delivery light beam
const WAVE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WAVE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uWaveProgress;
  uniform float uWaveOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    float ring = smoothstep(0.11, 0.0, abs(dist - uWaveProgress * 1.25));
    float halo = smoothstep(0.38, 0.0, abs(dist - uWaveProgress * 1.25)) * 0.34;
    float alpha = (ring * 0.85 + halo) * uWaveOpacity * (1.0 - smoothstep(0.7, 1.0, uWaveProgress));
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(mix(uColor, vec3(0.88, 1.0, 0.95), ring * 0.5), alpha);
  }
`;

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
    float trail = smoothstep(head - 0.38, head, vUv.x) * (1.0 - smoothstep(head, head + 0.04, vUv.x));
    float coreY = exp(-pow((vUv.y - 0.5) * 8.0, 2.0));
    float alpha = trail * coreY * uBeamOpacity;
    if (alpha < 0.003) discard;
    vec3 col = mix(vec3(0.0, 0.82, 0.48), vec3(0.95, 1.0, 0.97), coreY);
    gl_FragColor = vec4(col, alpha);
  }
`;

export class SpatialVisualEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private rafId: number | null = null;
  private clock = new THREE.Clock();

  private ribbonUniformsList: Array<Record<string, THREE.IUniform>> = [];
  private sparkUniforms: Record<string, THREE.IUniform> | null = null;
  private waveUniforms: Record<string, THREE.IUniform> | null = null;
  private beamUniforms: Record<string, THREE.IUniform> | null = null;
  private beamMesh: THREE.Mesh | null = null;
  private floorGroup: THREE.Group | null = null;

  private targetSpeed = 0.095;
  private currentSpeed = 0.095;
  private targetConverge = 0;
  private currentConverge = 0;
  private targetIntensity = 0.56;
  private currentIntensity = 0.56;
  private burstValue = 0;
  private waveProgress = 1;
  private waveOpacity = 0;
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
      this.container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      camera.position.set(0, 0.3, 9.4);

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;

      this.buildSilkyRibbons();
      this.buildSparkParticles(dpr);
      this.buildFloorPedestalRings();
      this.buildShockwavePlane();
      this.buildDeliveryBeam();

      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);

      this.syncState(this.state);
      this.animate();
    } catch {
      this.dispose();
    }
  }

  private buildSilkyRibbons() {
    if (!this.scene) return;
    const laneConfigs = [
      { offset: 0.0, width: 1.05, y: 0.08, z: -0.25, emerald: '#00C875', mint: '#9BFFDA' },
      { offset: 2.1, width: 0.72, y: -0.06, z: -0.05, emerald: '#10D983', mint: '#D4FFEC' },
      { offset: 4.2, width: 0.52, y: 0.16, z: 0.12, emerald: '#00B368', mint: '#B2FBE0' },
    ];

    const segX = this.state.tier === 'low' ? 48 : 112;
    laneConfigs.forEach((cfg) => {
      const geo = new THREE.PlaneGeometry(12.2, cfg.width, segX, 12);
      const uniforms: Record<string, THREE.IUniform> = {
        uTime: { value: 0 },
        uSpeed: { value: 0.1 },
        uWaveAmp: { value: 1.0 },
        uLaneOffset: { value: cfg.offset },
        uIntensity: { value: 0.58 },
        uColorEmerald: { value: new THREE.Color(cfg.emerald) },
        uColorMint: { value: new THREE.Color(cfg.mint) },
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
      mesh.position.set(-0.35, cfg.y, cfg.z);
      this.scene!.add(mesh);
      this.ribbonUniformsList.push(uniforms);
    });
  }

  private buildSparkParticles(dpr: number) {
    if (!this.scene) return;
    const count = this.state.tier === 'high' ? 460 : this.state.tier === 'medium' ? 240 : 90;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const radii = new Float32Array(count);
    const sizes = new Float32Array(count);
    const lanes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      phases[i] = Math.random();
      radii[i] = Math.random();
      sizes[i] = 2.6 + Math.random() * 6.4;
      lanes[i] = i % 3;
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
      uPixelRatio: { value: dpr },
      uColorCore: { value: new THREE.Color('#00C875') },
      uColorMint: { value: new THREE.Color('#C4FFE6') },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERTEX_SHADER,
      fragmentShader: SPARK_FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    points.position.set(-0.2, 0.1, 0.15);
    this.scene.add(points);
    this.sparkUniforms = uniforms;
  }

  private buildFloorPedestalRings() {
    if (!this.scene) return;
    const group = new THREE.Group();
    group.position.set(0, -2.55, -0.6);
    group.rotation.x = -Math.PI / 2.28;

    const specs = [
      { inner: 2.35, outer: 2.44, color: '#ffffff', opacity: 0.72 },
      { inner: 3.15, outer: 3.24, color: '#9EF7D1', opacity: 0.48 },
      { inner: 4.55, outer: 4.65, color: '#ffffff', opacity: 0.56 },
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

  private buildShockwavePlane() {
    if (!this.scene) return;
    const uniforms: Record<string, THREE.IUniform> = {
      uWaveProgress: { value: 1 },
      uWaveOpacity: { value: 0 },
      uColor: { value: new THREE.Color('#00C875') },
    };
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 9.5),
      new THREE.ShaderMaterial({
        vertexShader: WAVE_VERTEX_SHADER,
        fragmentShader: WAVE_FRAGMENT_SHADER,
        uniforms,
        transparent: true,
        depthWrite: false,
      }),
    );
    plane.position.set(0, 0, 1.0);
    this.scene.add(plane);
    this.waveUniforms = uniforms;
  }

  private buildDeliveryBeam() {
    if (!this.scene) return;
    const uniforms: Record<string, THREE.IUniform> = {
      uBeamProgress: { value: 1 },
      uBeamOpacity: { value: 0 },
    };
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(8.0, 0.85),
      new THREE.ShaderMaterial({
        vertexShader: BEAM_VERTEX_SHADER,
        fragmentShader: BEAM_FRAGMENT_SHADER,
        uniforms,
        transparent: true,
        depthWrite: false,
      }),
    );
    mesh.position.set(1.1, 0, 0.6);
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
      this.targetIntensity = 0.38;
      return;
    }

    switch (next.phase) {
      case 'idle':
        this.targetSpeed = 0.085;
        this.targetConverge = 0;
        this.targetIntensity = 0.48;
        break;
      case 'absorbing':
      case 'parsing':
        this.targetSpeed = 0.19;
        this.targetConverge = 0.28;
        this.targetIntensity = 0.78;
        break;
      case 'optimizing':
        this.targetSpeed = 0.25;
        this.targetConverge = 0.88;
        this.targetIntensity = 0.92;
        break;
      case 'ready':
        this.targetSpeed = 0.12;
        this.targetConverge = 0;
        this.targetIntensity = 0.68;
        break;
      case 'launching':
      case 'delivering':
        this.targetSpeed = 0.26;
        this.targetConverge = 0;
        this.targetIntensity = 0.84;
        break;
      case 'paused':
        this.targetSpeed = 0.012;
        this.targetConverge = 0;
        this.targetIntensity = 0.32;
        break;
      case 'completed':
        this.targetSpeed = 0.09;
        this.targetConverge = 0;
        this.targetIntensity = 0.64;
        break;
      case 'failed':
        this.targetSpeed = 0.02;
        this.targetConverge = 0;
        this.targetIntensity = 0.25;
        break;
    }
  }

  public trigger(type: EffectSignalType, platformId?: string) {
    if (this.state.reducedMotion) return;
    if (type === 'burst') {
      this.burstValue = 1.0;
      this.waveProgress = 0;
      this.waveOpacity = 0.72;
    } else if (type === 'launch-wave' || type === 'complete') {
      this.waveProgress = 0;
      this.waveOpacity = 0.95;
      this.burstValue = 0.75;
    } else if (type === 'beam' || type === 'applied') {
      this.beamProgress = 0;
      this.beamOpacity = 0.95;
      const laneOffsets: Record<string, number> = { boss: 0.75, job51: 0.25, zhilian: -0.25, liepin: -0.75 };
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
    this.currentIntensity += (this.targetIntensity - this.currentIntensity) * Math.min(1, delta * 3.5);
    this.burstValue = Math.max(0, this.burstValue - delta * 1.15);

    if (!this.state.reducedMotion) {
      const targetCamX = this.pointerX * 0.32;
      const targetCamY = 0.3 - this.pointerY * 0.18;
      this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, delta * 3.2);
      this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, delta * 3.2);
      this.camera.lookAt(0, 0, 0);
    }

    this.ribbonUniformsList.forEach((u) => {
      u.uTime.value = elapsed;
      u.uSpeed.value = this.currentSpeed;
      u.uIntensity.value = this.currentIntensity;
      u.uWaveAmp.value = this.state.scene === 'running' ? 1.25 : 1.0;
    });

    if (this.sparkUniforms) {
      this.sparkUniforms.uTime.value = elapsed;
      this.sparkUniforms.uSpeed.value = this.currentSpeed;
      this.sparkUniforms.uConverge.value = this.currentConverge;
      this.sparkUniforms.uBurst.value = this.burstValue;
    }

    if (this.waveUniforms) {
      if (this.waveProgress < 1.0) {
        this.waveProgress = Math.min(1.0, this.waveProgress + delta * 0.92);
        this.waveUniforms.uWaveProgress.value = this.waveProgress;
        this.waveUniforms.uWaveOpacity.value = this.waveOpacity * (1.0 - this.waveProgress);
      } else {
        this.waveUniforms.uWaveOpacity.value = 0;
      }
    }

    if (this.beamUniforms && this.beamMesh) {
      if (this.beamProgress < 1.0) {
        this.beamProgress = Math.min(1.0, this.beamProgress + delta * 1.8);
        this.beamUniforms.uBeamProgress.value = this.beamProgress;
        this.beamUniforms.uBeamOpacity.value = this.beamOpacity * Math.sin(this.beamProgress * Math.PI);
        this.beamMesh.position.y = this.beamY;
      } else {
        this.beamUniforms.uBeamOpacity.value = 0;
      }
    }

    if (this.floorGroup && !this.state.reducedMotion) {
      const pulse = 1 + Math.sin(elapsed * 1.4) * 0.015;
      this.floorGroup.scale.set(pulse, pulse, 1);
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
  }
}
