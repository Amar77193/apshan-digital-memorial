import { useRef, useState, type ClipboardEvent as ReactClipboardEvent, type DragEvent as ReactDragEvent } from 'react';
import { Check, ClipboardPaste, Copy, Link as LinkIcon, Loader2, SlidersHorizontal, Upload, X } from 'lucide-react';
import { uploadMediaFile, validateMediaFile } from '../lib/memorialService';
import { sanitizeUrl } from '../lib/firebase';
import { isFirestoreMediaUrl, useResolvedMediaUrl } from '../lib/freeMediaStore';
import { PhotoEditorModal } from './PhotoEditorModal';
import { isEmbedVideoUrl, VideoPlayer } from './VideoEmbed';
import firebaseConfig from '../../firebase-applet-config.json';

const RECOMMENDED_STORAGE_RULES = `rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /memorial/{folder}/{fileName} {
      allow read: if true;
      allow write: if request.auth != null
        && request.auth.token.email_verified == true
        && request.resource.size < 40 * 1024 * 1024
        && (
          request.resource.contentType.matches('image/.*')
          || request.resource.contentType.matches('audio/.*')
          || request.resource.contentType.matches('video/.*')
        );
    }
  }
}`;

export type MediaInputKind = 'image' | 'audio' | 'video' | 'any';

interface MediaInputProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  kind?: MediaInputKind;
  folder: string;
  placeholder?: string;
  dark?: boolean;
  helperText?: string;
  onFileSelected?: (file: File) => void;
}

