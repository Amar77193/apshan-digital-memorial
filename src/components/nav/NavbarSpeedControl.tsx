import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Gauge, RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_NAVBAR_SPEED,
  MAX_NAVBAR_SPEED,
  MIN_NAVBAR_SPEED,
  NAVBAR_SPEED_PRESETS,
  NAVBAR_SPEED_STEP,
  isValidNavbarSpeedInput,
} from '../../lib/navbarMarquee';
import { NavbarSettingSaveError, saveNavbarSpeed } from '../../lib/navbarSettingsService';

interface NavbarSpeedControlProps {
  savedSpeed: number;
  liveSpeed: number;
  isDarkSurface: boolean;
  motionPausedNotice: string | null;
  focusRingClass: string;
  onLiveSpeedChange: (speed: number) => void;
  onSpeedSaved: (speed: number) => void;
  onRequestAdminLogin?: () => void;
}

/**
 * Admin-only Speed button anchored cleanly below the link row on the right.
 * Opens an overlay popover without shifting page layout.
 */
export function NavbarSpeedControl({
  savedSpeed,
  liveSpeed,
  isDarkSurface,
  motionPausedNotice,
  focusRingClass,
  onLiveSpeedChange,
  onSpeedSaved,
  onRequestAdminLogin,
}: NavbarSpeedControlProps) {
  const [open, setOpen] = useState(false);
  const [draftSpeed, setDraftSpeed] = useState(savedSpeed);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [requiresLogin, setRequiresLogin] = useState(false);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const savedSpeedRef = useRef(savedSpeed);
  savedSpeedRef.current = savedSpeed;

  useEffect(() => {
    if (!open) {
      setDraftSpeed(savedSpeed);
    }
  }, [savedSpeed, open]);

  const handleCancel = useCallback(() => {
    const reverted = savedSpeedRef.current;
    setDraftSpeed(reverted);
    onLiveSpeedChange(reverted);
    setSaveSuccess(false);
    setErrorMessage('');
    setRequiresLogin(false);
    setOpen(false);
  }, [onLiveSpeedChange]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        handleCancel();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        handleCancel();
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, handleCancel]);

  const handleOpenToggle = () => {
    if (open) {
      handleCancel();
      return;
    }
    setDraftSpeed(savedSpeed);
    setSaveSuccess(false);
    setErrorMessage('');
    setRequiresLogin(false);
    setOpen(true);
  };

  const applyDraftSpeed = (next: number) => {
    if (!isValidNavbarSpeedInput(next)) return;
    setDraftSpeed(next);
    setSaveSuccess(false);
    setErrorMessage('');
    setRequiresLogin(false);
    onLiveSpeedChange(next);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setSaveSuccess(false);
    setErrorMessage('');
    setRequiresLogin(false);

    try {
      const persisted = await saveNavbarSpeed(draftSpeed);
      onSpeedSaved(persisted);
      onLiveSpeedChange(persisted);
      setSaveSuccess(true);
    } catch (err) {
      if (err instanceof NavbarSettingSaveError) {
        setErrorMessage(err.message);
        setRequiresLogin(err.requiresLogin);
      } else {
        setErrorMessage('Could not save the navbar speed. Please try again.');
        setRequiresLogin(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const triggerSurface = isDarkSurface
    ? 'border-[#C7D8E5]/30 bg-[#14343C] text-[#F2F5F8] hover:bg-[#1E4752]'
    : 'border-[#3E7F8A]/35 bg-[#F7F5EF] text-[#14343C] hover:bg-[#DDEDEC]';

  const panelSurface = isDarkSurface
    ? 'bg-[#14343C] text-[#F2F5F8] border-[#C7D8E5]/30'
    : 'bg-[#F7F5EF] text-[#14343C] border-[#3E7F8A]/28';

  const mutedText = isDarkSurface ? 'text-[#C7D8E5]' : 'text-[#2B4E56]';

  return (
    <div ref={wrapRef} className="relative flex flex-col items-end">
      <button
        type="button"
        onClick={handleOpenToggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="navbar-speed-btn"
        className={`inline-flex items-center gap-[5px] px-[9px] py-[4px] min-h-[28px] text-[11px] font-medium border rounded-sm shadow-[0_4px_12px_-6px_rgba(20,52,60,0.35)] cursor-pointer ${triggerSurface} ${focusRingClass}`}
      >
        <Gauge className="w-[12px] h-[12px] shrink-0" strokeWidth={1.75} />
        <span>Speed</span>
        <span className={`tabular-nums text-[10px] ${mutedText}`}>{liveSpeed} px/s</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Navbar link rotation speed"
          data-testid="navbar-speed-panel"
          className={`absolute right-0 top-[calc(100%+6px)] w-[min(296px,calc(100vw-24px))] border rounded-sm p-[14px] shadow-[0_18px_40px_-14px_rgba(20,52,60,0.45)] z-[60] space-y-[12px] text-left ${panelSurface}`}
        >
          <div className="flex items-center justify-between gap-[8px]">
            <div>
              <h3 className="text-[13px] font-medium leading-tight">Link Row Speed</h3>
              <p className={`text-[11px] leading-snug mt-[2px] ${mutedText}`}>
                Applies to all visitors on narrow screens.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCancel}
              aria-label="Close speed panel"
              className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-sm hover:bg-[#3E7F8A]/18 transition-colors cursor-pointer ${focusRingClass}`}
            >
              <X className="w-[15px] h-[15px]" strokeWidth={1.7} />
            </button>
          </div>

          {motionPausedNotice && (
            <div
              role="status"
              className={`px-[10px] py-[8px] rounded-sm border text-[11px] leading-snug ${
                isDarkSurface
                  ? 'border-[#E6D6A2]/35 bg-[#E6D6A2]/10 text-[#F2E9C9]'
                  : 'border-[#8A543E]/30 bg-[#F3E2CF]/65 text-[#4A2E21]'
              }`}
            >
              {motionPausedNotice}
            </div>
          )}

          {/* Presets */}
          <div className="grid grid-cols-3 gap-[6px]">
            {NAVBAR_SPEED_PRESETS.map((preset) => {
              const selected = draftSpeed === preset.value;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyDraftSpeed(preset.value)}
                  aria-pressed={selected}
                  className={`min-h-[36px] px-[8px] py-[6px] text-[12px] font-medium border rounded-sm transition-colors cursor-pointer ${focusRingClass} ${
                    selected
                      ? isDarkSurface
                        ? 'border-[#E6D6A2] bg-[#3E7F8A] text-[#F2F5F8]'
                        : 'border-[#14343C] bg-[#14343C] text-[#F7F5EF]'
                      : isDarkSurface
                        ? 'border-[#C7D8E5]/26 bg-[#C7D8E5]/8 text-[#C7D8E5] hover:bg-[#3E7F8A]/30'
                        : 'border-[#3E7F8A]/28 bg-[#FFFFFF]/70 text-[#14343C] hover:bg-[#DDEDEC]/65'
                  }`}
                >
                  {preset.label} ({preset.value})
                </button>
              );
            })}
          </div>

          {/* 0-60 slider in steps of 5 */}
          <div className="space-y-[6px]">
            <div className="flex items-center justify-between text-[12px]">
              <label htmlFor="navbar-speed-slider" className={`font-medium ${mutedText}`}>
                Rotation speed
              </label>
              <span
                data-testid="navbar-speed-value"
                className="font-medium tabular-nums"
              >
                {draftSpeed} px/s
              </span>
            </div>
            <input
              id="navbar-speed-slider"
              type="range"
              min={MIN_NAVBAR_SPEED}
              max={MAX_NAVBAR_SPEED}
              step={NAVBAR_SPEED_STEP}
              value={draftSpeed}
              onChange={(e) => applyDraftSpeed(Number(e.target.value))}
              className="w-full accent-[#3E7F8A] cursor-pointer h-[24px]"
            />
            <div className={`flex items-center justify-between text-[10px] tabular-nums ${mutedText}`}>
              <span>0 (Stopped)</span>
              <span>25</span>
              <span>60 px/s</span>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className={`px-[10px] py-[8px] rounded-sm border text-[11px] leading-snug space-y-[6px] ${
                isDarkSurface
                  ? 'border-[#E89B8B]/45 bg-[#7D2614]/35 text-[#FBE9E5]'
                  : 'border-[#B4432C]/35 bg-[#F7E8E4] text-[#7D2614]'
              }`}
            >
              <p>{errorMessage}</p>
              {requiresLogin && onRequestAdminLogin && (
                <button
                  type="button"
                  onClick={() => {
                    handleCancel();
                    onRequestAdminLogin();
                  }}
                  className="underline font-medium cursor-pointer"
                >
                  Open Administrator Sign-In
                </button>
              )}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center justify-between gap-[6px] pt-[2px]">
            <button
              type="button"
              onClick={() => applyDraftSpeed(DEFAULT_NAVBAR_SPEED)}
              disabled={saving}
              className={`inline-flex items-center gap-[4px] min-h-[36px] px-[8px] text-[11px] font-medium border rounded-sm transition-colors cursor-pointer disabled:opacity-50 ${
                isDarkSurface
                  ? 'border-[#C7D8E5]/24 text-[#C7D8E5] hover:bg-[#3E7F8A]/25'
                  : 'border-[#3E7F8A]/25 text-[#2B4E56] hover:bg-[#DDEDEC]/60'
              } ${focusRingClass}`}
            >
              <RotateCcw className="w-[12px] h-[12px]" strokeWidth={1.7} />
              <span>Reset to 25</span>
            </button>

            <div className="flex items-center gap-[6px]">
              <button
                type="button"
                onClick={handleCancel}
                className={`min-h-[36px] px-[10px] text-[12px] font-medium border rounded-sm transition-colors cursor-pointer ${
                  isDarkSurface
                    ? 'border-[#C7D8E5]/24 text-[#C7D8E5] hover:bg-[#3E7F8A]/25'
                    : 'border-[#3E7F8A]/25 text-[#2B4E56] hover:bg-[#DDEDEC]/60'
                } ${focusRingClass}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                data-testid="navbar-speed-save-btn"
                className={`inline-flex items-center gap-[4px] min-h-[36px] px-[12px] text-[12px] font-medium rounded-sm transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isDarkSurface
                    ? 'bg-[#DDEDEC] text-[#14343C] hover:bg-[#FFFFFF]'
                    : 'bg-[#14343C] text-[#F7F5EF] hover:bg-[#234C54]'
                } ${focusRingClass}`}
              >
                {saveSuccess ? (
                  <>
                    <Check className="w-[13px] h-[13px]" strokeWidth={2} />
                    <span>Saved</span>
                  </>
                ) : saving ? (
                  <span>Saving...</span>
                ) : (
                  <span>Save</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
