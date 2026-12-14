import * as THREE from 'three';
import type { EffectSignalType, PerformanceTier, WorkspacePhase } from '@/stores/careerWorkspace';

export interface SpatialEngineState {
  phase: WorkspacePhase;
  scene: 'onboarding' | 'running';
  tier: PerformanceTier;
  reducedMotion: boolean;
}

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uSpread;
  uniform float uConverge;
  uniform float uBurst;
  uniform float uPixelRatio;

  attribute float aPhase;
  attribute float aRadius;
  attribute float aSize;
  attribute float aLane;

  varying float vAlpha;
  varying float vGlow;

  void main() {
    float t = fract(aPhase + uTime * uSpeed);
    float x = mix(-6.4, 6.4, t);

    // Double-helix energy stream flowing from left chamber to right platform orbit
    float waveFreq = 1.45 + aLane * 0.35;
    float env = sin(t * 3.14159265);
    float ribbonY = sin(t * 6.28318 * waveFreq - uTime * (1.2 + uSpeed * 3.0) + aLane * 2.1) * (0.62 * uSpread) * env;
    float ribbonZ = cos(t * 6.28318 * waveFreq - uTime * 1.1 + aLane * 1.7) * (0.45 * uSpread) * env;

    // Subtle convergence towards center-left resume card during optimizing
    vec3 targetPos = vec3(-0.7, 0.15, 0.2);
    vec3 streamPos = vec3(x, ribbonY + (aRadius - 0.5) * 0.75 * env, ribbonZ);
    vec3 finalPos = mix(streamPos, targetPos + (streamPos - targetPos) * 0.18, uConverge * smoothstep(0.1, 0.85, t));

    // Radial bloom push on resume completion burst
    if (uBurst > 0.001) {
      vec3 dir = normalize(finalPos - targetPos + vec3(0.001, 0.002, 0.001));
      finalPos += dir * uBurst * (1.4 + aRadius * 1.6);
    }

    vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float sizeScale = aSize * (1.28 + uBurst * 1.45) * uPixelRatio;
    gl_PointSize = clamp(sizeScale * (21.0 / max(-mvPosition.z, 1.0)), 2.2, 32.0);

    float edgeFade = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.86, t);
    vAlpha = edgeFade * (0.62 + 0.38 * sin(t * 3.14159 + uTime * 2.0 + aLane));
    vGlow = clamp(0.65 + uConverge * 0.45 + uBurst * 0.8, 0.0, 1.5);
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorCore;
  uniform vec3 uColorMint;

  varying float vAlpha;
  varying float vGlow;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float soft = smoothstep(0.5, 0.0, d);
    float core = smoothstep(0.24, 0.0, d);
    vec3 col = mix(uColorCore, uColorMint, core);
    col = mix(col, vec3(1.0), core * 0.45 * min(vGlow, 1.0));

    gl_FragColor = vec4(col, soft * vAlpha * min(vGlow, 1.0));
  }
