import { useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { createDocumentId, db, handleFirestoreError, OperationType } from './firebase';

const MAX_DATA_URL_LENGTH = 720000;
const FSMEDIA_PREFIX = 'fsmedia:';
const DATA_URL_SAFE_RE = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;

const memoryCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();

export function isFirestoreMediaUrl(url: string): boolean {
  return /^fsmedia:[a-zA-Z0-9_-]+$/.test(url.trim());
}

export function extractFirestoreMediaId(url: string): string | null {
  const trimmed = url.trim();
  if (!isFirestoreMediaUrl(trimmed)) return null;
  return trimmed.slice(FSMEDIA_PREFIX.length);
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read this image file. Please try a standard JPEG, PNG, or WebP photo.'));
    };
    img.src = objectUrl;
  });
}

async function compressImageForFirestore(
  file: File,
): Promise<{ dataUrl: string; mimeType: 'image/webp' | 'image/jpeg'; width: number; height: number }> {
  const img = await loadImageElement(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image compression is unavailable in this browser.');
  }

  const attempts = [
    { maxDim: 1280, quality: 0.82 },
    { maxDim: 1024, quality: 0.74 },
    { maxDim: 840, quality: 0.66 },
    { maxDim: 680, quality: 0.56 },
  ];

  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp;base64,') && webp.length <= MAX_DATA_URL_LENGTH) {
      return { dataUrl: webp, mimeType: 'image/webp', width, height };
    }
    const jpeg = canvas.toDataURL('image/jpeg', quality);
    if (jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length <= MAX_DATA_URL_LENGTH) {
      return { dataUrl: jpeg, mimeType: 'image/jpeg', width, height };
    }
  }

  throw new Error(
    'This image is still too large to store on the free plan. Please resize it below 1000 px or paste an https:// link.',
  );
}

export async function uploadImageToFirestore(file: File): Promise<string> {
  const { dataUrl, mimeType, width, height } = await compressImageForFirestore(file);
  if (!DATA_URL_SAFE_RE.test(dataUrl)) {
    throw new Error('Compressed image format was rejected.');
  }

  const id = createDocumentId('img');
  try {
    await setDoc(doc(db, 'uploadedMedia', id), {
      mimeType,
      dataUrl,
      fileName: file.name.slice(0, 160),
      width,
      height,
      byteSize: dataUrl.length,
      isPublic: true,
      createdAt: serverTimestamp(),
    });
    memoryCache.set(id, dataUrl);
    return `${FSMEDIA_PREFIX}${id}`;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `uploadedMedia/${id}`);
  }
}

export async function resolveMediaUrl(url: string): Promise<string> {
  const id = extractFirestoreMediaId(url);
  if (!id) return url;

  const cached = memoryCache.get(id);
  if (cached) return cached;

  const existing = inFlight.get(id);
  if (existing) return existing;

  const task = getDoc(doc(db, 'uploadedMedia', id))
    .then((snap) => {
      if (!snap.exists()) return '';
      const raw = snap.data()?.dataUrl;
      if (typeof raw === 'string' && DATA_URL_SAFE_RE.test(raw)) {
        memoryCache.set(id, raw);
        return raw;
      }
      return '';
    })
    .catch(() => '')
    .finally(() => {
      inFlight.delete(id);
    });

  inFlight.set(id, task);
  return task;
}

export function useResolvedMediaUrl(url: string): string {
  const id = extractFirestoreMediaId(url);
  const [resolved, setResolved] = useState<string>(() => {
    if (!id) return url;
    return memoryCache.get(id) || '';
  });

  useEffect(() => {
    let active = true;
    if (!id) {
      setResolved(url);
      return;
    }
    const cached = memoryCache.get(id);
    if (cached) {
      setResolved(cached);
      return;
    }
    setResolved('');
    resolveMediaUrl(url).then((next) => {
      if (active) setResolved(next);
    });
    return () => {
      active = false;
    };
  }, [url, id]);

  return resolved;
}
