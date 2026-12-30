import { useEffect, useRef, useState } from 'react';
import { Droplets, Pause, Play, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { setWaterPaused, type LivingWaterEngineState } from '../../lib/livingWaterEngine';
import { setWaterSoundEnabled, subscribeWaterSound } from '../../lib/waterSound';
import {
  disableWaterTilt,
  enableWaterTilt,
  subscribeTiltStatus,
  type TiltStatus,
} from '../../lib/waterTiltController';

interface WaterControlsButtonProps {
  headerRef: React.RefObject<HTMLElement | null>;
  engineState: LivingWaterEngineState;
  isDarkSurface: boolean;
  focusRingClass: string;
}

/**
 * Features 8, 9 & 10: Serene popover controls for:
 * - Pause motion (persisted in localStorage)
 * - Tilt water (explicit DeviceOrientation toggle asking iOS permission on tap)
 * - Water sound (OFF by default, gentle Web Audio droplet plink)
 * All interactive controls use >=44px tap targets and WCAG AA contrast.
 */
export function WaterControlsButton({
  headerRef,
  engineState,
  isDarkSurface,
  focusRingClass,
}: WaterControlsButtonProps) {
  const [open, setOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [tiltStatus, setTiltStatus] = useState<TiltStatus>('off');
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => subscribeWaterSound(setSoundOn), []);
  useEffect(() => subscribeTiltStatus(setTiltStatus), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleTogglePause = () => {
    setWaterPaused(!engineState.paused);
  };

  const handleToggleTilt = () => {
    if (tiltStatus === 'active') {
      disableWaterTilt(headerRef.current);
      return;
    }
    // Called directly in the user tap handler so iOS requestPermission() succeeds
    void enableWaterTilt(headerRef.current);
  };

  const handleToggleSound = () => {
    setWaterSoundEnabled(!soundOn);
  };

  const panelSurface = isDarkSurface
    ? 'bg-[#14343C] text-[#F2F5F8] border-[#C7D8E5]/28'
    : 'bg-[#F7F5EF] text-[#14343C] border-[#3E7F8A]/26';

  const rowHover = isDarkSurface ? 'hover:bg-[#3E7F8A]/28' : 'hover:bg-[#DDEDEC]/65';
  const mutedText = isDarkSurface ? 'text-[#C7D8E5]' : 'text-[#2B4E56]';

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Water motion and sound controls"
        title="Water controls"
        className={`min-w-[28px] min-h-[28px] sm:min-w-[40px] sm:min-h-[40px] px-1.5 flex items-center justify-center border cursor-pointer ${focusRingClass} ${
          isDarkSurface
            ? 'border-[#C7D8E5]/28 bg-[#1B424B] text-[#F2F5F8] hover:bg-[#23525E]'
            : 'border-[#3E7F8A]/28 bg-[#F7F5EF] text-[#14343C] hover:bg-[#DDEDEC]'
        } ${engineState.paused ? 'opacity-80' : ''}`}
      >
        <Droplets className="w-[13px] h-[13px] sm:w-4 sm:h-4" strokeWidth={1.6} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Water controls"
          className={`absolute right-0 top-[calc(100%+8px)] w-64 border shadow-[0_14px_34px_-16px_rgba(20,52,60,0.38)] z-50 rounded-sm overflow-hidden ${panelSurface}`}
        >
          <div className="divide-y divide-[#3E7F8A]/16">
            {/* Pause motion (persisted in localStorage) */}
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={engineState.paused}
              onClick={handleTogglePause}
              className={`w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left text-xs transition-colors cursor-pointer ${rowHover} ${focusRingClass}`}
            >
              <span className="flex items-center gap-2.5">
                {engineState.paused ? (
                  <Play className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                ) : (
                  <Pause className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                )}
                <span className="font-medium">
                  {engineState.paused ? 'Resume motion' : 'Pause motion'}
                </span>
              </span>
              <span className={`text-[11px] tabular-nums ${mutedText}`}>
                {engineState.paused ? 'Paused' : 'On'}
              </span>
            </button>

            {/* Optional mobile tilt (iOS permission requested only on tap) */}
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={tiltStatus === 'active'}
              onClick={handleToggleTilt}
              className={`w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left text-xs transition-colors cursor-pointer ${rowHover} ${focusRingClass}`}
            >
              <span className="flex items-center gap-2.5">
                <Smartphone className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                <span className="font-medium">Tilt water</span>
              </span>
              <span className={`text-[11px] ${mutedText}`}>
                {tiltStatus === 'active'
                  ? 'On'
                  : tiltStatus === 'denied'
                    ? 'Blocked'
                    : tiltStatus === 'unsupported'
                      ? 'N/A'
                      : 'Off'}
              </span>
            </button>

            {/* Optional water-drop sound (OFF by default) */}
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={soundOn}
              onClick={handleToggleSound}
              className={`w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left text-xs transition-colors cursor-pointer ${rowHover} ${focusRingClass}`}
            >
              <span className="flex items-center gap-2.5">
                {soundOn ? (
                  <Volume2 className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                ) : (
                  <VolumeX className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                )}
                <span className="font-medium">Water sound</span>
              </span>
              <span className={`text-[11px] ${mutedText}`}>{soundOn ? 'On' : 'Off'}</span>
            </button>
          </div>

          {(engineState.liteMode || engineState.reducedMotion || tiltStatus === 'unsupported' || tiltStatus === 'denied') && (
            <div className={`px-3.5 py-2 border-t border-[#3E7F8A]/16 text-[11px] leading-snug ${mutedText}`}>
              {engineState.reducedMotion && <p>Reduced motion is active in your system settings.</p>}
              {!engineState.reducedMotion && engineState.liteMode && (
                <p>Lite mode is active to keep scrolling smooth on this device.</p>
              )}
              {tiltStatus === 'unsupported' && <p>Motion tilt is unavailable on this browser.</p>}
              {tiltStatus === 'denied' && <p>Motion sensor permission was declined.</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
