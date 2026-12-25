import { useRef, useState } from 'react';
import { Check, Copy, Link as LinkIcon, Loader2, SlidersHorizontal, Upload, X } from 'lucide-react';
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
  image: 'JPEG, PNG, WebP, or GIF up to 8 MB',
  audio: 'Audio file (Blaze) or direct https:// link',
  video: 'Paste YouTube, Vimeo, Drive link — or upload (Blaze)',
  any: 'Photo (free), or link for audio/video',
};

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
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadedName, setUploadedName] = useState('');
  const [copiedRules, setCopiedRules] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  const handleFileChange = async (file: File | null) => {
    setUploadError('');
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
      setUploadedName(file.name);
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
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className={`text-xs ${dark ? 'text-[#C9BEA9]' : 'text-[#5E584F]'}`}>{label}</span>
        <span className={`text-[11px] ${dark ? 'text-[#968E80]' : 'text-[#8B7460]'}`}>
          {MAX_HINT_MAP[kind]}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <label
          className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium border border-dashed shrink-0 transition-colors cursor-pointer ${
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

        <div className="relative flex-1 min-w-0">
          <LinkIcon
            className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${
              dark ? 'text-[#8E8677]' : 'text-[#8B7460]'
            }`}
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setUploadedName('');
              setUploadError('');
            }}
            maxLength={1500}
            placeholder={`Or paste link (${placeholder})`}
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
