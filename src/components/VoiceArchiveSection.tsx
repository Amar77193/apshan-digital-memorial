import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Download,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { ItemAccessGateShell } from './access/CloseFriendsGateView';
import { MediaInput } from './MediaInput';
import { ARCHIVE_IMAGES } from '../lib/assets';
import { AUDIO_CATEGORY_LABELS } from '../lib/defaults';
import { formatContributor, submitAudioRecording, uploadMediaFile } from '../lib/memorialService';
import type { AudioCategory, AudioRecording } from '../types/memorial';

interface VoiceArchiveSectionProps {
  recordings: AudioRecording[];
  autoOpenRecorder?: boolean;
  onConsumeAutoOpen?: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function VoiceArchiveSection({
  recordings,
  autoOpenRecorder = false,
  onConsumeAutoOpen,
}: VoiceArchiveSectionProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | AudioCategory>('all');
  const [selected, setSelected] = useState<AudioRecording | null>(recordings[0] || null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [showRecorder, setShowRecorder] = useState(autoOpenRecorder);

  // Recorder workflow state (never records automatically)
  const [recordState, setRecordState] = useState<'idle' | 'recording' | 'paused' | 'stopped'>('idle');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string>('');
  const [micError, setMicError] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [category, setCategory] = useState<AudioCategory>('friends');
  const [description, setDescription] = useState('');
  const [transcript, setTranscript] = useState('');
  const [audioUrlInput, setAudioUrlInput] = useState('');
  const [relatedPhotoUrl, setRelatedPhotoUrl] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState('');
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (autoOpenRecorder) {
      setShowRecorder(true);
      onConsumeAutoOpen?.();
    }
  }, [autoOpenRecorder, onConsumeAutoOpen]);

