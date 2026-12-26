import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlipHorizontal2,
  FlipVertical2,
  Grid,
  Loader2,
  RotateCcw,
  RotateCw,
  X,
} from 'lucide-react';
import { uploadMediaFile } from '../lib/memorialService';

interface PhotoEditorModalProps {
  src: string;
  folder: string;
  initialFileName?: string;
  onSave: (newUrl: string, editedFileName: string) => void;
  onClose: () => void;
}

type AspectPreset = 'original' | '1:1' | '4:3' | '3:4' | '16:9';

const ASPECT_OPTIONS: { id: AspectPreset; label: string; ratio: number | null }[] = [
  { id: 'original', label: 'Original', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
];

interface EditState {
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  aspect: AspectPreset;
  zoom: number;
  panX: number;
  panY: number;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
}

const DEFAULT_STATE: EditState = {
  rotation: 0,
  flipX: false,
  flipY: false,
  aspect: 'original',
  zoom: 1,
  panX: 0,
  panY: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
};

function computeOutputDimensions(
  imgWidth: number,
  imgHeight: number,
  rotation: number,
  aspect: AspectPreset,
  maxEdge: number,
): { outW: number; outH: number; rotatedW: number; rotatedH: number } {
  const isSwapped = rotation % 180 !== 0;
  const rotatedW = isSwapped ? imgHeight : imgWidth;
  const rotatedH = isSwapped ? imgWidth : imgHeight;

  const preset = ASPECT_OPTIONS.find((o) => o.id === aspect);
  const targetRatio = preset?.ratio ?? rotatedW / Math.max(rotatedH, 1);

  let outW: number;
  let outH: number;
  if (targetRatio >= 1) {
    outW = maxEdge;
    outH = Math.max(1, Math.round(maxEdge / targetRatio));
  } else {
    outH = maxEdge;
    outW = Math.max(1, Math.round(maxEdge * targetRatio));
  }

  return { outW, outH, rotatedW, rotatedH };
}

function drawEditedImage(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  state: EditState,
  maxEdge: number,
) {
  const { outW, outH, rotatedW, rotatedH } = computeOutputDimensions(
    img.naturalWidth,
    img.naturalHeight,
    state.rotation,
    state.aspect,
    maxEdge,
  );
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, outW, outH);
  ctx.fillStyle = '#141412';
  ctx.fillRect(0, 0, outW, outH);

  // Cover-fit scale so rotating or changing aspect ratio fills the frame cleanly.
  const coverScale = Math.max(outW / Math.max(rotatedW, 1), outH / Math.max(rotatedH, 1));
  const totalScale = coverScale * state.zoom;

  const drawW = rotatedW * totalScale;
  const drawH = rotatedH * totalScale;
  const maxOffsetX = Math.max(0, (drawW - outW) / 2);
  const maxOffsetY = Math.max(0, (drawH - outH) / 2);
  const offsetX = (state.panX / 100) * maxOffsetX;
  const offsetY = (state.panY / 100) * maxOffsetY;

  ctx.save();
  ctx.filter = `brightness(${state.brightness}%) contrast(${state.contrast}%) saturate(${state.saturation}%) sepia(${state.warmth}%)`;
  ctx.translate(outW / 2 + offsetX, outH / 2 + offsetY);
  ctx.rotate((state.rotation * Math.PI) / 180);
  ctx.scale(state.flipX ? -1 : 1, state.flipY ? -1 : 1);
  ctx.drawImage(
    img,
    -(img.naturalWidth * totalScale) / 2,
    -(img.naturalHeight * totalScale) / 2,
    img.naturalWidth * totalScale,
    img.naturalHeight * totalScale,
  );
  ctx.restore();
}

