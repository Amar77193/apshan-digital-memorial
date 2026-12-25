// Real, honest client-side export parsers for authorized archive files.
// Never fabricates messages, dates, or participants.

export interface ParsedMessage {
  senderName: string;
  text: string;
  timestampLabel: string;
  sortOrder: number;
  attachmentUrl: string;
  attachmentType: 'none' | 'image' | 'video' | 'audio' | 'file' | 'link';
  reactionLabel: string;
}

export interface ParsedConversation {
  title: string;
  participants: string[];
  dateStart: string;
  dateEnd: string;
  messages: ParsedMessage[];
}

// Facebook Messenger exports store UTF-8 bytes encoded as Latin-1 escape sequences.
function decodeMetaUtf8(value: string): string {
  try {
    const bytes = new Uint8Array(Array.from(value, (c) => c.charCodeAt(0) & 0xff));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return value;
  }
}

function parseMetaTimestamp(raw: unknown): { ms: number | null; label: string } {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) {
      return { ms, label: d.toISOString().replace('T', ' ').slice(0, 16) };
    }
  }
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric) && numeric > 1e8) {
      return parseMetaTimestamp(numeric);
    }
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime())) {
      return { ms: d.getTime(), label: d.toISOString().replace('T', ' ').slice(0, 16) };
    }
    return { ms: null, label: trimmed.slice(0, 80) };
  }
  return { ms: null, label: '' };
}

export function parseMessengerJson(rawJson: string): ParsedConversation {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('This file is not valid JSON. Export a Messenger conversation as JSON and try again.');
  }

  const obj = parsed as {
    title?: unknown;
    threadName?: unknown;
    thread_path?: unknown;
    participants?: unknown[];
    messages?: {
      sender_name?: unknown;
      senderName?: unknown;
      timestamp_ms?: unknown;
      timestamp?: unknown;
      content?: unknown;
      text?: unknown;
      photos?: unknown[];
      videos?: unknown[];
      audio_files?: unknown[];
      files?: unknown[];
      media?: { uri?: unknown; type?: unknown }[];
      share?: { link?: unknown };
      reactions?: { reaction?: unknown; actor?: unknown }[];
    }[];
  };

  if (!Array.isArray(obj.messages) || obj.messages.length === 0) {
    throw new Error('No "messages" array found. Make sure you selected an individual Messenger message JSON file.');
  }

  const rawTitle =
    typeof obj.title === 'string' && obj.title.trim()
      ? decodeMetaUtf8(obj.title.trim())
      : typeof obj.threadName === 'string' && obj.threadName.trim()
        ? decodeMetaUtf8(obj.threadName.trim())
        : '';

  const participants = Array.isArray(obj.participants)
    ? obj.participants
        .map((p) => {
          if (typeof p === 'string') return decodeMetaUtf8(p).trim();
          if (p && typeof p === 'object' && typeof (p as { name?: unknown }).name === 'string') {
            return decodeMetaUtf8((p as { name: string }).name).trim();
          }
          return '';
        })
        .filter(Boolean)
        .slice(0, 20)
    : [];

  const extracted = obj.messages.map((m, rawIdx) => {
    const senderRaw =
      typeof m.sender_name === 'string'
        ? m.sender_name
        : typeof m.senderName === 'string'
          ? m.senderName
          : '';
    const senderName = senderRaw ? decodeMetaUtf8(senderRaw).slice(0, 120) : 'Unknown participant';

    const textRaw =
      typeof m.content === 'string'
        ? m.content
        : typeof m.text === 'string'
          ? m.text
          : '';
    const text = textRaw ? decodeMetaUtf8(textRaw).slice(0, 4000) : '';

    const ts = parseMetaTimestamp(m.timestamp_ms ?? m.timestamp);

    let attachmentType: ParsedMessage['attachmentType'] = 'none';
    let attachmentUrl = '';
    if (Array.isArray(m.photos) && m.photos.length > 0) {
      attachmentType = 'image';
    } else if (Array.isArray(m.videos) && m.videos.length > 0) {
      attachmentType = 'video';
    } else if (Array.isArray(m.audio_files) && m.audio_files.length > 0) {
      attachmentType = 'audio';
    } else if (Array.isArray(m.files) && m.files.length > 0) {
      attachmentType = 'file';
    } else if (Array.isArray(m.media) && m.media.length > 0) {
      const firstUri = typeof m.media[0]?.uri === 'string' ? m.media[0].uri : '';
      attachmentType = /\.(mp4|mov|webm)$/i.test(firstUri)
        ? 'video'
        : /\.(mp3|m4a|ogg|wav)$/i.test(firstUri)
          ? 'audio'
          : /\.(jpg|jpeg|png|gif|webp)$/i.test(firstUri)
            ? 'image'
            : 'file';
    } else if (typeof m.share?.link === 'string' && m.share.link.startsWith('https://')) {
      attachmentType = 'link';
      attachmentUrl = m.share.link.slice(0, 500);
    }

    const reactionLabel = Array.isArray(m.reactions)
      ? m.reactions
          .slice(0, 6)
          .map((r) => (typeof r.reaction === 'string' ? decodeMetaUtf8(r.reaction) : ''))
          .filter(Boolean)
          .join(' ')
          .slice(0, 120)
      : '';

    return {
      senderName,
      text: text || (attachmentType !== 'none' ? `[${attachmentType} attachment in original export]` : ''),
      timestampLabel: ts.label,
      sortMs: ts.ms,
      rawIdx,
      attachmentUrl,
      attachmentType,
      reactionLabel,
    };
  });

  // Sort oldest-to-newest by timestamp when available; otherwise reverse Meta's default newest-first array.
  const hasTimestamps = extracted.some((m) => m.sortMs !== null);
  const ordered = hasTimestamps
    ? [...extracted].sort((a, b) => {
        if (a.sortMs !== null && b.sortMs !== null) return a.sortMs - b.sortMs;
        if (a.sortMs !== null) return -1;
        if (b.sortMs !== null) return 1;
        return b.rawIdx - a.rawIdx;
      })
    : [...extracted].reverse();

  const messages: ParsedMessage[] = ordered.map(({ sortMs: _ms, rawIdx: _idx, ...msg }, idx) => ({
    ...msg,
    sortOrder: idx,
  }));

  const derivedParticipants =
    participants.length > 0
      ? participants
      : Array.from(new Set(messages.map((m) => m.senderName).filter((n) => n && n !== 'Unknown participant'))).slice(0, 20);

  const title = (
    rawTitle ||
    (derivedParticipants.length > 0 ? derivedParticipants.join(' & ') : '') ||
    'Imported Messenger Thread'
  ).slice(0, 160);

  const dated = messages.map((m) => m.timestampLabel).filter(Boolean);
  return {
    title,
    participants: derivedParticipants,
    dateStart: dated[0]?.slice(0, 10) || '',
    dateEnd: dated[dated.length - 1]?.slice(0, 10) || '',
    messages,
  };
}