  useEffect(() => {
    if (!selected && recordings.length > 0) setSelected(recordings[0]);
  }, [recordings, selected]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
    };
  }, [recordedPreviewUrl]);

  const filtered = useMemo(() => {
    if (categoryFilter === 'all') return recordings;
    return recordings.filter((r) => r.category === categoryFilter);
  }, [recordings, categoryFilter]);

  const relatedMemories = useMemo(() => {
    if (!selected) return [];
    return recordings.filter((r) => r.id !== selected.id && r.category === selected.category).slice(0, 3);
  }, [recordings, selected]);

  const handleTogglePlay = async () => {
    const el = audioRef.current;
    if (!el || !selected?.audioUrl) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const drawWaveform = () => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const render = () => {
      rafRef.current = requestAnimationFrame(render);
      analyser.getByteFrequencyData(dataArray);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const bars = 40;
      const barWidth = canvas.width / bars - 2;
      for (let i = 0; i < bars; i++) {
        const val = dataArray[Math.floor((i / bars) * bufferLength)] || 0;
        const h = Math.max(4, (val / 255) * (canvas.height - 6));
        ctx.fillStyle = '#C9BEA9';
        ctx.fillRect(i * (barWidth + 2), (canvas.height - h) / 2, barWidth, h);
      }
    };
    render();
  };

  const startRecording = async () => {
    setMicError('');
    setSubmitMessage('');
    setSubmitError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      analyserRef.current = analyser;

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
        setRecordedBlob(blob);
        setRecordedPreviewUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
      };
      recorder.start();
      setRecordSeconds(0);
      setRecordState('recording');
      drawWaveform();
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setMicError(
        'Microphone permission was declined or unavailable. You can still link an existing https:// audio recording below.',
      );
    }
  };

  const pauseOrResumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (recordState === 'recording') {
      rec.pause();
      if (timerRef.current) window.clearInterval(timerRef.current);
      setRecordState('paused');
    } else if (recordState === 'paused') {
      rec.resume();
      timerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
      setRecordState('recording');
    }
  };

  const stopRecording = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    mediaRecorderRef.current?.stop();
    setRecordState('stopped');
  };

  const resetRecording = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
    setRecordedBlob(null);
    setRecordedPreviewUrl('');
    setRecordSeconds(0);
    setRecordState('idle');
  };

  const handleUploadRecordedBlob = async () => {
    if (!recordedBlob) return;
    setSubmitError('');
    setSubmitMessage('');
    setSubmitting(true);
    try {
      const url = await uploadMediaFile(recordedBlob, 'voices', `voice_${Date.now()}.webm`, 'audio');
      setAudioUrlInput(url);
      setSubmitMessage('Audio uploaded securely. Complete the details below and submit for review.');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitMessage('');
    if (!title.trim()) {
      setSubmitError('Please enter a title for this voice memory.');
      return;
    }
    if (!consentGiven) {
      setSubmitError('Please confirm consent before submitting your recording.');
      return;
    }
    if (recordedBlob && !audioUrlInput.trim()) {
      setSubmitError(
        'Your recorded preview has not been uploaded to storage yet. Upload it to Firebase Storage first, download a local copy, or paste a hosted https:// audio link.',
      );
      return;
    }
    setSubmitting(true);
    try {
      await submitAudioRecording({
        title,
        contributorName,
        isAnonymous,
        category,
        description,
        durationSeconds: recordSeconds || 0,
        audioUrl: audioUrlInput,
        relatedPhotoUrl,
        transcript,
        isPrivate,
        consentGiven,
      });
      setSubmitMessage(
        isPrivate
          ? 'Saved privately to the archive for administrator review. It will not appear publicly.'
          : 'Submitted for moderation. Once approved by the curator, it will join The Voice Archive.',
      );
      setTitle('');
      setDescription('');
      setTranscript('');
      setAudioUrlInput('');
      setRelatedPhotoUrl('');
      setConsentGiven(false);
      resetRecording();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not save voice memory.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#181816] text-[#F5F1E9] min-h-screen">
      {/* Cinematic Listening Room Banner */}
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-12 border-b border-[#2D2C28]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-10 items-center">
          <div className="lg:col-span-6 space-y-3 sm:space-y-5 text-center lg:text-left">
            <p className="text-[11px] sm:text-xs text-[#C9BEA9] tracking-[0.14em] uppercase">
              Listening Room · Oral Histories
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              The Voice Archive
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#D6CBB8]">
              Tone, laughter, and pauses hold details that text leaves behind.
            </p>
            <p className="text-[9.5px] sm:text-sm text-[#C4BDB0] editorial-prose mx-auto lg:mx-0">
              A quiet listening room for saved voice notes and spoken memories from friends and family. Nothing plays until you press play, and nothing records until you start.
            </p>
            <div className="pt-1 sm:pt-2 flex justify-center lg:justify-start">
              <button
                type="button"
                onClick={() => setShowRecorder((v) => !v)}
                className="inline-flex items-center justify-center gap-2 px-5 min-h-[26px] sm:min-h-[44px] py-2.5 sm:py-3 bg-[#F5F1E9] text-[#181816] text-sm font-medium hover:bg-[#E9E1D5] transition-colors cursor-pointer"
              >
                <Mic className="w-4 h-4" strokeWidth={1.6} />
                <span>{showRecorder ? 'Hide recording studio' : 'Record a voice memory'}</span>
              </button>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="aspect-[16/9] border border-[#2F2E29] overflow-hidden bg-[#22211E]">
              <ArchiveImage
                src={ARCHIVE_IMAGES.voiceRoom}
                alt="Intimate analog listening archive room"
                dark
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Recording Studio Panel */}
      {showRecorder && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="border-b border-[#2D2C28] bg-[#201F1C]"
        >
          <div className="max-w-4xl mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12 space-y-5 sm:space-y-8">
            <div className="space-y-1.5 sm:space-y-2 text-center sm:text-left">
              <h2 className="font-serif text-[12px] sm:text-3xl">Share a recorded story</h2>
              <p className="text-[9.5px] sm:text-sm text-[#C4BDB0]">
                Preview your recording, download a backup, or provide a hosted audio link. Recording begins only when you press Start.
              </p>
            </div>

            <div className="border border-[#383630] bg-[#181816] p-4 sm:p-6 space-y-4 sm:space-y-5">
              <div className="flex flex-wrap items-center justify-center sm:justify-between gap-4">
                <div className="flex items-center gap-3 text-sm">
                  {recordState === 'recording' ? (
                    <span className="text-[#E09B8A] font-medium">Recording in progress</span>
                  ) : recordState === 'paused' ? (
                    <span className="text-[#D9C7A3]">Recording paused</span>
                  ) : recordState === 'stopped' ? (
                    <span className="text-[#9AB59E]">Preview ready</span>
                  ) : (
                    <span className="text-[#B8B3AA]">Microphone idle</span>
                  )}
                  <span className="text-xs text-[#C9BEA9] tabular-nums">
                    {formatDuration(recordSeconds)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                  {recordState === 'idle' && (
                    <button
                      type="button"
                      onClick={startRecording}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-[#617565] text-[#F5F1E9] text-xs font-medium hover:bg-[#4E5F52] cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5" /> Start recording
                    </button>
                  )}
                  {(recordState === 'recording' || recordState === 'paused') && (
                    <>
                      <button
                        type="button"
                        onClick={pauseOrResumeRecording}
                        className="inline-flex items-center gap-2 px-4 py-2 border border-[#4A4841] text-[#F5F1E9] text-xs hover:bg-[#2A2925] cursor-pointer"
                      >
                        {recordState === 'recording' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {recordState === 'recording' ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-[#8B7460] text-[#F5F1E9] text-xs hover:bg-[#75614F] cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5" /> Stop
                      </button>
                    </>
                  )}
                  {recordState === 'stopped' && (
                    <>
                      <button
                        type="button"
                        onClick={handleUploadRecordedBlob}
                        disabled={submitting}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-[#617565] text-[#F5F1E9] text-xs hover:bg-[#4E5F52] disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" /> Upload to archive storage
                      </button>
                      {recordedPreviewUrl && (
                        <a
                          href={recordedPreviewUrl}
                          download={`voice-memory-${Date.now()}.webm`}
                          className="inline-flex items-center gap-2 px-4 py-2 border border-[#4A4841] text-[#F5F1E9] text-xs hover:bg-[#2A2925]"
                        >
                          <Download className="w-3.5 h-3.5" /> Download copy
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={resetRecording}
                        className="inline-flex items-center gap-2 px-4 py-2 border border-[#4A4841] text-[#C4BDB0] text-xs hover:text-[#F5F1E9] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Re-record
                      </button>
                    </>
                  )}
                </div>
              </div>

              {recordState === 'recording' && (
                <canvas ref={canvasRef} width={600} height={64} className="w-full h-14 bg-[#201F1C]" />
              )}

              {recordedPreviewUrl && (
                <audio controls src={recordedPreviewUrl} className="w-full" />
              )}

              {micError && <p className="text-xs text-[#E5B3A6]">{micError}</p>}
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <label className="block space-y-1.5 text-xs text-[#C9BEA9]">
                  <span>Recording title *</span>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    maxLength={160}
                    placeholder="e.g., A morning story from school"
                    className="w-full bg-[#181816] border border-[#3E3C35] px-3.5 py-2.5 text-sm text-[#F5F1E9] focus:border-[#C9BEA9] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-[#C9BEA9]">
                  <span>Collection category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AudioCategory)}
                    className="w-full bg-[#181816] border border-[#3E3C35] px-3.5 py-2.5 text-sm text-[#F5F1E9] focus:border-[#C9BEA9] focus:outline-none"
                  >
                    {Object.entries(AUDIO_CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-end">
                <label className="block space-y-1.5 text-xs text-[#C9BEA9]">
                  <span>Your name (optional)</span>
                  <input
                    value={contributorName}
                    onChange={(e) => setContributorName(e.target.value)}
                    disabled={isAnonymous}
                    maxLength={100}
                    className="w-full bg-[#181816] border border-[#3E3C35] px-3.5 py-2.5 text-sm text-[#F5F1E9] disabled:opacity-40 focus:border-[#C9BEA9] focus:outline-none"
                  />
                </label>
                <label className="flex items-center gap-2.5 text-xs text-[#D6CBB8] pb-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAnonymous}
                    onChange={(e) => setIsAnonymous(e.target.checked)}
                    className="accent-[#617565]"
                  />
                  <span>Submit anonymously</span>
                </label>
              </div>

              <MediaInput
                label="Audio file (upload from device, record above, or paste link)"
                value={audioUrlInput}
                onChange={setAudioUrlInput}
                kind="audio"
                folder="voices"
                dark
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <label className="block space-y-1.5 text-xs text-[#C9BEA9]">
                  <span>Short description</span>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    maxLength={1200}
                    className="w-full bg-[#181816] border border-[#3E3C35] px-3.5 py-2.5 text-sm text-[#F5F1E9] focus:border-[#C9BEA9] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-[#C9BEA9]">
                  <span>Transcript or accessibility notes (optional)</span>
                  <textarea
                    value={transcript}
                    onChange={(e) => setTranscript(e.target.value)}
                    rows={3}
                    maxLength={4000}
                    className="w-full bg-[#181816] border border-[#3E3C35] px-3.5 py-2.5 text-sm text-[#F5F1E9] focus:border-[#C9BEA9] focus:outline-none"
                  />
                </label>
              </div>

              <MediaInput
                label="Related photograph (optional)"
                value={relatedPhotoUrl}
                onChange={setRelatedPhotoUrl}
                kind="image"
                folder="voice-photos"
                dark
              />

              <div className="space-y-2.5 pt-2 border-t border-[#32302B]">
                <label className="flex items-start gap-2.5 text-xs text-[#D6CBB8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                    className="mt-0.5 accent-[#617565]"
                  />
                  <span>Keep private (visible only to memorial administrators, not published publicly)</span>
                </label>
                <label className="flex items-start gap-2.5 text-xs text-[#D6CBB8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    onChange={(e) => setConsentGiven(e.target.checked)}
                    className="mt-0.5 accent-[#617565]"
                  />
                  <span>
                    I consent to preserving this recording in the memorial archive and understand it will be reviewed before any public display. I have permission to share any voices or music included.
                  </span>
                </label>
              </div>

              {submitError && <p className="text-xs text-[#E8B1A3]">{submitError}</p>}
              {submitMessage && <p className="text-xs text-[#A8C4AD]">{submitMessage}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 bg-[#F5F1E9] text-[#181816] text-sm font-medium hover:bg-[#E9E1D5] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Submit for review'}
              </button>
            </form>
          </div>
        </motion.section>
      )}

      {/* Listening Archive Body */}
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-8 sm:py-14 md:py-20">
        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pb-6 sm:pb-10 border-b border-[#2D2C28]">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3.5 py-1.5 text-xs whitespace-nowrap cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-[#F5F1E9] text-[#181816]'
                : 'border border-[#3A3832] text-[#C4BDB0] hover:text-[#F5F1E9]'
            }`}
          >
            All collections
          </button>
          {Object.entries(AUDIO_CATEGORY_LABELS).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setCategoryFilter(k as AudioCategory)}
              className={`px-3.5 py-1.5 text-xs whitespace-nowrap cursor-pointer ${
                categoryFilter === k
                  ? 'bg-[#F5F1E9] text-[#181816]'
                  : 'border border-[#3A3832] text-[#C4BDB0] hover:text-[#F5F1E9]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 sm:py-16 text-center space-y-3 sm:space-y-4">
            <Volume2 className="w-6 h-6 sm:w-7 sm:h-7 mx-auto text-[#8B7460]" strokeWidth={1.3} />
            <h2 className="font-serif text-[12px] sm:text-3xl text-[#F5F1E9]">No voice recordings added yet</h2>
            <p className="text-[9.5px] sm:text-sm text-[#B8B3AA] max-w-lg mx-auto leading-relaxed">
              Spoken memories and voice notes recorded by friends and family appear here once reviewed by the curator.
            </p>
            <button
              type="button"
              onClick={() => setShowRecorder(true)}
              className="px-5 min-h-[26px] sm:min-h-[44px] py-2.5 border border-[#C9BEA9] text-[#F5F1E9] text-sm hover:bg-[#2A2925] transition-colors cursor-pointer"
            >
              Be the first to contribute a voice
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10 pt-6 sm:pt-10">
            {/* Active Central Listening Console */}
            <div className="lg:col-span-7 space-y-4 sm:space-y-6">
              {selected && (
                <div className="border border-[#33322C] bg-[#1F1E1B] p-4 sm:p-6 md:p-9 space-y-4 sm:space-y-6">
                  <div className="flex flex-col sm:flex-row items-center sm:items-start justify-center sm:justify-between gap-1.5 sm:gap-4 text-center sm:text-left">
                    <div className="min-w-0">
                      <p className="text-[11px] sm:text-xs text-[#C9BEA9]">
                        {AUDIO_CATEGORY_LABELS[selected.category]} · {formatContributor(selected.contributorName, selected.isAnonymous)}
                      </p>
                      <h2 className="font-serif text-[12px] sm:text-3xl md:text-4xl mt-1 leading-tight">{selected.title}</h2>
                    </div>
                    <span className="text-xs text-[#B8B3AA] tabular-nums">
                      {formatDuration(duration || selected.durationSeconds)}
                    </span>
                  </div>

                  <ItemAccessGateShell collection="audioRecordings" recordId={selected.id}>
                    {selected.relatedPhotoUrl && (
                      <div className="aspect-[16/9] overflow-hidden border border-[#33322C]">
                        <ArchiveImage
                          src={selected.relatedPhotoUrl}
                          alt={selected.title}
                          dark
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    {selected.description && (
                      <p className="text-sm text-[#D6CBB8] leading-relaxed text-center sm:text-left mt-3">{selected.description}</p>
                    )}

                    {/* Accessible audio controls & visual waveform bars */}
                    <div className="space-y-4 pt-4 mt-4 border-t border-[#2F2E29]">
                      {selected.audioUrl ? (
                        <>
                          <audio
                            ref={audioRef}
                            src={selected.audioUrl}
                            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                            onEnded={() => setIsPlaying(false)}
                          />
                          <div className="flex items-center gap-4">
                            <button
                              type="button"
                              onClick={handleTogglePlay}
                              aria-label={isPlaying ? 'Pause recording' : 'Play recording'}
                              className="w-12 h-12 shrink-0 rounded-full bg-[#F5F1E9] text-[#181816] flex items-center justify-center hover:bg-[#E9E1D5] cursor-pointer"
                            >
                              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                            </button>
                            <div className="flex-1 space-y-2">
                              <input
                                type="range"
                                min={0}
                                max={duration || selected.durationSeconds || 1}
                                step={0.1}
                                value={currentTime}
                                onChange={(e) => {
                                  const t = Number(e.target.value);
                                  setCurrentTime(t);
                                  if (audioRef.current) audioRef.current.currentTime = t;
                                }}
                                aria-label="Seek audio position"
                                className="w-full accent-[#C9BEA9]"
                              />
                              <div className="flex justify-between text-[11px] text-[#B8B3AA] tabular-nums">
                                <span>{formatDuration(currentTime)}</span>
                                <span>{formatDuration(duration || selected.durationSeconds)}</span>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <p className="text-xs italic text-[#B8B3AA]">
                          No audio stream link is attached to this entry yet. Read the transcript below or attach an audio file in the administrator dashboard.
                        </p>
                      )}

                      {/* Subtle waveform representation */}
                      <div className="flex items-end gap-[3px] h-10 pt-1" aria-hidden="true">
                        {Array.from({ length: 48 }).map((_, i) => {
                          const progress = duration > 0 ? currentTime / duration : 0;
                          const active = i / 48 <= progress;
                          const h = 18 + Math.abs(Math.sin(i * 0.63 + selected.title.length)) * 78;
                          return (
                            <span
                              key={i}
                              style={{ height: `${h}%` }}
                              className={`flex-1 transition-colors ${
                                active ? 'bg-[#C9BEA9]' : 'bg-[#36342E]'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>

                    {selected.transcript && (
                      <div className="pt-5 mt-4 border-t border-[#2F2E29] space-y-2 text-center sm:text-left">
                        <h3 className="text-xs uppercase tracking-[0.12em] text-[#B8B3AA]">Transcript</h3>
                        <p className="text-sm text-[#DCD4C6] leading-relaxed whitespace-pre-line">
                          {selected.transcript}
                        </p>
                      </div>
                    )}
                  </ItemAccessGateShell>

                  {relatedMemories.length > 0 && (
                    <div className="pt-5 border-t border-[#2F2E29] space-y-3">
                      <h3 className="text-xs uppercase tracking-[0.12em] text-[#B8B3AA] text-center sm:text-left">Related recordings</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {relatedMemories.map((rel) => (
                          <button
                            key={rel.id}
                            type="button"
                            onClick={() => {
                              setSelected(rel);
                              setIsPlaying(false);
                              setCurrentTime(0);
                            }}
                            className="p-3 border border-[#34332E] text-center sm:text-left hover:border-[#C9BEA9] transition-colors cursor-pointer"
                          >
                            <div className="font-serif text-lg">{rel.title}</div>
                            <div className="text-xs text-[#B8B3AA]">
                              {formatContributor(rel.contributorName, rel.isAnonymous)}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Archive Tracklist */}
            <div className="lg:col-span-5 divide-y divide-[#2D2C28] border-t border-b border-[#2D2C28] self-start">
              {filtered.map((item) => {
                const active = selected?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelected(item);
                      setIsPlaying(false);
                      setCurrentTime(0);
                    }}
                    className={`w-full py-4 px-3 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                      active ? 'bg-[#262521]' : 'hover:bg-[#1E1D1A]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-serif text-xl truncate">{item.title}</div>
                      <div className="text-xs text-[#B8B3AA] mt-0.5 truncate">
                        {formatContributor(item.contributorName, item.isAnonymous)} · {AUDIO_CATEGORY_LABELS[item.category]}
                      </div>
                    </div>
                    <span className="text-xs text-[#C9BEA9] tabular-nums shrink-0">
                      {formatDuration(item.durationSeconds)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
