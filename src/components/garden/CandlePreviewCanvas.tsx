import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CandleVarietyConfig } from '../../types/memorial';
import { buildCandleSpecimen } from '../../lib/candleGeometry';
import { disposeObjectTree } from '../../lib/gardenBotany';

interface CandlePreviewCanvasProps {
  variety: CandleVarietyConfig;
  className?: string;
}

/**
 * Compact interactive 3D preview of a candle variety seated in its holder on a dark granite disc.
 * Falls back cleanly to a calm colour swatch when WebGL is unavailable.
 */
export function CandlePreviewCanvas({ variety, className = '' }: CandlePreviewCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const specimenRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const flameUniformRef = useRef<{ uTime: { value: number } } | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);
  const [fallbackHex, setFallbackHex] = useState<string | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch {
      setFallbackHex(variety.waxHex);
      return;
    }

    const width = Math.max(180, mount.clientWidth || 260);
    const height = Math.max(160, mount.clientHeight || 220);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#2E2C29');
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.05, 6);
    camera.position.set(0.24, 0.24, 0.36);

    const hemi = new THREE.HemisphereLight('#F4EFE6', '#463E35', 0.9);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#FFF5E2', 1.35);
    key.position.set(1.2, 1.8, 1.2);
    scene.add(key);
    const warm = new THREE.PointLight('#FFB968', 0.75, 1.2, 2);
    warm.position.set(0, 0.24, 0.08);
    scene.add(warm);

    // Honed dark granite plinth disc grounding the holder
    const plinthGeo = new THREE.CylinderGeometry(0.14, 0.15, 0.025, 28);
    const plinthMat = new THREE.MeshStandardMaterial({ color: '#393633', roughness: 0.54, metalness: 0.14 });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.0125;
    scene.add(plinth);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 0.22;
    controls.maxDistance = 0.78;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minPolarAngle = 0.24;
    controls.target.set(0, 0.11, 0);
    controls.update();

    let rafId = 0;
    let disposed = false;
    let dirty = true;
    let angle = 0;
    let elapsed = 0;
    let userDragging = false;

    const renderFrame = () => {
      if (disposed) return;
      controls.update();
      renderer.render(scene, camera);
    };
    renderOnceRef.current = () => {
      dirty = true;
      renderFrame();
    };

    const onStart = () => {
      userDragging = true;
    };
    const onEnd = () => {
      userDragging = false;
    };
    const onChange = () => {
      dirty = true;
    };
    controls.addEventListener('start', onStart);
    controls.addEventListener('end', onEnd);
    controls.addEventListener('change', onChange);

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftware = /swiftshader|llvmpipe|software|mesa/i.test(rendererStr);

    let last = performance.now();
    const loop = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      if (flameUniformRef.current) {
        flameUniformRef.current.uTime.value = elapsed;
        dirty = true;
      }
      if (!isSoftware && !userDragging && specimenRef.current) {
        angle += dt * 0.28;
        specimenRef.current.rotation.y = angle;
        dirty = true;
      }
      if (dirty) {
        dirty = false;
        renderFrame();
      }
      if (!isSoftware) {
        rafId = requestAnimationFrame(loop);
      }
    };
    renderFrame();
    if (!isSoftware) {
      rafId = requestAnimationFrame(loop);
    }

    const onResize = () => {
      if (disposed || !mount) return;
      const w = Math.max(180, mount.clientWidth || 260);
      const h = Math.max(160, mount.clientHeight || 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderFrame();
    };
    let resizeRafId: number | null = null;
    const ro = new ResizeObserver(() => {
      if (resizeRafId !== null) return;
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = null;
        onResize();
      });
    });
    ro.observe(mount);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (resizeRafId !== null) cancelAnimationFrame(resizeRafId);
      ro.disconnect();
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('end', onEnd);
      controls.removeEventListener('change', onChange);
      controls.dispose();
      if (specimenRef.current) {
        disposeObjectTree(specimenRef.current);
        scene.remove(specimenRef.current);
        specimenRef.current = null;
      }
      plinthGeo.dispose();
      plinthMat.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      flameUniformRef.current = null;
      renderOnceRef.current = null;
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) {
      setFallbackHex(variety.waxHex);
      return;
    }
    setFallbackHex(null);
    if (specimenRef.current) {
      disposeObjectTree(specimenRef.current);
      scene.remove(specimenRef.current);
    }
    const built = buildCandleSpecimen({
      variety,
      holderStyle: variety.holderStyle,
      heightScale: 1,
      seed: variety.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 17),
      lit: true,
      includeHolder: true,
      includeFlame: true,
    });
    scene.add(built.group);
    specimenRef.current = built.group;
    flameUniformRef.current = built.flame ? built.flame.uniforms : null;
    renderOnceRef.current?.();
  }, [variety]);

  if (fallbackHex) {
    return (
      <div className={`flex flex-col items-center justify-center bg-[#2E2C29] border border-[#D8D1C6] p-4 ${className}`}>
        <div
          className="w-8 h-16 rounded-t-sm border border-[#7A7164] mb-2"
          style={{ backgroundColor: fallbackHex }}
          aria-hidden="true"
        />
        <span className="font-serif text-sm text-[#F5F1E9]">{variety.label}</span>
        <span className="text-[11px] text-[#CFC7BA]">{variety.heightCm} cm · {variety.holderStyle} holder</span>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-label={`Interactive 3D preview of ${variety.label} candle`}
      className={`relative w-full overflow-hidden bg-[#2E2C29] border border-[#4D4841] touch-none cursor-grab active:cursor-grabbing ${className}`}
    />
  );
}