`;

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
    float ring = smoothstep(0.14, 0.0, abs(dist - uWaveProgress * 1.25));
    float innerGlow = smoothstep(0.45, 0.0, abs(dist - uWaveProgress * 1.25)) * 0.28;
    float alpha = (ring * 0.72 + innerGlow) * uWaveOpacity * (1.0 - smoothstep(0.75, 1.0, uWaveProgress));
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(uColor, alpha);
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
    float trail = smoothstep(head - 0.32, head, vUv.x) * (1.0 - smoothstep(head, head + 0.04, vUv.x));
    float coreY = exp(-pow((vUv.y - 0.5) * 7.5, 2.0));
    float alpha = trail * coreY * uBeamOpacity;
    if (alpha < 0.003) discard;
    vec3 col = mix(vec3(0.0, 0.784, 0.459), vec3(0.85, 1.0, 0.94), coreY);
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

  private particleUniforms: Record<string, THREE.IUniform> | null = null;
  private waveUniforms: Record<string, THREE.IUniform> | null = null;
  private beamUniforms: Record<string, THREE.IUniform> | null = null;
  private ambientPoints: THREE.Points | null = null;
  private floorRing: THREE.Mesh | null = null;

  private targetSpeed = 0.09;
  private currentSpeed = 0.09;
  private targetConverge = 0;
  private currentConverge = 0;
  private burstValue = 0;
  private waveProgress = 1;
  private waveOpacity = 0;
  private beamProgress = 1;
  private beamOpacity = 0;
  private beamY = 0;
  private beamMesh: THREE.Mesh | null = null;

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
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(0, 0.35, 9.6);

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;

      this.buildEnergyStream(dpr);
      this.buildAmbientDust(dpr);
      this.buildFloorHalo();
      this.buildShockwavePlane();
      this.buildDeliveryBeam();

      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);

      this.syncState(this.state);
      this.animate();
    } catch {
      // Gracefully fall back to CSS atmosphere if WebGL context cannot be created.
      this.dispose();
    }
  }

  private buildEnergyStream(dpr: number) {
    if (!this.scene) return;
    const count = this.state.tier === 'high' ? 560 : this.state.tier === 'medium' ? 280 : 100;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const radii = new Float32Array(count);
    const sizes = new Float32Array(count);
    const lanes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = 0;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = 0;
      phases[i] = Math.random();
      radii[i] = Math.random();
      sizes[i] = 2.4 + Math.random() * 5.2;
      lanes[i] = i % 3;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aLane', new THREE.BufferAttribute(lanes, 1));

    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uSpeed: { value: 0.08 },
      uSpread: { value: 1.0 },
      uConverge: { value: 0 },
      uBurst: { value: 0 },
      uPixelRatio: { value: dpr },
      uColorCore: { value: new THREE.Color('#00C875') },
      uColorMint: { value: new THREE.Color('#8FF7CC') },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const points = new THREE.Points(geometry, material);
    points.position.set(0, 0.2, -0.4);
    this.scene.add(points);
    this.particleUniforms = uniforms;
  }

  private buildAmbientDust(dpr: number) {
    if (!this.scene) return;
    const count = this.state.tier === 'high' ? 140 : this.state.tier === 'medium' ? 70 : 28;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 16;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 4 - 1.2;
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
      color: new THREE.Color('#74DFB1'),
      size: 0.075 * dpr,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const points = new THREE.Points(geometry, material);
    this.scene.add(points);
    this.ambientPoints = points;
  }

  private buildFloorHalo() {
    if (!this.scene) return;
    const geometry = new THREE.RingGeometry(2.6, 4.9, 96);
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#B5F0D8'),
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2.25;
    mesh.position.set(0, -2.55, -0.8);
    this.scene.add(mesh);
    this.floorRing = mesh;
  }

  private buildShockwavePlane() {
    if (!this.scene) return;
    const geometry = new THREE.PlaneGeometry(14, 9);
    const uniforms: Record<string, THREE.IUniform> = {
      uWaveProgress: { value: 1 },
      uWaveOpacity: { value: 0 },
      uColor: { value: new THREE.Color('#00C875') },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: WAVE_VERTEX_SHADER,
      fragmentShader: WAVE_FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthWrite: false,
    });
    const plane = new THREE.Mesh(geometry, material);
    plane.position.set(0, 0, 0.8);
    this.scene.add(plane);
    this.waveUniforms = uniforms;
  }

  private buildDeliveryBeam() {
    if (!this.scene) return;
    const geometry = new THREE.PlaneGeometry(7.5, 0.7);
    const uniforms: Record<string, THREE.IUniform> = {
      uBeamProgress: { value: 1 },
      uBeamOpacity: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(1.2, 0, 0.5);
    this.scene.add(mesh);
    this.beamMesh = mesh;
    this.beamUniforms = uniforms;
  }

  public syncState(next: SpatialEngineState) {
    this.state = { ...next };
    if (next.reducedMotion) {
      this.targetSpeed = 0.015;
      this.targetConverge = 0;
      return;
    }

    switch (next.phase) {
      case 'idle':
        this.targetSpeed = 0.065;
        this.targetConverge = 0;
        break;
      case 'absorbing':
      case 'parsing':
        this.targetSpeed = 0.17;
        this.targetConverge = 0.25;
        break;
      case 'optimizing':
        this.targetSpeed = 0.24;
        this.targetConverge = 0.88;
        break;
      case 'ready':
        this.targetSpeed = 0.11;
        this.targetConverge = 0;
        break;
      case 'launching':
      case 'delivering':
        this.targetSpeed = 0.26;
        this.targetConverge = 0;
        break;
      case 'paused':
        this.targetSpeed = 0.012;
        this.targetConverge = 0;
        break;
      case 'completed':
        this.targetSpeed = 0.08;
        this.targetConverge = 0;
        break;
      case 'failed':
        this.targetSpeed = 0.02;
        this.targetConverge = 0;
        break;
    }
  }

  public trigger(type: EffectSignalType, platformId?: string) {
    if (this.state.reducedMotion) return;
    if (type === 'burst') {
      this.burstValue = 1.0;
      this.waveProgress = 0;
      this.waveOpacity = 0.65;
    } else if (type === 'launch-wave' || type === 'complete') {
      this.waveProgress = 0;
      this.waveOpacity = 0.92;
      this.burstValue = 0.7;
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
    this.burstValue = Math.max(0, this.burstValue - delta * 1.15);

    if (this.particleUniforms) {
      this.particleUniforms.uTime.value = elapsed;
      this.particleUniforms.uSpeed.value = this.currentSpeed;
      this.particleUniforms.uConverge.value = this.currentConverge;
      this.particleUniforms.uBurst.value = this.burstValue;
      this.particleUniforms.uSpread.value = this.state.scene === 'running' ? 1.35 : 0.95;
    }

    if (this.waveUniforms) {
      if (this.waveProgress < 1.0) {
        this.waveProgress = Math.min(1.0, this.waveProgress + delta * 0.95);
        this.waveUniforms.uWaveProgress.value = this.waveProgress;
        this.waveUniforms.uWaveOpacity.value = this.waveOpacity * (1.0 - this.waveProgress);
      } else {
        this.waveUniforms.uWaveOpacity.value = 0;
      }
    }

    if (this.beamUniforms && this.beamMesh) {
      if (this.beamProgress < 1.0) {
        this.beamProgress = Math.min(1.0, this.beamProgress + delta * 1.75);
        this.beamUniforms.uBeamProgress.value = this.beamProgress;
        this.beamUniforms.uBeamOpacity.value = this.beamOpacity * Math.sin(this.beamProgress * Math.PI);
        this.beamMesh.position.y = this.beamY;
      } else {
        this.beamUniforms.uBeamOpacity.value = 0;
      }
    }

    if (this.ambientPoints && !this.state.reducedMotion) {
      this.ambientPoints.rotation.y = elapsed * 0.025;
      this.ambientPoints.position.y = Math.sin(elapsed * 0.45) * 0.12;
    }

    if (this.floorRing && !this.state.reducedMotion) {
      const pulse = 1 + Math.sin(elapsed * 1.6) * 0.018;
      this.floorRing.scale.set(pulse, pulse, 1);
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