const ACCEPT_MAP: Record<MediaInputKind, string> = {
  image: 'image/jpeg,image/png,image/webp,image/gif',
  audio: 'audio/*',
  video: 'video/mp4,video/webm,video/quicktime',
  any: 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/*',
};

const MAX_HINT_MAP: Record<MediaInputKind, string> = {
  image: 'Upload, paste screenshot, drop, or link (up to 8 MB)',
  audio: 'Audio file (Blaze) or direct https:// link',
  video: 'Paste YouTube, Vimeo, Drive link — or upload (Blaze)',
  any: 'Photo / screenshot (free), or link for audio/video',
};

const SUPPORTED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function makeScreenshotFileName(mimeType: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const ext = MIME_EXT_MAP[mimeType] || 'png';
  return `screenshot_${stamp}.${ext}`;
}

async function normalizeImageBlobToFile(blob: Blob, preferredName?: string): Promise<File> {
  const mime = (blob.type || 'image/png').toLowerCase();
  if (SUPPORTED_IMAGE_MIMES.has(mime)) {
    const fileName = preferredName && preferredName.trim() ? preferredName : makeScreenshotFileName(mime);
    return new File([blob], fileName, { type: mime });
  }

  // Convert uncommon screenshot formats (e.g. image/bmp, image/tiff) to PNG via canvas
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the pasted image.'));
      el.src = objectUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, img.naturalWidth);
    canvas.height = Math.max(1, img.naturalHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image conversion is unavailable in this browser.');
    ctx.drawImage(img, 0, 0);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((out) => {
        if (out) resolve(out);
        else reject(new Error('Could not convert the pasted screenshot to PNG.'));
      }, 'image/png');
    });
    const fileName = preferredName && preferredName.trim()
      ? preferredName.replace(/\.[^.]+$/, '') + '.png'
      : makeScreenshotFileName('image/png');
    return new File([pngBlob], fileName, { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function extractImageFromDataTransfer(data: DataTransfer | null): File | null {
  if (!data) return null;
  if (data.items) {
    for (let i = 0; i < data.items.length; i += 1) {
      const item = data.items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) return file;
      }
    }
  }
  if (data.files) {
    for (let i = 0; i < data.files.length; i += 1) {
      const file = data.files[i];
      if (file.type.startsWith('image/')) {
        return file;
      }
    }
  }
  return null;
}

function detectKind(file: File, fallback: MediaInputKind): 'image' | 'audio' | 'video' {
  if (fallback !== 'any') return fallback;
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  return 'image';
}

export function MediaInput({
  label,
  value,
  onChange,
  kind = 'image',
  folder,
  placeholder = 'https://...',
  dark = false,
  helperText,
  onFileSelected,
}: MediaInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadedName, setUploadedName] = useState('');
  const [pasteHint, setPasteHint] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [copiedRules, setCopiedRules] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  const allowsScreenshot = kind === 'image' || kind === 'any';

  const handleFileChange = async (file: File | null, customLabel?: string) => {
    setUploadError('');
    setPasteHint('');
    if (!file) return;
    onFileSelected?.(file);

    const detectedKind = detectKind(file, kind);
    const check = validateMediaFile(file, detectedKind);
    if (!check.valid) {
      setUploadError(check.error || 'Unsupported file.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setUploading(true);
    try {
      const downloadUrl = await uploadMediaFile(file, folder, file.name, detectedKind);
      onChange(downloadUrl);
      setUploadedName(customLabel || file.name);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Upload failed. Verify Firebase Storage rules or paste an https:// link instead.',
      );
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleImageBlob = async (blob: Blob, preferredName?: string, sourceLabel?: string) => {
    setUploadError('');
    setPasteHint('');
    try {
      const file = await normalizeImageBlobToFile(blob, preferredName);
      await handleFileChange(file, sourceLabel || file.name);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not read screenshot image. Please try again.',
      );
    }
  };

  const handlePasteEvent = (e: ReactClipboardEvent<HTMLElement>) => {
    if (!allowsScreenshot || uploading) return;
    const imageFile = extractImageFromDataTransfer(e.clipboardData);
    if (!imageFile) return;
    e.preventDefault();
    const isGenericName = !imageFile.name || /^image\.(png|jpe?g|webp|gif)$/i.test(imageFile.name);
    void handleImageBlob(
      imageFile,
      isGenericName ? undefined : imageFile.name,
      isGenericName ? 'screenshot' : imageFile.name,
    );
  };

  const handlePasteButtonClick = async () => {
    if (!allowsScreenshot || uploading) return;
    setUploadError('');
    setPasteHint('');

    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.read === 'function') {
      try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imageType = item.types.find((t) => t.startsWith('image/'));
          if (imageType) {
            const blob = await item.getType(imageType);
            await handleImageBlob(blob, undefined, 'screenshot');
            return;
          }
        }
        setPasteHint('No screenshot found in clipboard. Take or copy a screenshot first, then try again.');
        return;
      } catch {
        // Permission denied or blocked in iframe — fall back smoothly to keyboard paste
      }
    }

    urlInputRef.current?.focus();
    setPasteHint('Press Ctrl+V (or ⌘+V) now to paste your screenshot.');
  };

  const handleDragEnter = (e: ReactDragEvent<HTMLDivElement>) => {
    if (!allowsScreenshot) return;
    if (Array.from(e.dataTransfer.types || []).includes('Files')) {
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDragging(true);
    }
  };

  const handleDragOver = (e: ReactDragEvent<HTMLDivElement>) => {
    if (!allowsScreenshot) return;
    if (Array.from(e.dataTransfer.types || []).includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDragLeave = (e: ReactDragEvent<HTMLDivElement>) => {
    if (!allowsScreenshot) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: ReactDragEvent<HTMLDivElement>) => {
    if (!allowsScreenshot || uploading) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith('image/')) {
      void handleImageBlob(file, file.name, file.name);
      return;
    }
    void handleFileChange(file);
  };

  const rawPreviewUrl = sanitizeUrl(value);
  const isFsMedia = isFirestoreMediaUrl(rawPreviewUrl);
  const previewUrl = useResolvedMediaUrl(rawPreviewUrl);
  const isEmbedVideo = !isFsMedia && isEmbedVideoUrl(rawPreviewUrl);
  const isVideoPreview =
    !isFsMedia && (kind === 'video' || isEmbedVideo || /\.(mp4|webm|mov)(\?|$)/i.test(previewUrl));
  const isAudioPreview =
    !isFsMedia &&
    !isEmbedVideo &&
    (kind === 'audio' || (/\.(mp3|wav|m4a|ogg|webm)(\?|$)/i.test(previewUrl) && kind !== 'video'));

  return (
    <div
      className={`space-y-2 transition-colors ${
        isDragging
          ? dark
            ? 'outline-1 outline-dashed outline-[#9DC5C9] bg-[#1D282A]/50 p-2 -m-2'
            : 'outline-1 outline-dashed outline-[#3E7F8A] bg-[#DDEDEC]/45 p-2 -m-2'
          : ''
      }`}
      onPaste={handlePasteEvent}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className={`text-xs ${dark ? 'text-[#C9BEA9]' : 'text-[#5E584F]'}`}>{label}</span>
        <span className={`text-[11px] ${dark ? 'text-[#968E80]' : 'text-[#8B7460]'}`}>
          {isDragging ? 'Drop screenshot or image here' : MAX_HINT_MAP[kind]}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
        <label
          className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium border border-dashed shrink-0 transition-colors cursor-pointer ${
            uploading ? 'opacity-60 pointer-events-none' : ''
          } ${
            dark
              ? 'border-[#575247] bg-[#1F1E1B] text-[#F5F1E9] hover:border-[#C9BEA9]'
              : 'border-[#8B7460] bg-[#FAF7F2] text-[#232323] hover:bg-[#EFE9DD]'
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Uploading...</span>
            </>
          ) : (
            <>
              <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Upload from device</span>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT_MAP[kind]}
            className="sr-only"
            disabled={uploading}
            onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
          />
        </label>

        {allowsScreenshot && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => void handlePasteButtonClick()}
            title="Paste a screenshot from your clipboard (or press Ctrl+V / ⌘+V)"
            className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium border border-dashed shrink-0 transition-colors cursor-pointer ${
              uploading ? 'opacity-60 pointer-events-none' : ''
            } ${
              dark
                ? 'border-[#4D7A80] bg-[#182224] text-[#E6F1F1] hover:border-[#9DC5C9]'
                : 'border-[#3E7F8A]/70 bg-[#EEF5F4] text-[#14343C] hover:bg-[#DDEDEC]'
            }`}
          >
            <ClipboardPaste className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Paste screenshot</span>
          </button>
        )}

        <div className="relative flex-1 min-w-[180px]">
          <LinkIcon
            className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${
              dark ? 'text-[#8E8677]' : 'text-[#8B7460]'
            }`}
            strokeWidth={1.5}
          />
          <input
            ref={urlInputRef}
            type="text"
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setUploadedName('');
              setUploadError('');
              setPasteHint('');
            }}
            maxLength={1500}
            placeholder={
              allowsScreenshot
                ? `Or paste screenshot / link (${placeholder})`
                : `Or paste link (${placeholder})`
            }
            className={`w-full pl-8 pr-8 py-2 text-xs border focus:outline-none ${
              dark
                ? 'bg-[#181816] border-[#3E3C35] text-[#F5F1E9] focus:border-[#C9BEA9]'
                : 'bg-[#F5F1E9] border-[#D8D1C6] text-[#232323] focus:border-[#617565]'
            }`}
          />
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setUploadedName('');
                setUploadError('');
                setPasteHint('');
              }}
              aria-label="Clear media"
              className={`p-1 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer ${
                dark ? 'text-[#968E80] hover:text-[#F5F1E9]' : 'text-[#8B7460] hover:text-[#232323]'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {pasteHint && !uploadError && (
        <p className={`text-[11px] ${dark ? 'text-[#9DC5C9]' : 'text-[#285E67]'}`}>{pasteHint}</p>
      )}

      {helperText && (
        <p className={`text-[11px] ${dark ? 'text-[#968E80]' : 'text-[#7A7368]'}`}>{helperText}</p>
      )}

      {uploadedName && !uploadError && (
        <p className={`text-[11px] ${dark ? 'text-[#A8C4AD]' : 'text-[#3C5741]'}`}>
          {isFsMedia
            ? `Uploaded ${uploadedName} using free built-in image storage.`
            : `Uploaded ${uploadedName} to archive storage.`}
        </p>
      )}

      {uploadError && (
        <div
          className={`space-y-2 p-3 border text-[11px] leading-relaxed ${
            dark
              ? 'border-[#6E443B] bg-[#241A18] text-[#F2B5A7]'
              : 'border-[#D8B4AB] bg-[#F7E8E4] text-[#7D2614]'
          }`}
        >
          <p>{uploadError.replace(/^STORAGE_[A-Z_]+:\s*/, '')}</p>
          {(uploadError.startsWith('STORAGE_NOT_ENABLED') ||
            uploadError.startsWith('STORAGE_UNAUTHORIZED')) && (
            <details className="pt-1.5 border-t border-current/20">
              <summary className={`cursor-pointer select-none ${dark ? 'text-[#EAE4D9]' : 'text-[#4A4640]'}`}>
                Using Firebase Blaze Storage? View setup steps
              </summary>
              <div className="space-y-2 pt-2">
                <p className={dark ? 'text-[#EAE4D9]' : 'text-[#4A4640]'}>
                  In Firebase Console for project{' '}
                  <span className="font-medium">{firebaseConfig.projectId}</span>, open{' '}
                  <span className="font-medium">Build → Storage → Get started</span> (requires Blaze), then paste these rules in the <span className="font-medium">Rules</span> tab and publish:
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/storage`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-[11px] underline underline-offset-2 ${
                      dark
                        ? 'border-[#575247] bg-[#181816] text-[#F5F1E9]'
                        : 'border-[#B8B3AA] bg-[#FAF7F2] text-[#232323]'
                    }`}
                  >
                    Open Firebase Storage
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(RECOMMENDED_STORAGE_RULES);
                        setCopiedRules(true);
                        window.setTimeout(() => setCopiedRules(false), 2500);
                      } catch {
                        setCopiedRules(false);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-[11px] cursor-pointer ${
                      dark
                        ? 'border-[#575247] bg-[#181816] text-[#F5F1E9]'
                        : 'border-[#B8B3AA] bg-[#FAF7F2] text-[#232323]'
                    }`}
                  >
                    {copiedRules ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedRules ? 'Copied Storage rules' : 'Copy Storage rules'}</span>
                  </button>
                </div>
              </div>
            </details>
          )}
        </div>
      )}

      {rawPreviewUrl && (
        <div
          className={`p-2 border ${
            dark ? 'border-[#3E3C35] bg-[#141412]' : 'border-[#E4DDD1] bg-[#FAF7F2]'
          }`}
        >
          {!previewUrl ? (
            <div
              className={`flex items-center gap-2 py-2 px-1 text-[11px] ${
                dark ? 'text-[#968E80]' : 'text-[#7A7368]'
              }`}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Loading image preview...</span>
            </div>
          ) : isAudioPreview ? (
            <audio src={previewUrl} controls className="w-full h-9" />
          ) : isVideoPreview ? (
            <VideoPlayer
              src={previewUrl}
              title={label}
              className={isEmbedVideo ? 'max-w-md' : 'max-h-40 w-auto bg-[#141412]'}
            />
          ) : (
            <div className="flex flex-wrap items-end justify-between gap-3">
              <img
                src={previewUrl}
                alt="Selected media preview"
                className="max-h-32 w-auto object-cover border border-[#D8D1C6]/50"
              />
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-[11px] font-medium cursor-pointer transition-colors ${
                  dark
                    ? 'border-[#575247] bg-[#1F1E1B] text-[#F5F1E9] hover:border-[#C9BEA9]'
                    : 'border-[#8B7460] bg-[#F5F1E9] text-[#232323] hover:bg-[#EFE9DD]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Edit photo</span>
              </button>
            </div>
          )}
        </div>
      )}

      {editorOpen && previewUrl && !isAudioPreview && !isVideoPreview && (
        <PhotoEditorModal
          src={previewUrl}
          folder={folder}
          initialFileName={uploadedName || label || 'photo'}
          onClose={() => setEditorOpen(false)}
          onSave={(newUrl, editedFileName) => {
            onChange(newUrl);
            setUploadedName(editedFileName);
            setUploadError('');
            setEditorOpen(false);
          }}
        />
      )}
    </div>
  );
}
