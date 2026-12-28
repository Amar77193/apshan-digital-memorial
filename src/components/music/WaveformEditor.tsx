import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Save, X } from 'lucide-react';
import { formatAudioTime, parseAudioTime, validateTrimRange } from '../../lib/musicSystem';

interface WaveformEditorProps {
  title: string;
  audioUrl: string;
  initialStart: number;
  initialEnd: number;
  knownDuration?: number;
  onSave: (startTime: number, endTime: number, detectedDuration: number) => void;
  onCancel: () => void;
  saving?: boolean;
}

type DragTarget = 'start' | 'end' | 'playhead' | null;

export function WaveformEditor({
  title,
  audioUrl,
  initialStart,
  initialEnd,
  knownDuration = 0,
  onSave,
  onCancel,
  saving = false,
}: WaveformEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackWrapRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<DragTarget>(null);

  const [duration, setDuration] = useState<number>(knownDuration > 0 ? knownDuration : 0);
  const [startTime, setStartTime] = useState<number>(Math.max(0, initialStart || 0));
  const [endTime, setEndTime] = useState<number>(
    initialEnd > 0 ? initialEnd : knownDuration > 0 ? knownDuration : 0,
  );
  const [startInput, setStartInput] = useState<string>(formatAudioTime(initialStart || 0));
  const [endInput, setEndInput] = useState<string>(
    formatAudioTime(initialEnd > 0 ? initialEnd : knownDuration > 0 ? knownDuration : 0),
  );
  const [playhead, setPlayhead] = useState<number>(Math.max(0, initialStart || 0));
  const [isPlaying, setIsPlaying] = useState(false);
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [loadingWave, setLoadingWave] = useState(true);
  const [waveFallbackNote, setWaveFallbackNote] = useState('');
  const [error, setError] = useState('');

  // Keep local text inputs in sync when handles are dragged
  useEffect(() => {
    setStartInput(formatAudioTime(startTime));
  }, [startTime]);

  useEffect(() => {
    setEndInput(formatAudioTime(endTime));
  }, [endTime]);

  // Decode audio to waveform peaks (with graceful CORS fallback)
  useEffect(() => {
    let cancelled = false;
    setLoadingWave(true);
    setWaveFallbackNote('');
    setPeaks(null);

    const decode = async () => {
      try {
        const res = await fetch(audioUrl);
        if (!res.ok) throw new Error('Audio fetch failed');
        const buf = await res.arrayBuffer();
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) throw new Error('Web Audio unavailable');
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(buf.slice(0));
        await ctx.close().catch(() => {});
        if (cancelled) return;

        const dur = Math.round(decoded.duration * 10) / 10;
        if (dur > 0) {
          setDuration(dur);
          setEndTime((prev) => (prev <= 0 || prev > dur ? dur : prev));
        }

        const raw = decoded.getChannelData(0);
        const buckets = 220;
        const block = Math.max(1, Math.floor(raw.length / buckets));
        const nextPeaks: number[] = [];
        let maxPeak = 0.01;
        for (let i = 0; i < buckets; i++) {
          let sum = 0;
          const offset = i * block;
          for (let j = 0; j < block && offset + j < raw.length; j++) {
            const v = Math.abs(raw[offset + j]);
            if (v > sum) sum = v;
          }
          nextPeaks.push(sum);
          if (sum > maxPeak) maxPeak = sum;
        }
        setPeaks(nextPeaks.map((p) => p / maxPeak));
      } catch {
        if (!cancelled) {
          setWaveFallbackNote(
            'Waveform preview could not be decoded in this browser (e.g., CORS restriction). You can still drag the markers on the timeline or enter exact MM:SS times.',
          );
        }
      } finally {
        if (!cancelled) setLoadingWave(false);
      }
    };

    void decode();
    return () => {
      cancelled = true;
    };
  }, [audioUrl]);

  // Draw waveform + selection + handles
  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = trackWrapRef.current;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const width = Math.max(240, Math.floor(rect.width));
    const height = 112;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Background
    ctx.fillStyle = '#EFE9DE';
    ctx.fillRect(0, 0, width, height);

    const safeDur = duration > 0 ? duration : Math.max(endTime, 1);
    const startX = Math.max(0, Math.min(width, (startTime / safeDur) * width));
    const endX = Math.max(startX, Math.min(width, (endTime / safeDur) * width));
    const playX = Math.max(0, Math.min(width, (playhead / safeDur) * width));

    // Selected region tint
    ctx.fillStyle = 'rgba(68, 86, 72, 0.16)';
    ctx.fillRect(startX, 0, Math.max(2, endX - startX), height);

    // Center rule
    ctx.strokeStyle = 'rgba(110, 91, 74, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    // Waveform bars or flat timeline fallback
    if (peaks && peaks.length > 0) {
      const step = width / peaks.length;
      const barW = Math.max(1.5, step - 1);
      for (let i = 0; i < peaks.length; i++) {
        const x = i * step;
        const barH = Math.max(4, peaks[i] * (height - 24));
        const y = (height - barH) / 2;
        const inside = x + barW >= startX && x <= endX;
        ctx.fillStyle = inside ? '#445648' : 'rgba(110, 91, 74, 0.35)';
        ctx.fillRect(x, y, barW, barH);
      }
    } else {
      ctx.fillStyle = 'rgba(68, 86, 72, 0.55)';
      ctx.fillRect(startX, height / 2 - 4, Math.max(2, endX - startX), 8);
    }

    // Dim excluded regions slightly
    ctx.fillStyle = 'rgba(24, 24, 22, 0.08)';
    if (startX > 0) ctx.fillRect(0, 0, startX, height);
    if (endX < width) ctx.fillRect(endX, 0, width - endX, height);

    // Start & end rails
    ctx.fillStyle = '#2F4533';
    ctx.fillRect(startX - 1.5, 0, 3, height);
    ctx.fillRect(endX - 1.5, 0, 3, height);

    // Top handle tabs
    ctx.fillRect(Math.max(0, startX - 6), 0, 12, 16);
    ctx.fillRect(Math.min(width - 12, endX - 6), 0, 12, 16);

    // Playhead needle
    ctx.fillStyle = '#8F3E2E';
    ctx.fillRect(playX - 1, 0, 2, height);
  }, [duration, startTime, endTime, playhead, peaks]);

  useEffect(() => {
    drawCanvas();
    const wrap = trackWrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    let resizeRafId: number | null = null;
    const ro = new ResizeObserver(() => {
      if (resizeRafId !== null) return;
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = null;
        drawCanvas();
      });
    });
    ro.observe(wrap);
    return () => {
      if (resizeRafId !== null) window.cancelAnimationFrame(resizeRafId);
      ro.disconnect();
    };
  }, [drawCanvas]);

  // Stop playback RAF on unmount
  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopRaf();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, [stopRaf]);

  const startMonitor = useCallback(() => {
    stopRaf();
    const tick = () => {
      const el = audioRef.current;
      if (!el || el.paused) {
        rafRef.current = null;
        return;
      }
      setPlayhead(el.currentTime);
      if (endTime > startTime && el.currentTime >= endTime - 0.04) {
        el.pause();
        el.currentTime = startTime;
        setPlayhead(startTime);
        setIsPlaying(false);
        rafRef.current = null;
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, [endTime, startTime, stopRaf]);

  const handleTogglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      stopRaf();
      setIsPlaying(false);
      return;
    }
    setError('');
    if (el.currentTime < startTime || (endTime > startTime && el.currentTime >= endTime - 0.05)) {
      el.currentTime = startTime;
      setPlayhead(startTime);
    }
    try {
      await el.play();
      setIsPlaying(true);
      startMonitor();
    } catch {
      setError('Unable to play audio preview in this browser.');
    }
  };

  const handleReplaySegment = async () => {
    const el = audioRef.current;
    if (!el) return;
    setError('');
    el.currentTime = startTime;
    setPlayhead(startTime);
    try {
      await el.play();
      setIsPlaying(true);
      startMonitor();
    } catch {
      setError('Unable to play audio preview in this browser.');
    }
  };

  const timeFromClientX = (clientX: number): number => {
    const wrap = trackWrapRef.current;
    if (!wrap || duration <= 0) return 0;
    const rect = wrap.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round(ratio * duration * 10) / 10;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    const wrap = trackWrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const startX = (startTime / duration) * rect.width;
    const endX = (endTime / duration) * rect.width;
    const threshold = 18;

    if (Math.abs(clickX - startX) <= threshold && Math.abs(clickX - startX) <= Math.abs(clickX - endX)) {
      dragRef.current = 'start';
    } else if (Math.abs(clickX - endX) <= threshold) {
      dragRef.current = 'end';
    } else {
      dragRef.current = 'playhead';
      const t = timeFromClientX(e.clientX);
      setPlayhead(t);
      if (audioRef.current) audioRef.current.currentTime = t;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || duration <= 0) return;
    const t = timeFromClientX(e.clientX);
    if (dragRef.current === 'start') {
      const clamped = Math.max(0, Math.min(t, Math.max(0, endTime - 0.5)));
      setStartTime(clamped);
      if (playhead < clamped) {
        setPlayhead(clamped);
        if (audioRef.current) audioRef.current.currentTime = clamped;
      }
    } else if (dragRef.current === 'end') {
      const clamped = Math.min(duration, Math.max(t, startTime + 0.5));
      setEndTime(clamped);
      if (playhead > clamped) {
        setPlayhead(clamped);
        if (audioRef.current) audioRef.current.currentTime = startTime;
      }
    } else if (dragRef.current === 'playhead') {
      setPlayhead(t);
      if (audioRef.current) audioRef.current.currentTime = t;
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const applyManualStart = () => {
    const parsed = parseAudioTime(startInput);
    if (parsed === null) {
      setError('Start time must be formatted as MM:SS or seconds.');
      setStartInput(formatAudioTime(startTime));
      return;
    }
    setError('');
    const maxStart = endTime > 0 ? Math.max(0, endTime - 0.5) : duration;
    const safe = duration > 0 ? Math.min(parsed, maxStart) : parsed;
    setStartTime(safe);
    setPlayhead(safe);
    if (audioRef.current) audioRef.current.currentTime = safe;
  };

  const applyManualEnd = () => {
    const parsed = parseAudioTime(endInput);
    if (parsed === null) {
      setError('End time must be formatted as MM:SS or seconds.');
      setEndInput(formatAudioTime(endTime));
      return;
    }
    setError('');
    const safe = duration > 0 ? Math.min(duration, Math.max(startTime + 0.5, parsed)) : Math.max(startTime + 0.5, parsed);
    setEndTime(safe);
  };

  const handleReset = () => {
    setError('');
    setStartTime(0);
    setEndTime(duration > 0 ? duration : 0);
    setPlayhead(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    stopRaf();
  };

  const handleSave = () => {
    const finalEnd = endTime > 0 ? endTime : duration;
    const check = validateTrimRange(startTime, finalEnd, duration);
    if (!check.valid) {
      setError(check.error || 'Please select a valid segment.');
      return;
    }
    setError('');
    onSave(
      Math.round(startTime * 10) / 10,
      Math.round(finalEnd * 10) / 10,
      Math.round(duration * 10) / 10,
    );
  };

  const selectedLen = Math.max(0, (endTime > 0 ? endTime : duration) - startTime);

  return (
    <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 sm:p-6 space-y-4">
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const dur = Math.round(e.currentTarget.duration * 10) / 10;
          if (Number.isFinite(dur) && dur > 0) {
            setDuration((prev) => (prev > 0 ? prev : dur));
            setEndTime((prev) => (prev <= 0 || prev > dur ? dur : prev));
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          stopRaf();
          setPlayhead(startTime);
        }}
      />

      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4DDD1] pb-3">
        <div>
          <h3 className="font-serif text-xl sm:text-2xl text-[#232323]">Trim &amp; Preview Audio</h3>
          <p className="text-xs text-[#5E584F] mt-0.5">
            {title} · Original uploaded file stays untouched.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close waveform editor"
          className="p-2 border border-[#D8D1C6] text-[#5E584F] hover:text-[#232323] hover:bg-[#EFE9DE] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Waveform surface */}
      <div className="space-y-1.5">
        <div
          ref={trackWrapRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative w-full h-[112px] border border-[#D8D1C6] bg-[#EFE9DE] select-none touch-none cursor-ew-resize overflow-hidden"
          role="application"
          aria-label="Audio waveform segment selector"
        >
          <canvas ref={canvasRef} className="block w-full h-full" />
          {loadingWave && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#EFE9DE]/80 text-xs text-[#5E584F]">
              Reading waveform...
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5E584F] tabular-nums">
          <span>Drag the dark green start and end markers, or click anywhere to scrub.</span>
          <span>
            Selected: <strong className="text-[#232323]">{formatAudioTime(selectedLen)}</strong> · Total:{' '}
            <strong className="text-[#232323]">{duration > 0 ? formatAudioTime(duration) : '--:--'}</strong>
          </span>
        </div>
        {waveFallbackNote && (
          <p className="text-[11px] text-[#6E5B4A] bg-[#F5F1E9] border border-[#E4DDD1] px-3 py-2">
            {waveFallbackNote}
          </p>
        )}
      </div>

      {/* Controls & exact MM:SS inputs */}
      <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-4 items-end">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleTogglePlay()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#445648] text-[#FAF7F2] text-xs font-medium hover:bg-[#354639] cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Preview Segment'}
          </button>
          <button
            type="button"
            onClick={() => void handleReplaySegment()}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D8D1C6] bg-[#F5F1E9] text-xs text-[#232323] hover:bg-[#E9E1D5] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Replay
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="px-3 py-2 border border-[#D8D1C6] text-xs text-[#5E584F] hover:text-[#232323] hover:bg-[#EFE9DE] cursor-pointer"
          >
            Reset Full
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label className="block space-y-1 text-[11px] text-[#5E584F]">
            <span>Start (MM:SS)</span>
            <input
              type="text"
              value={startInput}
              onChange={(e) => setStartInput(e.target.value)}
              onBlur={applyManualStart}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyManualStart();
                }
              }}
              placeholder="00:00"
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-2.5 py-1.5 text-xs tabular-nums text-[#232323]"
            />
          </label>
          <label className="block space-y-1 text-[11px] text-[#5E584F]">
            <span>End (MM:SS)</span>
            <input
              type="text"
              value={endInput}
              onChange={(e) => setEndInput(e.target.value)}
              onBlur={applyManualEnd}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyManualEnd();
                }
              }}
              placeholder="00:30"
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-2.5 py-1.5 text-xs tabular-nums text-[#232323]"
            />
          </label>
          <div className="col-span-2 sm:col-span-1 flex flex-col justify-end text-[11px] text-[#5E584F] tabular-nums pb-1.5">
            <span>Playhead: {formatAudioTime(playhead)}</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="border border-[#A44835] bg-[#F7E8E4] px-3 py-2 text-xs text-[#7D2614]">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E4DDD1]">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 border border-[#D8D1C6] text-xs text-[#232323] hover:bg-[#EFE9DE] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#232323] text-[#F5F1E9] text-xs font-medium hover:bg-[#445648] disabled:opacity-50 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save Selected Segment'}
        </button>
      </div>
    </div>
  );
}