export function PhotoEditorModal({
  src,
  folder,
  initialFileName = 'photo',
  onSave,
  onClose,
}: PhotoEditorModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [state, setState] = useState<EditState>(DEFAULT_STATE);

  useEffect(() => {
    let active = true;
    setImg(null);
    setLoadError('');

    const image = new Image();
    if (/^https?:\/\//i.test(src)) {
      image.crossOrigin = 'anonymous';
    }
    image.onload = () => {
      if (!active) return;
      setImg(image);
    };
    image.onerror = () => {
      if (!active) return;
      setLoadError(
        'This external image cannot be loaded into the editor due to source site restrictions. Download it to your device and re-upload it to edit.',
      );
    };
    image.src = src;

    return () => {
      active = false;
    };
  }, [src]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  useEffect(() => {
    if (!img || !canvasRef.current) return;
    drawEditedImage(canvasRef.current, img, state, 960);
  }, [img, state]);

  const handleSave = useCallback(async () => {
    if (!img) return;
    setSaveError('');
    setSaving(true);
    try {
      const exportCanvas = document.createElement('canvas');
      drawEditedImage(exportCanvas, img, state, 1280);

      let blob: Blob | null = null;
      try {
        blob = await new Promise<Blob | null>((resolve) =>
          exportCanvas.toBlob(resolve, 'image/jpeg', 0.88),
        );
      } catch {
        throw new Error(
          'This external image host blocks editing exports. Download the image to your device and upload it to edit.',
        );
      }

      if (!blob) {
        throw new Error('Could not generate the edited image file.');
      }

      const cleanBase = initialFileName
        .replace(/\.[^.]+$/, '')
        .replace(/-edited$/, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .slice(0, 60) || 'photo';
      const editedName = `${cleanBase}-edited.jpg`;
      const file = new File([blob], editedName, { type: 'image/jpeg' });
      const newUrl = await uploadMediaFile(file, folder, editedName, 'image');
      onSave(newUrl, editedName);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save edited photo.');
    } finally {
      setSaving(false);
    }
  }, [folder, img, initialFileName, onSave, state]);

  const update = <K extends keyof EditState>(key: K, value: EditState[K]) => {
    setState((prev) => ({ ...prev, [key]: value }));
  };

  const applyPresetFilter = (preset: 'natural' | 'bw' | 'warm' | 'crisp') => {
    if (preset === 'natural') {
      setState((prev) => ({
        ...prev,
        brightness: 100,
        contrast: 100,
        saturation: 100,
        warmth: 0,
      }));
    } else if (preset === 'bw') {
      setState((prev) => ({
        ...prev,
        brightness: 102,
        contrast: 112,
        saturation: 0,
        warmth: 0,
      }));
    } else if (preset === 'warm') {
      setState((prev) => ({
        ...prev,
        brightness: 103,
        contrast: 104,
        saturation: 108,
        warmth: 24,
      }));
    } else if (preset === 'crisp') {
      setState((prev) => ({
        ...prev,
        brightness: 104,
        contrast: 116,
        saturation: 106,
        warmth: 0,
      }));
    }
  };

  return (
    <div
      className="fixed inset-0 h-dvh z-[70] bg-[#141412]/95 text-[#F5F1E9] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Edit photograph"
    >
      {/* Top Bar */}
      <div className="px-3.5 sm:px-5 md:px-8 pt-safe min-h-[56px] border-b border-[#2F2D27] flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        <div className="min-w-0">
          <h2 className="font-serif text-lg sm:text-xl md:text-2xl leading-none truncate">Edit photograph</h2>
          <p className="hidden sm:block text-[11px] text-[#9E9587] mt-1">
            Crop, rotate, adjust tone, and save as a new archive copy.
          </p>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={() => setState(DEFAULT_STATE)}
            className="px-2.5 sm:px-3 min-h-[24px] sm:min-h-[38px] text-xs border border-[#444038] text-[#D7CFC1] hover:border-[#C9BEA9] cursor-pointer disabled:opacity-50"
          >
            Reset
          </button>
          <button
            type="button"
            disabled={saving || !img || Boolean(loadError)}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3 sm:px-4 min-h-[24px] sm:min-h-[38px] text-xs font-medium bg-[#617565] text-[#F5F1E9] hover:bg-[#516354] cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{saving ? 'Saving...' : 'Save copy'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close editor"
            className="min-w-[24px] sm:min-w-[40px] min-h-[24px] sm:min-h-[40px] flex items-center justify-center text-[#B8B3AA] hover:text-[#F5F1E9] hover:bg-[#262520] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Editor Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        {/* Canvas Stage */}
        <div className="flex-1 min-h-[280px] flex flex-col items-center justify-center p-5 md:p-8 bg-[#10100E] relative">
          {loadError ? (
            <div className="max-w-md border border-[#6E443B] bg-[#241A18] p-5 text-xs text-[#F2B5A7] leading-relaxed text-center">
              {loadError}
            </div>
          ) : !img ? (
            <div className="flex items-center gap-2 text-xs text-[#A89F90]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading photograph...</span>
            </div>
          ) : (
            <div className="relative inline-flex items-center justify-center max-w-full max-h-[68vh] border border-[#2F2D27] bg-[#141412]">
              <canvas
                ref={canvasRef}
                className="block max-w-full max-h-[66vh] w-auto h-auto object-contain"
              />
              {showGrid && (
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-35">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="border border-[#F5F1E9]/30"
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {saveError && (
            <div className="mt-4 max-w-lg border border-[#6E443B] bg-[#241A18] px-4 py-2.5 text-xs text-[#F2B5A7]">
              {saveError}
            </div>
          )}
        </div>

        {/* Controls Sidebar */}
        <aside className="w-full lg:w-[320px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#2F2D27] bg-[#181816] px-4 sm:px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-6 lg:overflow-y-auto touch-scroll">
          {/* Transform */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] uppercase tracking-[0.14em] text-[#A89F90]">
                Transform
              </h3>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] border cursor-pointer ${
                  showGrid
                    ? 'border-[#C9BEA9] text-[#F5F1E9]'
                    : 'border-[#3E3C35] text-[#9E9587]'
                }`}
              >
                <Grid className="w-3 h-3" /> Grid
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => update('rotation', (state.rotation + 270) % 360)}
                className="flex flex-col items-center justify-center gap-1 py-2 border border-[#3E3C35] bg-[#1F1E1B] hover:border-[#C9BEA9] text-[10px] cursor-pointer"
                title="Rotate left 90°"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Left</span>
              </button>
              <button
                type="button"
                onClick={() => update('rotation', (state.rotation + 90) % 360)}
                className="flex flex-col items-center justify-center gap-1 py-2 border border-[#3E3C35] bg-[#1F1E1B] hover:border-[#C9BEA9] text-[10px] cursor-pointer"
                title="Rotate right 90°"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Right</span>
              </button>
              <button
                type="button"
                onClick={() => update('flipX', !state.flipX)}
                className={`flex flex-col items-center justify-center gap-1 py-2 border text-[10px] cursor-pointer ${
                  state.flipX
                    ? 'border-[#C9BEA9] bg-[#2D2B25] text-[#F5F1E9]'
                    : 'border-[#3E3C35] bg-[#1F1E1B] hover:border-[#C9BEA9]'
                }`}
                title="Flip horizontally"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span>Flip H</span>
              </button>
              <button
                type="button"
                onClick={() => update('flipY', !state.flipY)}
                className={`flex flex-col items-center justify-center gap-1 py-2 border text-[10px] cursor-pointer ${
                  state.flipY
                    ? 'border-[#C9BEA9] bg-[#2D2B25] text-[#F5F1E9]'
                    : 'border-[#3E3C35] bg-[#1F1E1B] hover:border-[#C9BEA9]'
                }`}
                title="Flip vertically"
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                <span>Flip V</span>
              </button>
            </div>
          </div>

          {/* Crop & Frame */}
          <div className="space-y-3 pt-4 border-t border-[#2C2B27]">
            <h3 className="text-[11px] uppercase tracking-[0.14em] text-[#A89F90]">
              Crop & Framing
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setState((prev) => ({ ...prev, aspect: opt.id, panX: 0, panY: 0 }))
                  }
                  className={`px-2.5 py-1 text-[11px] border cursor-pointer ${
                    state.aspect === opt.id
                      ? 'bg-[#F5F1E9] text-[#181816] border-[#F5F1E9]'
                      : 'border-[#3E3C35] text-[#CFC7B9] hover:border-[#C9BEA9]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <EditorSlider
              label="Zoom"
              value={state.zoom}
              min={1}
              max={3}
              step={0.05}
              display={`${Math.round(state.zoom * 100)}%`}
              onChange={(v) => update('zoom', v)}
            />
            <EditorSlider
              label="Position left / right"
              value={state.panX}
              min={-100}
              max={100}
              step={1}
              display={`${state.panX}`}
              onChange={(v) => update('panX', v)}
            />
            <EditorSlider
              label="Position up / down"
              value={state.panY}
              min={-100}
              max={100}
              step={1}
              display={`${state.panY}`}
              onChange={(v) => update('panY', v)}
            />
          </div>

          {/* Tone & Color */}
          <div className="space-y-3 pt-4 border-t border-[#2C2B27]">
            <h3 className="text-[11px] uppercase tracking-[0.14em] text-[#A89F90]">
              Tone & Finish
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'natural', label: 'Natural' },
                  { id: 'warm', label: 'Warm' },
                  { id: 'crisp', label: 'Crisp' },
                  { id: 'bw', label: 'B&W' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPresetFilter(preset.id)}
                  className="py-1.5 text-[11px] border border-[#3E3C35] bg-[#1F1E1B] hover:border-[#C9BEA9] cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <EditorSlider
              label="Brightness"
              value={state.brightness}
              min={50}
              max={150}
              step={1}
              display={`${state.brightness}%`}
              onChange={(v) => update('brightness', v)}
            />
            <EditorSlider
              label="Contrast"
              value={state.contrast}
              min={50}
              max={150}
              step={1}
              display={`${state.contrast}%`}
              onChange={(v) => update('contrast', v)}
            />
            <EditorSlider
              label="Saturation"
              value={state.saturation}
              min={0}
              max={180}
              step={1}
              display={`${state.saturation}%`}
              onChange={(v) => update('saturation', v)}
            />
            <EditorSlider
              label="Warmth"
              value={state.warmth}
              min={0}
              max={60}
              step={1}
              display={`${state.warmth}%`}
              onChange={(v) => update('warmth', v)}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}

function EditorSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (next: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#C9BEA9]">{label}</span>
        <span className="text-[#9E9587] tabular-nums">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#617565] cursor-pointer"
      />
    </label>
  );
}
