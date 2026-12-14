import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';
import gsap from 'gsap';

export interface SpatialTiltOptions {
  baseRotateY?: number;
  baseRotateZ?: number;
  maxTilt?: number;
  disabled?: () => boolean;
}

/**
 * VisionOS-inspired tactile 3D tilt + pointer-tracked liquid-glass specular glare.
 * Sets CSS custom properties (--glare-x, --glare-y, --glare-opacity) and animates
 * smooth 3D rotation via GSAP without janky layout thrashing.
 */
export function useSpatialTilt(targetRef: Ref<HTMLElement | null>, options: SpatialTiltOptions = {}) {
  const baseY = options.baseRotateY ?? 0;
  const baseZ = options.baseRotateZ ?? 0;
  const maxTilt = options.maxTilt ?? 5.5;
  const hovering = ref(false);

  function onPointerMove(event: PointerEvent) {
    const el = targetRef.value;
    if (!el || options.disabled?.()) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    const nx = (px - 0.5) * 2;
    const ny = (py - 0.5) * 2;

    hovering.value = true;
    el.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-opacity', '1');

    gsap.to(el, {
      rotateY: baseY * 0.35 + nx * maxTilt,
      rotateX: -ny * (maxTilt * 0.78),
      rotateZ: baseZ * 0.2,
      y: -5,
      duration: 0.38,
      ease: 'power2.out',
      overwrite: 'auto',
    });
  }

  function onPointerLeave() {
    const el = targetRef.value;
    if (!el) return;
    hovering.value = false;
    el.style.setProperty('--glare-opacity', '0');

    gsap.to(el, {
      rotateY: baseY,
      rotateX: 0,
      rotateZ: baseZ,
      y: 0,
      duration: 0.65,
      ease: 'elastic.out(1, 0.72)',
      overwrite: 'auto',
    });
  }

  onMounted(() => {
    const el = targetRef.value;
    if (!el) return;
    el.style.setProperty('--glare-x', '50%');
    el.style.setProperty('--glare-y', '20%');
    el.style.setProperty('--glare-opacity', '0');
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerleave', onPointerLeave);
  });

  onBeforeUnmount(() => {
    const el = targetRef.value;
    if (!el) return;
    el.removeEventListener('pointermove', onPointerMove);
    el.removeEventListener('pointerleave', onPointerLeave);
  });

  return { hovering };
}