export function parseWhatsAppTxt(rawText: string, defaultTitle = 'Imported WhatsApp Chat'): ParsedConversation {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const messages: ParsedMessage[] = [];
  const participantSet = new Set<string>();

  // Matches iOS: [12/04/2021, 14:32:05] Name: Text
  // Matches Android: 12/04/2021, 14:32 - Name: Text
  const iosRegex = /^\[([^\]]+)\]\s([^:]+):\s?(.*)$/;
  const androidRegex = /^(\d{1,4}[\/.-]\d{1,2}[\/.-]\d{1,4},?\s[\d:.]+(?:\s?[APap][Mm])?)\s-\s([^:]+):\s?(.*)$/;

  for (const line of lines) {
    const cleanLine = line.replace(/^\uFEFF/, '');
    const mIos = iosRegex.exec(cleanLine);
    const mAndroid = !mIos ? androidRegex.exec(cleanLine) : null;
    const match = mIos || mAndroid;

    if (match) {
      const timestampLabel = match[1].trim().slice(0, 80);
      const senderName = match[2].trim().slice(0, 120);
      const text = match[3].trim().slice(0, 4000);
      if (senderName) participantSet.add(senderName);
      messages.push({
        senderName: senderName || 'Unknown sender',
        text,
        timestampLabel,
        sortOrder: messages.length,
        attachmentUrl: '',
        attachmentType: text.toLowerCase().includes('<media omitted>') ? 'file' : 'none',
        reactionLabel: '',
      });
    } else if (messages.length > 0 && cleanLine.trim()) {
      const last = messages[messages.length - 1];
      last.text = `${last.text}\n${cleanLine}`.slice(0, 4000);
    }
  }

  if (messages.length === 0) {
    throw new Error(
      'No recognizable WhatsApp message lines found. Expected format like "DD/MM/YYYY, HH:MM - Sender: Message" or "[DD/MM/YY, HH:MM:SS] Sender: Message".',
    );
  }

  const dated = messages.map((m) => m.timestampLabel).filter(Boolean);
  return {
    title: defaultTitle.slice(0, 160),
    participants: Array.from(participantSet).slice(0, 20),
    dateStart: dated[0] || '',
    dateEnd: dated[dated.length - 1] || '',
    messages,
  };
}

// Extracts reliable EXIF DateTimeOriginal string from JPEG bytes if present.
// Returns empty string when absent or non-JPEG (never invents dates).
export async function readJpegExifDate(file: File): Promise<string> {
  if (!file.type.includes('jpeg') && !file.type.includes('jpg')) return '';
  try {
    const buffer = await file.slice(0, 65536).arrayBuffer();
    const text = new TextDecoder('ascii', { fatal: false }).decode(buffer);
    const match = /\b(19|20)\d{2}:(0[1-9]|1[0-2]):(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):[0-5]\d:[0-5]\d\b/.exec(text);
    if (!match) return '';
    return match[0].slice(0, 10).replace(/:/g, '-');
  } catch {
    return '';
  }
}
