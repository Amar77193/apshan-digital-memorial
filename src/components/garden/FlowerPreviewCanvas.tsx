import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { FlowerSpecies } from '../../types/memorial';
import { FLOWER_CATALOG, resolveVariety } from '../../lib/gardenCatalog';
import { buildGardenSpecimen, disposeObjectTree } from '../../lib/gardenBotany';

function createMiniBumpTextures(): { petalBump: THREE.CanvasTexture; leafBump: THREE.CanvasTexture } {
  const mk = (isLeaf: boolean) => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    if (isLeaf) {
      ctx.strokeStyle = '#C8C8C8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(64, 124);
      ctx.lineTo(64, 8);
      ctx.stroke();
      ctx.lineWidth = 1.4;
      for (let i = 1; i <= 6; i += 1) {
        const y = 112 - i * 15;
        ctx.beginPath();
        ctx.moveTo(64, y);
        ctx.lineTo(64 - 42, y - 16);
        ctx.moveTo(64, y);
        ctx.lineTo(64 + 42, y - 16);
        ctx.stroke();
      }
    } else {
      for (let i = -8; i <= 8; i += 1) {
        ctx.strokeStyle = 'rgba(195,195,195,0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(64, 124);
        ctx.quadraticCurveTo(64 + i * 4.5, 62, 64 + i * 8, 6);
        ctx.stroke();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { petalBump: mk(false), leafBump: mk(true) };
}

interface FlowerPreviewCanvasProps {
  species: FlowerSpecies;
  varietyId: string;
  className?: string;
}

/**
 * Compact interactive 3D botanical preview for inspecting a flower species and
 * natural colour variety before placing it in the memorial garden.
 */
export function FlowerPreviewCanvas({ species, varietyId, className = '' }: FlowerPreviewCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const specimenRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const texturesRef = useRef<{ petalBump: THREE.CanvasTexture; leafBump: THREE.CanvasTexture } | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);
  const [fallbackHex, setFallbackHex] = useState<string | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch {
      setFallbackHex(resolveVariety(species, varietyId).petalHex);
      return;
    }

    const width = Math.max(180, mount.clientWidth || 260);
    const height = Math.max(160, mount.clientHeight || 220);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EAE4D9');
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.08, 12);
    camera.position.set(0.68, 0.58, 1.12);

    const hemi = new THREE.HemisphereLight('#F3F7FA', '#6E6352', 0.95);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#FFF5E6', 1.65);
    key.position.set(1.6, 2.8, 1.9);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#C8DAE3', 0.55);
    rim.position.set(-1.6, 1.2, -1.5);
    scene.add(rim);

    const texSet = createMiniBumpTextures();
    texturesRef.current = texSet;

    // Minimal textured soil mound disc grounding the specimen
    const soilGeo = new THREE.CylinderGeometry(0.24, 0.27, 0.04, 24);
    const soilMat = new THREE.MeshStandardMaterial({ color: '#4A392B', roughness: 0.96, metalness: 0 });
    const soilDisc = new THREE.Mesh(soilGeo, soilMat);
    soilDisc.position.y = -0.02;
    scene.add(soilDisc);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 0.55;
    controls.maxDistance = 1.95;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minPolarAngle = 0.2;
    controls.target.set(0, 0.26, 0);
    controls.update();

    let rafId = 0;
    let disposed = false;
    let dirty = true;
    let angle = 0;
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
      if (!isSoftware && !userDragging && specimenRef.current) {
        angle += dt * 0.32;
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
      soilGeo.dispose();
      soilMat.dispose();
      texturesRef.current?.petalBump.dispose();
      texturesRef.current?.leafBump.dispose();
      texturesRef.current = null;
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderOnceRef.current = null;
      sceneRef.current = null;
    };
  }, []);

  // Rebuild specimen whenever species or variety changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) {
      setFallbackHex(resolveVariety(species, varietyId).petalHex);
      return;
    }
    setFallbackHex(null);
    if (specimenRef.current) {
      disposeObjectTree(specimenRef.current);
      scene.remove(specimenRef.current);
    }
    const next = buildGardenSpecimen({
      species,
      varietyId,
      seed: `preview:${species}:${varietyId}`,
      textures: texturesRef.current ?? undefined,
    });
    // Adjust camera framing cleanly to match specimen height
    const box = new THREE.Box3().setFromObject(next);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.25);
    const scaleFactor = 0.62 / maxDim;
    next.scale.multiplyScalar(scaleFactor);
    next.position.y = 0;

    scene.add(next);
    specimenRef.current = next;
    renderOnceRef.current?.();
  }, [species, varietyId]);

  if (fallbackHex) {
    const meta = FLOWER_CATALOG[species];
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EAE4D9] border border-[#D8D1C6] text-center p-4 ${className}`}
      >
        <div
          className="w-16 h-16 rounded-full border border-[#C6BCAE] mb-2"
          style={{ backgroundColor: fallbackHex }}
          aria-hidden="true"
        />
        <span className="font-serif text-sm text-[#232323]">{meta.commonName}</span>
        <span className="text-[11px] italic text-[#685545]">{meta.botanicalName}</span>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-label={`Interactive 3D preview of ${FLOWER_CATALOG[species].commonName}`}
      className={`relative w-full overflow-hidden bg-[#EAE4D9] border border-[#D8D1C6] touch-none cursor-grab active:cursor-grabbing ${className}`}
    />
  );
}
