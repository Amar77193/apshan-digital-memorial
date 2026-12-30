import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Download, Eye, EyeOff, FileUp, Lock, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { MediaInput } from './MediaInput';
import { GoogleDriveDocumentPicker } from './GoogleDriveDocumentPicker';
import {
  composeDocumentRelatedNote,
  getDocumentTypeBadge,
  parseDocumentDriveAttachment,
  suggestDocumentTitleFromFilename,
  type DocumentDriveAttachment,
} from '../lib/documentDriveLink';
import {
  parseMessengerJson,
  parseWhatsAppTxt,
  readJpegExifDate,
  type ParsedConversation,
} from '../lib/archiveImporters';
import {
  batchAddFavoriteItems,
  batchDeleteFavorites,
  batchFillFavoriteThumbnails,
  deleteArchiveItem,
  downloadJsonBackup,
  importParsedConversation,
  loadConversationMessages,
  loadExtendedAdminData,
  saveFavoriteItem,
  saveMediaItem,
  savePersonalDocument,
  savePersonProfile,
  savePlaceMemory,
  saveSharedLink,
  saveSocialPost,
  updateArchiveVisibility,
  updateConversationMessage,
  updateConversationMeta,
  updateFavoriteItem,
  updateMediaItem,
  updatePersonalDocument,
  updatePersonProfile,
  updatePlaceMemory,
  updateSharedLink,
  updateSocialPost,
  type ExtendedAdminData,
} from '../lib/archiveService';
import {
  ALL_MEDIA_SUGGESTIONS,
  FAMOUS_MOVIES,
  FAMOUS_SHOWS,
  FAMOUS_SONGS,
  resolveFavoriteThumbnailUrl,
} from '../lib/mediaSuggestions';
import type {
  ArchivedConversation,
  ArchivedMessage,
  ChatPlatform,
  DatePrecision,
  DocumentCollectionType,
  FavoriteKind,
  LinkAvailability,
  ModerationStatus,
  PersonCategory,
  SectionId,
  SocialPlatform,
} from '../types/memorial';

type SubTab =
  | 'importers'
  | 'media'
  | 'social'
  | 'links'
  | 'favorites'
  | 'places'
  | 'documents'
  | 'people'
  | 'private';

const SUB_TABS: { id: SubTab; label: string }[] = [
  { id: 'importers', label: 'Chat Importers' },
  { id: 'media', label: 'Photos & Videos' },
  { id: 'social', label: 'Social Posts' },
  { id: 'links', label: 'Shared Links' },
  { id: 'favorites', label: 'Music & Media' },
  { id: 'places', label: 'Places' },
  { id: 'documents', label: 'Documents' },
  { id: 'people', label: 'People' },
  { id: 'private', label: 'Private Layer & Backup' },
];

export function ArchiveAdminPanel({
  onArchiveUpdated,
  onNavigate,
}: {
  onArchiveUpdated: () => Promise<void>;
  onNavigate?: (section: SectionId) => void;
}) {
  const [subTab, setSubTab] = useState<SubTab>('importers');
  const [data, setData] = useState<ExtendedAdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [previewConvId, setPreviewConvId] = useState<string | null>(null);
  const [previewMessages, setPreviewMessages] = useState<ArchivedMessage[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Inline Conversation & Message Editing
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [savingConv, setSavingConv] = useState(false);
  const [convDraft, setConvDraft] = useState({
    platform: 'messenger' as ChatPlatform,
    title: '',
    groupType: 'personal' as ArchivedConversation['groupType'],
    participants: '',
    sourceLabel: '',
    dateStart: '',
    dateEnd: '',
    description: '',
    isPrivate: true,
    status: 'approved' as ModerationStatus,
  });
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [savingMsg, setSavingMsg] = useState(false);
  const [msgDraft, setMsgDraft] = useState({
    senderName: '',
    text: '',
    timestampLabel: '',
    reactionLabel: '',
  });

  // Chat Importer State
  const [importPlatform, setImportPlatform] = useState<ChatPlatform>('messenger');
  const [importGroupType, setImportGroupType] = useState<ArchivedConversation['groupType']>('personal');
  const [importDesc, setImportDesc] = useState('');
  const [importIsPrivate, setImportIsPrivate] = useState(true);
  const [importApprove, setImportApprove] = useState(false);
  const [sourceFilename, setSourceFilename] = useState('');
  const [sourceByteSize, setSourceByteSize] = useState(0);
  const [parsedPreview, setParsedPreview] = useState<ParsedConversation | null>(null);
  const [importing, setImporting] = useState(false);

  // Media Draft
  const mediaFormRef = useRef<HTMLFormElement | null>(null);
  const [editingMediaId, setEditingMediaId] = useState<string | null>(null);
  const [savingMedia, setSavingMedia] = useState(false);
  const [mediaDraft, setMediaDraft] = useState({
    mediaType: 'photo' as 'photo' | 'video',
    album: 'Everyday moments',
    source: '',
    title: '',
    caption: '',
    originalDate: '',
    datePrecision: 'exact' as DatePrecision,
    locationName: '',
    peopleTags: '',
    mediaUrl: '',
    isFeatured: false,
    isSharedFromChat: false,
    isPrivate: true,
    status: 'approved' as ModerationStatus,
  });
  const [exifStatus, setExifStatus] = useState('');

  const resetMediaDraft = () => {
    setEditingMediaId(null);
    setMediaDraft({
      mediaType: 'photo',
      album: 'Everyday moments',
      source: '',
      title: '',
      caption: '',
      originalDate: '',
      datePrecision: 'exact',
      locationName: '',
      peopleTags: '',
      mediaUrl: '',
      isFeatured: false,
      isSharedFromChat: false,
      isPrivate: true,
      status: 'approved',
    });
    setExifStatus('');
  };

  // Social Post Draft
  const socialFormRef = useRef<HTMLFormElement | null>(null);
  const [editingSocialId, setEditingSocialId] = useState<string | null>(null);
  const [savingSocial, setSavingSocial] = useState(false);
  const [socialDraft, setSocialDraft] = useState({
    platform: 'facebook' as SocialPlatform,
    title: '',
    originalUrl: '',
    publicationDate: '',
    datePrecision: 'exact' as DatePrecision,
    caption: '',
    mediaUrl: '',
    commentsContext: '',
    sourceLabel: '',
    isPrivate: true,
    status: 'approved' as ModerationStatus,
  });
  const resetSocialDraft = () => {
    setEditingSocialId(null);
    setSocialDraft({
      platform: 'facebook',
      title: '',
      originalUrl: '',
      publicationDate: '',
      datePrecision: 'exact',
      caption: '',
      mediaUrl: '',
      commentsContext: '',
      sourceLabel: '',
      isPrivate: true,
      status: 'approved',
    });
  };

  // Shared Link Draft
  const linkFormRef = useRef<HTMLFormElement | null>(null);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [savingLink, setSavingLink] = useState(false);
  const [linkDraft, setLinkDraft] = useState({
    url: '',
    platform: 'Web',
    title: '',
    previewUrl: '',
    sharedDate: '',
    datePrecision: 'exact' as DatePrecision,
    sharedBy: '',
    conversationRef: '',
    description: '',
    availability: 'live' as LinkAvailability,
    isPrivate: true,
    status: 'approved' as ModerationStatus,
  });
  const resetLinkDraft = () => {
    setEditingLinkId(null);
    setLinkDraft({
      url: '',
      platform: 'Web',
      title: '',
      previewUrl: '',
      sharedDate: '',
      datePrecision: 'exact',
      sharedBy: '',
      conversationRef: '',
      description: '',
      availability: 'live',
      isPrivate: true,
      status: 'approved',
    });
  };

  // Favorite Draft
  const favFormRef = useRef<HTMLFormElement | null>(null);
  const autoSeededFavRef = useRef(false);
  const autoFilledThumbsRef = useRef(false);
  const [editingFavId, setEditingFavId] = useState<string | null>(null);
  const [savingFav, setSavingFav] = useState(false);
  const [seedingFav, setSeedingFav] = useState(false);
  const [confirmClearDrafts, setConfirmClearDrafts] = useState(false);
  const [favFilter, setFavFilter] = useState<'all' | 'song' | 'movie' | 'show' | 'other' | 'pending' | 'live'>('all');
  const [favSearch, setFavSearch] = useState('');
  const [favDraft, setFavDraft] = useState({
    kind: 'song' as FavoriteKind,
    title: '',
    creator: '',
    sourceUrl: '',
    associatedMemory: '',
    reasonAdded: '',
    relatedMediaUrl: '',
    isPrivate: false,
    status: 'approved' as ModerationStatus,
  });

  const resetFavDraft = () => {
    setEditingFavId(null);
    setFavDraft({
      kind: 'song',
      title: '',
      creator: '',
      sourceUrl: '',
      associatedMemory: '',
      reasonAdded: '',
      relatedMediaUrl: '',
      isPrivate: false,
      status: 'approved',
    });
  };

  // Place Draft
  const placeFormRef = useRef<HTMLFormElement | null>(null);
  const [editingPlaceId, setEditingPlaceId] = useState<string | null>(null);
  const [savingPlace, setSavingPlace] = useState(false);
  const [placeDraft, setPlaceDraft] = useState({
    name: '',
    lat: 0,
    lng: 0,
    visitDate: '',
    datePrecision: 'approximate' as DatePrecision,
    description: '',
    memoryNotes: '',
    photoUrl: '',
    mapsUrl: '',
    relatedPeople: '',
    isPrivate: false,
    status: 'approved' as ModerationStatus,
  });
  const resetPlaceDraft = () => {
    setEditingPlaceId(null);
    setPlaceDraft({
      name: '',
      lat: 0,
      lng: 0,
      visitDate: '',
      datePrecision: 'approximate',
      description: '',
      memoryNotes: '',
      photoUrl: '',
      mapsUrl: '',
      relatedPeople: '',
      isPrivate: false,
      status: 'approved',
    });
  };

  // Document Draft
  const docFormRef = useRef<HTMLFormElement | null>(null);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [savingDoc, setSavingDoc] = useState(false);
  const [docDriveAttachment, setDocDriveAttachment] = useState<DocumentDriveAttachment | null>(null);
  const [docDraft, setDocDraft] = useState({
    collectionType: 'writing' as DocumentCollectionType,
    title: '',
    description: '',
    originalDate: '',
    datePrecision: 'unknown' as DatePrecision,
    mediaUrl: '',
    relatedNote: '',
    isPrivate: true,
    status: 'approved' as ModerationStatus,
  });
  const resetDocDraft = () => {
    setEditingDocId(null);
    setDocDriveAttachment(null);
    setDocDraft({
      collectionType: 'writing',
      title: '',
      description: '',
      originalDate: '',
      datePrecision: 'unknown',
      mediaUrl: '',
      relatedNote: '',
      isPrivate: true,
      status: 'approved',
    });
  };

  // Person Draft
  const personFormRef = useRef<HTMLFormElement | null>(null);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [savingPerson, setSavingPerson] = useState(false);
  const [personDraft, setPersonDraft] = useState({
    displayName: '',
    relationship: '',
    category: 'family' as PersonCategory,
    description: '',
    photoUrl: '',
    sharedMemoriesNote: '',
    consentRecorded: false,
    isPrivate: true,
    status: 'approved' as ModerationStatus,
  });
  const resetPersonDraft = () => {
    setEditingPersonId(null);
    setPersonDraft({
      displayName: '',
      relationship: '',
      category: 'family',
      description: '',
      photoUrl: '',
      sharedMemoriesNote: '',
      consentRecorded: false,
      isPrivate: true,
      status: 'approved',
    });
  };

  const refresh = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const next = await loadExtendedAdminData();
      setData(next);
      await onArchiveUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load extended archive.');
    } finally {
      setLoading(false);
    }
  }, [onArchiveUpdated]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const seedFavorites = useCallback(
    async (
      items: { kind: FavoriteKind; title: string; creator: string; relatedMediaUrl?: string }[],
      label: string,
      markAutoSeeded = false,
    ) => {
      if (!data || seedingFav) return;
      setSeedingFav(true);
      setErrorMsg('');
      try {
        const added = await batchAddFavoriteItems(items, data.favorites);
        if (markAutoSeeded) {
          try {
            window.localStorage.setItem('favorites_starter_seeded_v1', '1');
          } catch {
            // ignore storage errors
          }
        }
        await refresh();
        flash(
          added > 0
            ? `Added ${added} ${label} with .jpg thumbnails as private drafts. Approve the ones to keep, edit details, or delete the rest.`
            : `All ${label} are already in your list.`,
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not add starter titles.');
      } finally {
        setSeedingFav(false);
      }
    },
    [data, seedingFav, refresh],
  );

  const fillMissingThumbnails = useCallback(
    async (markAutoFilled = false) => {
      if (!data || seedingFav) return;
      setSeedingFav(true);
      setErrorMsg('');
      try {
        const updated = await batchFillFavoriteThumbnails(
          data.favorites,
          resolveFavoriteThumbnailUrl,
        );
        if (markAutoFilled) {
          try {
            window.localStorage.setItem('favorites_thumbs_filled_v1', '1');
          } catch {
            // ignore storage errors
          }
        }
        if (updated > 0) {
          await refresh();
          flash(`Added matching .jpg thumbnails to ${updated} Music & Entertainment entries.`);
        } else if (!markAutoFilled) {
          flash('Every entry already has a thumbnail image.');
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Could not fill missing thumbnails.',
        );
      } finally {
        setSeedingFav(false);
      }
    },
    [data, seedingFav, refresh],
  );

  useEffect(() => {
    if (subTab !== 'favorites' || !data || seedingFav || autoSeededFavRef.current) return;
    if (data.favorites.length > 0) return;
    let alreadySeeded = false;
    try {
      alreadySeeded = window.localStorage.getItem('favorites_starter_seeded_v1') === '1';
    } catch {
      alreadySeeded = false;
    }
    if (alreadySeeded) return;
    autoSeededFavRef.current = true;
    seedFavorites(ALL_MEDIA_SUGGESTIONS, 'starter titles (20 songs, 20 movies, 20 shows)', true);
  }, [subTab, data, seedingFav, seedFavorites]);

  useEffect(() => {
    if (subTab !== 'favorites' || !data || seedingFav || autoFilledThumbsRef.current) return;
    if (data.favorites.length === 0) return;
    const hasMissing = data.favorites.some((f) => !f.relatedMediaUrl?.trim());
    if (!hasMissing) return;
    let alreadyFilled = false;
    try {
      alreadyFilled = window.localStorage.getItem('favorites_thumbs_filled_v1') === '1';
    } catch {
      alreadyFilled = false;
    }
    if (alreadyFilled) return;
    autoFilledThumbsRef.current = true;
    fillMissingThumbnails(true);
  }, [subTab, data, seedingFav, fillMissingThumbnails]);

  const flash = (msg: string) => {
    setNotice(msg);
    setErrorMsg('');
    window.setTimeout(() => setNotice(''), 4500);
  };

  const handleChatFile = async (file: File | null) => {
    setParsedPreview(null);
    setErrorMsg('');
    if (!file) return;
    setSourceFilename(file.name);
    setSourceByteSize(file.size);
    try {
      const raw = await file.text();
      const lower = file.name.toLowerCase();
      if (importPlatform === 'messenger' || lower.endsWith('.json')) {
        const parsed = parseMessengerJson(raw);
        setImportPlatform('messenger');
        setParsedPreview(parsed);
      } else {
        const parsed = parseWhatsAppTxt(raw, file.name.replace(/\.txt$/i, ''));
        setImportPlatform('whatsapp');
        setParsedPreview(parsed);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse export file.');
    }
  };

  const handleExifFile = async (file: File | null) => {
    setExifStatus('');
    if (!file) return;
    const found = await readJpegExifDate(file);
    if (found) {
      setMediaDraft((prev) => ({ ...prev, originalDate: found, datePrecision: 'exact' }));
      setExifStatus(`Detected EXIF date: ${found}`);
    } else {
      setExifStatus('No EXIF date found in this file. Leave blank if unknown or enter an approximate date.');
    }
  };

  const toggleConversationPreview = async (convId: string) => {
    if (previewConvId === convId) {
      setPreviewConvId(null);
      setPreviewMessages([]);
      return;
    }
    setPreviewConvId(convId);
    setLoadingPreview(true);
    setErrorMsg('');
    try {
      const rows = await loadConversationMessages(convId);
      setPreviewMessages(rows);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to preview conversation messages.');
    } finally {
      setLoadingPreview(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#D8D1C6] pb-4">
        {SUB_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 text-xs whitespace-nowrap cursor-pointer ${
              subTab === t.id
                ? 'bg-[#232323] text-[#F5F1E9]'
                : 'border border-[#D8D1C6] text-[#5E584F] hover:border-[#232323]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="border border-[#617565] bg-[#E8EFE9] px-4 py-3 text-xs text-[#2F4533]">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="border border-[#A44835] bg-[#F7E8E4] px-4 py-3 text-xs text-[#7D2614]">
          {errorMsg}
        </div>
      )}
      {loading && <p className="text-xs text-[#5E584F]">Loading extended archive collections...</p>}

      {/* Chat Importers */}
      {subTab === 'importers' && data && (
        <div className="space-y-8">
          <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-4 max-w-3xl">
            <div className="space-y-1">
              <h2 className="font-serif text-2xl">Import Messenger JSON or WhatsApp TXT</h2>
              <p className="text-xs text-[#5E584F] leading-relaxed">
                Parses authorized chat exports directly in your browser. New imports default to private until you review and publish them. Original text and timestamps are preserved verbatim.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs text-[#5E584F] space-y-1">
                <span>Export platform</span>
                <select
                  value={importPlatform}
                  onChange={(e) => setImportPlatform(e.target.value as ChatPlatform)}
                  className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
                >
                  <option value="messenger">Facebook Messenger (.json)</option>
                  <option value="whatsapp">WhatsApp (.txt)</option>
                  <option value="viber">Viber (.txt)</option>
                  <option value="instagram">Instagram DM (.json)</option>
                  <option value="sms">SMS export (.txt)</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="text-xs text-[#5E584F] space-y-1">
                <span>Collection group</span>
                <select
                  value={importGroupType}
                  onChange={(e) =>
                    setImportGroupType(e.target.value as ArchivedConversation['groupType'])
                  }
                  className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
                >
                  <option value="personal">Personal</option>
                  <option value="private">Private</option>
                  <option value="group">Group</option>
                  <option value="school">School friends</option>
                  <option value="college">College friends</option>
                  <option value="planning">Shared planning</option>
                </select>
              </label>
            </div>
            <label className="flex items-center gap-2 border border-dashed border-[#B8B3AA] bg-[#F5F1E9] px-4 py-4 text-xs text-[#4A4640] cursor-pointer">
              <FileUp className="w-4 h-4 text-[#617565]" />
              <span>{sourceFilename || 'Choose Messenger message_1.json or WhatsApp .txt export'}</span>
              <input
                type="file"
                accept=".json,.txt"
                className="sr-only"
                onChange={(e) => handleChatFile(e.target.files?.[0] || null)}
              />
            </label>
            <textarea
              rows={2}
              placeholder="Context note (optional, e.g. College study group chat)"
              value={importDesc}
              onChange={(e) => setImportDesc(e.target.value)}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <div className="flex flex-wrap gap-5 text-xs text-[#4A4640]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={importIsPrivate}
                  onChange={(e) => setImportIsPrivate(e.target.checked)}
                />
                Keep in private layer (recommended until reviewed)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={importApprove}
                  onChange={(e) => setImportApprove(e.target.checked)}
                />
                Mark approved
              </label>
            </div>

            {parsedPreview && (
              <div className="border border-[#617565] bg-[#EAEFE9] p-4 space-y-2 text-xs">
                <div className="font-serif text-xl text-[#232323]">{parsedPreview.title}</div>
                <div className="text-[#2F4533] tabular-nums">
                  {parsedPreview.messages.length} parsed messages · Participants:{' '}
                  {parsedPreview.participants.join(', ') || 'Unknown'} · Range:{' '}
                  {parsedPreview.dateStart || 'unknown'} – {parsedPreview.dateEnd || 'unknown'}
                </div>
                {parsedPreview.messages.length > 200 && (
                  <p className="text-[#5E584F]">
                    First 200 messages will be stored in Firestore; retain the full original export in your offline archive backup.
                  </p>
                )}
                <button
                  type="button"
                  disabled={importing}
                  onClick={async () => {
                    setImporting(true);
                    try {
                      const res = await importParsedConversation(parsedPreview, {
                        platform: importPlatform,
                        groupType: importGroupType,
                        sourceFilename,
                        byteSize: sourceByteSize,
                        description: importDesc,
                        isPrivate: importIsPrivate,
                        approveImmediately: importApprove,
                      });
                      setParsedPreview(null);
                      setSourceFilename('');
                      setImportDesc('');
                      await refresh();
                      flash(
                        `Imported ${res.importedCount} messages (${importIsPrivate ? 'private layer' : 'public-eligible'}) and logged source metadata.`,
                      );
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
                    } finally {
                      setImporting(false);
                    }
                  }}
                  className="px-5 py-2 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer disabled:opacity-50"
                >
                  {importing ? 'Importing...' : 'Save conversation to archive'}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-2xl">
                  Archived conversations ({data.conversations.length})
                </h3>
                <p className="text-xs text-[#6E5B4A] mt-0.5">
                  Only threads marked <span className="font-medium text-[#232323]">approved</span> and <span className="font-medium text-[#232323]">public</span> appear on the Conversations & Messages page.
                </p>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('conversations')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#232323] text-xs hover:bg-[#EAE2D4] cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> Open Conversations page
                </button>
              )}
            </div>

            <div className="divide-y divide-[#DDD6C9] border border-[#D8D1C6] bg-[#FAF7F2]">
              {data.conversations.length === 0 ? (
                <p className="p-6 text-xs text-[#635D54]">No conversations imported yet.</p>
              ) : (
                data.conversations.map((c) => {
                  const isLive = c.status === 'approved' && !c.isPrivate;
                  const isExpanded = previewConvId === c.id;
                  return (
                    <div key={c.id} className="p-4 md:p-5 space-y-3">
                      <div className="flex flex-col gap-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <div className="font-serif text-xl text-[#232323]">{c.title}</div>
                            <div className="text-xs text-[#6E5B4A] tabular-nums">
                              {c.platform} · {c.groupType} · {c.messageCount} msgs ·{' '}
                              {c.dateStart || 'undated'} · {c.status} ·{' '}
                              {c.isPrivate ? 'Private' : 'Public'}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] uppercase tracking-[0.08em] ${
                              isLive ? 'text-[#2F4533]' : 'text-[#8B7460]'
                            }`}
                          >
                            {isLive ? 'Live on page' : 'Hidden from public'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (editingConvId === c.id) {
                                setEditingConvId(null);
                              } else {
                                setEditingConvId(c.id);
                                setConvDraft({
                                  platform: c.platform,
                                  title: c.title || '',
                                  groupType: c.groupType,
                                  participants: (c.participants || []).join(', '),
                                  sourceLabel: c.sourceLabel || '',
                                  dateStart: c.dateStart || '',
                                  dateEnd: c.dateEnd || '',
                                  description: c.description || '',
                                  isPrivate: Boolean(c.isPrivate),
                                  status: c.status,
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#8B7460] text-xs text-[#232323] hover:bg-[#EFE9DD] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            {editingConvId === c.id ? 'Close editor' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleConversationPreview(c.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#B8B3AA] text-xs hover:border-[#232323] cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            {isExpanded ? 'Hide messages' : 'Preview messages'}
                          </button>
                          {!isLive ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateArchiveVisibility('conversations', c.id, {
                                  status: 'approved',
                                  isPrivate: false,
                                });
                                await refresh();
                                flash(`"${c.title}" is now approved and live on the Conversations page.`);
                              }}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-[#445648] text-[#F5F1E9] text-xs hover:bg-[#354639] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Approve & Publish
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateArchiveVisibility('conversations', c.id, {
                                  isPrivate: true,
                                });
                                await refresh();
                                flash(`"${c.title}" moved back to the private layer.`);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#B8B3AA] text-xs hover:border-[#232323] cursor-pointer"
                            >
                              <EyeOff className="w-3.5 h-3.5" /> Move to private
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteArchiveItem('conversations', c.id);
                              if (previewConvId === c.id) {
                                setPreviewConvId(null);
                                setPreviewMessages([]);
                              }
                              if (editingConvId === c.id) setEditingConvId(null);
                              await refresh();
                              flash('Conversation removed.');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer ml-auto"
                            aria-label="Delete conversation"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      </div>

                      {editingConvId === c.id && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (savingConv) return;
                            setSavingConv(true);
                            setErrorMsg('');
                            try {
                              await updateConversationMeta(c.id, {
                                ...convDraft,
                                participants: convDraft.participants
                                  .split(',')
                                  .map((p) => p.trim())
                                  .filter(Boolean),
                              });
                              setEditingConvId(null);
                              await refresh();
                              flash('Conversation details updated.');
                            } catch (err) {
                              setErrorMsg(
                                err instanceof Error ? err.message : 'Could not update conversation.',
                              );
                            } finally {
                              setSavingConv(false);
                            }
                          }}
                          className="border border-[#D8D1C6] bg-[#F5F1E9] p-4 space-y-3"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <input
                              required
                              placeholder="Conversation title *"
                              value={convDraft.title}
                              onChange={(e) => setConvDraft({ ...convDraft, title: e.target.value })}
                              className="sm:col-span-2 bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                            />
                            <select
                              value={convDraft.platform}
                              onChange={(e) =>
                                setConvDraft({ ...convDraft, platform: e.target.value as ChatPlatform })
                              }
                              className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                            >
                              <option value="messenger">Facebook Messenger</option>
                              <option value="whatsapp">WhatsApp</option>
                              <option value="viber">Viber</option>
                              <option value="instagram">Instagram DM</option>
                              <option value="sms">SMS</option>
                              <option value="other">Other</option>
                            </select>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <select
                              value={convDraft.groupType}
                              onChange={(e) =>
                                setConvDraft({
                                  ...convDraft,
                                  groupType: e.target.value as ArchivedConversation['groupType'],
                                })
                              }
                              className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                            >
                              <option value="personal">Personal</option>
                              <option value="private">Private</option>
                              <option value="group">Group</option>
                              <option value="school">School friends</option>
                              <option value="college">College friends</option>
                              <option value="planning">Shared planning</option>
                            </select>
                            <input
                              placeholder="Start date"
                              value={convDraft.dateStart}
                              onChange={(e) => setConvDraft({ ...convDraft, dateStart: e.target.value })}
                              className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                            />
                            <input
                              placeholder="End date"
                              value={convDraft.dateEnd}
                              onChange={(e) => setConvDraft({ ...convDraft, dateEnd: e.target.value })}
                              className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                              placeholder="Participants (comma-separated)"
                              value={convDraft.participants}
                              onChange={(e) =>
                                setConvDraft({ ...convDraft, participants: e.target.value })
                              }
                              className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                            />
                            <input
                              placeholder="Source label"
                              value={convDraft.sourceLabel}
                              onChange={(e) =>
                                setConvDraft({ ...convDraft, sourceLabel: e.target.value })
                              }
                              className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                            />
                          </div>
                          <textarea
                            rows={2}
                            placeholder="Description / context"
                            value={convDraft.description}
                            onChange={(e) =>
                              setConvDraft({ ...convDraft, description: e.target.value })
                            }
                            className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                          />
                          <div className="flex flex-wrap items-center gap-4 text-xs">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={convDraft.isPrivate}
                                onChange={(e) =>
                                  setConvDraft({ ...convDraft, isPrivate: e.target.checked })
                                }
                              />
                              Private layer
                            </label>
                            <select
                              value={convDraft.status}
                              onChange={(e) =>
                                setConvDraft({
                                  ...convDraft,
                                  status: e.target.value as ModerationStatus,
                                })
                              }
                              className="bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs"
                            >
                              <option value="pending">Pending</option>
                              <option value="approved">Approved</option>
                              <option value="rejected">Rejected</option>
                            </select>
                            <div className="flex items-center gap-2 ml-auto">
                              <button
                                type="button"
                                onClick={() => setEditingConvId(null)}
                                className="px-3 py-1.5 border border-[#B8B3AA] text-xs cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={savingConv}
                                className="px-4 py-1.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer disabled:opacity-50"
                              >
                                {savingConv ? 'Saving...' : 'Save changes'}
                              </button>
                            </div>
                          </div>
                        </form>
                      )}

                      {isExpanded && (
                        <div className="border-t border-[#E4DDD1] pt-3 space-y-2 max-h-96 overflow-y-auto">
                          {loadingPreview ? (
                            <p className="text-xs text-[#6E5B4A]">Loading saved messages...</p>
                          ) : previewMessages.length === 0 ? (
                            <p className="text-xs text-[#6E5B4A] italic">No messages stored in this thread.</p>
                          ) : (
                            previewMessages.map((msg) => (
                              <div
                                key={msg.id}
                                className="p-3 bg-[#F5F1E9] border border-[#E4DDD1] text-xs space-y-2"
                              >
                                {editingMsgId === msg.id ? (
                                  <form
                                    onSubmit={async (e) => {
                                      e.preventDefault();
                                      if (savingMsg) return;
                                      setSavingMsg(true);
                                      setErrorMsg('');
                                      try {
                                        await updateConversationMessage(c.id, msg.id, msgDraft);
                                        setPreviewMessages((prev) =>
                                          prev.map((row) =>
                                            row.id === msg.id
                                              ? {
                                                  ...row,
                                                  senderName: msgDraft.senderName.trim(),
                                                  text: msgDraft.text,
                                                  timestampLabel: msgDraft.timestampLabel.trim(),
                                                  reactionLabel: msgDraft.reactionLabel.trim(),
                                                }
                                              : row,
                                          ),
                                        );
                                        setEditingMsgId(null);
                                        flash('Message updated.');
                                      } catch (err) {
                                        setErrorMsg(
                                          err instanceof Error
                                            ? err.message
                                            : 'Could not update message.',
                                        );
                                      } finally {
                                        setSavingMsg(false);
                                      }
                                    }}
                                    className="space-y-2"
                                  >
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                      <input
                                        required
                                        placeholder="Sender *"
                                        value={msgDraft.senderName}
                                        onChange={(e) =>
                                          setMsgDraft({ ...msgDraft, senderName: e.target.value })
                                        }
                                        className="bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs"
                                      />
                                      <input
                                        placeholder="Timestamp label"
                                        value={msgDraft.timestampLabel}
                                        onChange={(e) =>
                                          setMsgDraft({
                                            ...msgDraft,
                                            timestampLabel: e.target.value,
                                          })
                                        }
                                        className="bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs"
                                      />
                                      <input
                                        placeholder="Reaction (optional)"
                                        value={msgDraft.reactionLabel}
                                        onChange={(e) =>
                                          setMsgDraft({ ...msgDraft, reactionLabel: e.target.value })
                                        }
                                        className="bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs"
                                      />
                                    </div>
                                    <textarea
                                      rows={2}
                                      value={msgDraft.text}
                                      onChange={(e) =>
                                        setMsgDraft({ ...msgDraft, text: e.target.value })
                                      }
                                      className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs"
                                    />
                                    <div className="flex items-center justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setEditingMsgId(null)}
                                        className="px-2.5 py-1 border border-[#B8B3AA] text-xs cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="submit"
                                        disabled={savingMsg}
                                        className="px-3 py-1 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer disabled:opacity-50"
                                      >
                                        {savingMsg ? 'Saving...' : 'Save'}
                                      </button>
                                    </div>
                                  </form>
                                ) : (
                                  <>
                                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                                      <span className="font-medium text-[#232323]">{msg.senderName}</span>
                                      <div className="flex items-center gap-2">
                                        <span className="text-[#8B7460] tabular-nums">
                                          {msg.timestampLabel || 'Timestamp unavailable'}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingMsgId(msg.id);
                                            setMsgDraft({
                                              senderName: msg.senderName || '',
                                              text: msg.text || '',
                                              timestampLabel: msg.timestampLabel || '',
                                              reactionLabel: msg.reactionLabel || '',
                                            });
                                          }}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#C9C1B4] text-[11px] text-[#4A4640] hover:border-[#232323] cursor-pointer"
                                        >
                                          <Pencil className="w-3 h-3" /> Edit
                                        </button>
                                      </div>
                                    </div>
                                    <p className="text-[#38342E] whitespace-pre-line">{msg.text}</p>
                                  </>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Media Library */}
      {subTab === 'media' && data && (
        <div className="space-y-8">
          <form
            ref={mediaFormRef}
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingMedia) return;
              setSavingMedia(true);
              setErrorMsg('');
              try {
                const payload = {
                  ...mediaDraft,
                  peopleTags: mediaDraft.peopleTags
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                };
                if (editingMediaId) {
                  await updateMediaItem(editingMediaId, payload);
                  resetMediaDraft();
                  await refresh();
                  flash('Media item updated.');
                } else {
                  await saveMediaItem(payload);
                  setMediaDraft({
                    ...mediaDraft,
                    title: '',
                    caption: '',
                    originalDate: '',
                    locationName: '',
                    peopleTags: '',
                    mediaUrl: '',
                  });
                  setExifStatus('');
                  await refresh();
                  flash('Media item saved.');
                }
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Could not save media item.');
              } finally {
                setSavingMedia(false);
              }
            }}
            className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3 max-w-3xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl">
                {editingMediaId ? 'Edit photograph or video' : 'Add photograph or video'}
              </h2>
              {editingMediaId && (
                <button
                  type="button"
                  onClick={resetMediaDraft}
                  className="px-3 py-1 border border-[#B8B3AA] text-xs text-[#5E584F] hover:border-[#232323] cursor-pointer"
                >
                  Cancel editing
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={mediaDraft.mediaType}
                onChange={(e) =>
                  setMediaDraft({ ...mediaDraft, mediaType: e.target.value as 'photo' | 'video' })
                }
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              >
                <option value="photo">Photograph</option>
                <option value="video">Video</option>
              </select>
              <input
                placeholder="Album name"
                value={mediaDraft.album}
                onChange={(e) => setMediaDraft({ ...mediaDraft, album: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
              <input
                placeholder="Source (e.g. Phone, Messenger)"
                value={mediaDraft.source}
                onChange={(e) => setMediaDraft({ ...mediaDraft, source: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
            </div>
            <input
              required
              placeholder="Title *"
              value={mediaDraft.title}
              onChange={(e) => setMediaDraft({ ...mediaDraft, title: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm"
            />
            <MediaInput
              label={mediaDraft.mediaType === 'video' ? 'Video file or link' : 'Photograph file or link'}
              value={mediaDraft.mediaUrl}
              onChange={(mediaUrl) => setMediaDraft({ ...mediaDraft, mediaUrl })}
              kind={mediaDraft.mediaType === 'video' ? 'video' : 'image'}
              folder="media-library"
              onFileSelected={(file) => {
                if (file.type.includes('jpeg') || file.type.includes('jpg')) {
                  handleExifFile(file);
                }
              }}
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                placeholder="Original date (YYYY-MM-DD)"
                value={mediaDraft.originalDate}
                onChange={(e) => setMediaDraft({ ...mediaDraft, originalDate: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs tabular-nums"
              />
              <select
                value={mediaDraft.datePrecision}
                onChange={(e) =>
                  setMediaDraft({ ...mediaDraft, datePrecision: e.target.value as DatePrecision })
                }
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              >
                <option value="exact">Exact date</option>
                <option value="approximate">Approximate</option>
                <option value="unknown">Unknown</option>
              </select>
              <label className="flex items-center justify-center border border-dashed border-[#B8B3AA] px-3 py-2 text-[11px] text-[#5E584F] cursor-pointer">
                Read JPEG EXIF date
                <input
                  type="file"
                  accept="image/jpeg"
                  className="sr-only"
                  onChange={(e) => handleExifFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
            {exifStatus && <p className="text-[11px] text-[#445648]">{exifStatus}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                placeholder="Location (optional, no private addresses)"
                value={mediaDraft.locationName}
                onChange={(e) => setMediaDraft({ ...mediaDraft, locationName: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
              <input
                placeholder="Tagged people (comma-separated)"
                value={mediaDraft.peopleTags}
                onChange={(e) => setMediaDraft({ ...mediaDraft, peopleTags: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Caption or story behind this moment"
              value={mediaDraft.caption}
              onChange={(e) => setMediaDraft({ ...mediaDraft, caption: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap gap-5 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mediaDraft.isFeatured}
                  onChange={(e) => setMediaDraft({ ...mediaDraft, isFeatured: e.target.checked })}
                />
                Featured
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mediaDraft.isSharedFromChat}
                  onChange={(e) =>
                    setMediaDraft({ ...mediaDraft, isSharedFromChat: e.target.checked })
                  }
                />
                Shared in chat
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mediaDraft.isPrivate}
                  onChange={(e) => setMediaDraft({ ...mediaDraft, isPrivate: e.target.checked })}
                />
                Private layer
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <SubmitButton
                label={
                  savingMedia
                    ? 'Saving...'
                    : editingMediaId
                      ? 'Save changes'
                      : 'Save media item'
                }
                disabled={savingMedia}
              />
              {editingMediaId && (
                <button
                  type="button"
                  onClick={resetMediaDraft}
                  className="px-4 py-2.5 border border-[#B8B3AA] text-xs text-[#4A4640] hover:border-[#232323] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <VisibilityList
            title="Photographs & Videos"
            rows={data.mediaItems.map((m) => ({
              id: m.id,
              title: m.title,
              meta: `${m.mediaType} · ${m.album} · ${m.originalDate || 'Date unknown'}`,
              status: m.status,
              isPrivate: m.isPrivate,
              thumbUrl: m.mediaType === 'photo' ? m.mediaUrl : undefined,
            }))}
            onEdit={(id) => {
              const target = data.mediaItems.find((item) => item.id === id);
              if (!target) return;
              setEditingMediaId(target.id);
              setMediaDraft({
                mediaType: target.mediaType,
                album: target.album || 'Everyday moments',
                source: target.source || '',
                title: target.title || '',
                caption: target.caption || '',
                originalDate: target.originalDate || '',
                datePrecision: target.datePrecision || 'exact',
                locationName: target.locationName || '',
                peopleTags: (target.peopleTags || []).join(', '),
                mediaUrl: target.mediaUrl || '',
                isFeatured: Boolean(target.isFeatured),
                isSharedFromChat: Boolean(target.isSharedFromChat),
                isPrivate: Boolean(target.isPrivate),
                status: target.status,
              });
              setExifStatus('');
              mediaFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            onToggle={async (id, updates) => {
              await updateArchiveVisibility('mediaItems', id, updates);
              await refresh();
            }}
            onDelete={async (id) => {
              await deleteArchiveItem('mediaItems', id);
              if (editingMediaId === id) resetMediaDraft();
              await refresh();
            }}
          />
        </div>
      )}

      {/* Social Media */}
      {subTab === 'social' && data && (
        <div className="space-y-8">
          <form
            ref={socialFormRef}
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingSocial) return;
              setSavingSocial(true);
              setErrorMsg('');
              try {
                if (editingSocialId) {
                  await updateSocialPost(editingSocialId, socialDraft);
                  resetSocialDraft();
                  await refresh();
                  flash('Social post updated.');
                } else {
                  await saveSocialPost(socialDraft);
                  setSocialDraft({
                    ...socialDraft,
                    title: '',
                    originalUrl: '',
                    publicationDate: '',
                    caption: '',
                    mediaUrl: '',
                    commentsContext: '',
                  });
                  await refresh();
                  flash('Social post saved.');
                }
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Could not save social post.');
              } finally {
                setSavingSocial(false);
              }
            }}
            className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3 max-w-3xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl">
                {editingSocialId
                  ? 'Edit archived social media post'
                  : 'Add archived social media post'}
              </h2>
              {editingSocialId && (
                <button
                  type="button"
                  onClick={resetSocialDraft}
                  className="px-3 py-1 border border-[#B8B3AA] text-xs text-[#5E584F] hover:border-[#232323] cursor-pointer"
                >
                  Cancel editing
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={socialDraft.platform}
                onChange={(e) =>
                  setSocialDraft({ ...socialDraft, platform: e.target.value as SocialPlatform })
                }
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              >
                <option value="facebook">Facebook</option>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="youtube">YouTube</option>
                <option value="other">Other</option>
              </select>
              <input
                placeholder="Date (YYYY-MM-DD)"
                value={socialDraft.publicationDate}
                onChange={(e) =>
                  setSocialDraft({ ...socialDraft, publicationDate: e.target.value })
                }
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs tabular-nums"
              />
              <select
                value={socialDraft.datePrecision}
                onChange={(e) =>
                  setSocialDraft({
                    ...socialDraft,
                    datePrecision: e.target.value as DatePrecision,
                  })
                }
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              >
                <option value="exact">Exact date</option>
                <option value="approximate">Approximate</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>
            <input
              placeholder="Source label"
              value={socialDraft.sourceLabel}
              onChange={(e) => setSocialDraft({ ...socialDraft, sourceLabel: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Title *"
              value={socialDraft.title}
              onChange={(e) => setSocialDraft({ ...socialDraft, title: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm"
            />
            <input
              placeholder="Original URL (https://)"
              value={socialDraft.originalUrl}
              onChange={(e) => setSocialDraft({ ...socialDraft, originalUrl: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <MediaInput
              label="Archived image or video (optional)"
              value={socialDraft.mediaUrl}
              onChange={(mediaUrl) => setSocialDraft({ ...socialDraft, mediaUrl })}
              kind="any"
              folder="social"
            />
            <textarea
              rows={2}
              placeholder="Original caption"
              value={socialDraft.caption}
              onChange={(e) => setSocialDraft({ ...socialDraft, caption: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm"
            />
            <input
              placeholder="Comments context (optional)"
              value={socialDraft.commentsContext}
              onChange={(e) =>
                setSocialDraft({ ...socialDraft, commentsContext: e.target.value })
              }
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={socialDraft.isPrivate}
                onChange={(e) => setSocialDraft({ ...socialDraft, isPrivate: e.target.checked })}
              />
              Private layer
            </label>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <SubmitButton
                label={
                  savingSocial
                    ? 'Saving...'
                    : editingSocialId
                      ? 'Save changes'
                      : 'Save social post'
                }
                disabled={savingSocial}
              />
              {editingSocialId && (
                <button
                  type="button"
                  onClick={resetSocialDraft}
                  className="px-4 py-2.5 border border-[#B8B3AA] text-xs text-[#4A4640] hover:border-[#232323] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <VisibilityList
            title="Social Media Archive"
            rows={data.socialPosts.map((p) => ({
              id: p.id,
              title: p.title,
              meta: `${p.platform} · ${p.publicationDate || 'Date unknown'}`,
              status: p.status,
              isPrivate: p.isPrivate,
              thumbUrl: p.mediaUrl || undefined,
            }))}
            onEdit={(id) => {
              const target = data.socialPosts.find((item) => item.id === id);
              if (!target) return;
              setEditingSocialId(target.id);
              setSocialDraft({
                platform: target.platform,
                title: target.title || '',
                originalUrl: target.originalUrl || '',
                publicationDate: target.publicationDate || '',
                datePrecision: target.datePrecision || 'exact',
                caption: target.caption || '',
                mediaUrl: target.mediaUrl || '',
                commentsContext: target.commentsContext || '',
                sourceLabel: target.sourceLabel || '',
                isPrivate: Boolean(target.isPrivate),
                status: target.status,
              });
              socialFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            onToggle={async (id, updates) => {
              await updateArchiveVisibility('socialPosts', id, updates);
              await refresh();
            }}
            onDelete={async (id) => {
              await deleteArchiveItem('socialPosts', id);
              if (editingSocialId === id) resetSocialDraft();
              await refresh();
            }}
          />
        </div>
      )}

      {/* Shared Links */}
      {subTab === 'links' && data && (
        <div className="space-y-8">
          <form
            ref={linkFormRef}
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingLink) return;
              setSavingLink(true);
              setErrorMsg('');
              try {
                if (editingLinkId) {
                  await updateSharedLink(editingLinkId, linkDraft);
                  resetLinkDraft();
                  await refresh();
                  flash('Shared link updated.');
                } else {
                  await saveSharedLink(linkDraft);
                  setLinkDraft({
                    ...linkDraft,
                    url: '',
                    title: '',
                    previewUrl: '',
                    sharedDate: '',
                    sharedBy: '',
                    conversationRef: '',
                    description: '',
                  });
                  await refresh();
                  flash('Shared link saved.');
                }
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Could not save shared link.');
              } finally {
                setSavingLink(false);
              }
            }}
            className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3 max-w-3xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl">
                {editingLinkId
                  ? 'Edit shared link / digital footprint'
                  : 'Add shared link / digital footprint'}
              </h2>
              {editingLinkId && (
                <button
                  type="button"
                  onClick={resetLinkDraft}
                  className="px-3 py-1 border border-[#B8B3AA] text-xs text-[#5E584F] hover:border-[#232323] cursor-pointer"
                >
                  Cancel editing
                </button>
              )}
            </div>
            <input
              required
              placeholder="Original https:// URL *"
              value={linkDraft.url}
              onChange={(e) => setLinkDraft({ ...linkDraft, url: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Title *"
                value={linkDraft.title}
                onChange={(e) => setLinkDraft({ ...linkDraft, title: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm"
              />
              <input
                placeholder="Platform / Website"
                value={linkDraft.platform}
                onChange={(e) => setLinkDraft({ ...linkDraft, platform: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
              <input
                placeholder="Shared date (YYYY-MM-DD)"
                value={linkDraft.sharedDate}
                onChange={(e) => setLinkDraft({ ...linkDraft, sharedDate: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
              <select
                value={linkDraft.availability}
                onChange={(e) =>
                  setLinkDraft({ ...linkDraft, availability: e.target.value as LinkAvailability })
                }
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              >
                <option value="live">Available online</option>
                <option value="unavailable">No longer online</option>
                <option value="archived_copy">Archived reference</option>
              </select>
              <input
                placeholder="Shared by"
                value={linkDraft.sharedBy}
                onChange={(e) => setLinkDraft({ ...linkDraft, sharedBy: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
              <input
                placeholder="Conversation reference"
                value={linkDraft.conversationRef}
                onChange={(e) => setLinkDraft({ ...linkDraft, conversationRef: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
            </div>
            <MediaInput
              label="Preview / thumbnail image (optional)"
              value={linkDraft.previewUrl}
              onChange={(previewUrl) => setLinkDraft({ ...linkDraft, previewUrl })}
              kind="image"
              folder="shared-links"
              placeholder="https://..."
            />
            <textarea
              rows={2}
              placeholder="Why this link was saved"
              value={linkDraft.description}
              onChange={(e) => setLinkDraft({ ...linkDraft, description: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={linkDraft.isPrivate}
                onChange={(e) => setLinkDraft({ ...linkDraft, isPrivate: e.target.checked })}
              />
              Private layer
            </label>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <SubmitButton
                label={savingLink ? 'Saving...' : editingLinkId ? 'Save changes' : 'Save link'}
                disabled={savingLink}
              />
              {editingLinkId && (
                <button
                  type="button"
                  onClick={resetLinkDraft}
                  className="px-4 py-2.5 border border-[#B8B3AA] text-xs text-[#4A4640] hover:border-[#232323] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <VisibilityList
            title="Shared Links"
            rows={data.sharedLinks.map((l) => ({
              id: l.id,
              title: l.title,
              meta: `${l.platform} · ${l.availability} · ${l.sharedDate || 'undated'}`,
              status: l.status,
              isPrivate: l.isPrivate,
              thumbUrl: l.previewUrl || undefined,
            }))}
            onEdit={(id) => {
              const target = data.sharedLinks.find((item) => item.id === id);
              if (!target) return;
              setEditingLinkId(target.id);
              setLinkDraft({
                url: target.url || '',
                platform: target.platform || 'Web',
                title: target.title || '',
                previewUrl: target.previewUrl || '',
                sharedDate: target.sharedDate || '',
                datePrecision: target.datePrecision || 'exact',
                sharedBy: target.sharedBy || '',
                conversationRef: target.conversationRef || '',
                description: target.description || '',
                availability: target.availability || 'live',
                isPrivate: Boolean(target.isPrivate),
                status: target.status,
              });
              linkFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            onToggle={async (id, updates) => {
              await updateArchiveVisibility('sharedLinks', id, updates);
              await refresh();
            }}
            onDelete={async (id) => {
              await deleteArchiveItem('sharedLinks', id);
              if (editingLinkId === id) resetLinkDraft();
              await refresh();
            }}
          />
        </div>
      )}

      {/* Music & Entertainment */}
      {subTab === 'favorites' && data && (() => {
        const pendingDraftIds = data.favorites
          .filter((f) => f.status === 'pending' && f.isPrivate)
          .map((f) => f.id);
        const missingThumbCount = data.favorites.filter(
          (f) => !f.relatedMediaUrl?.trim(),
        ).length;
        const searchLower = favSearch.trim().toLowerCase();
        const filteredFavorites = data.favorites.filter((f) => {
          if (favFilter === 'song' && f.kind !== 'song') return false;
          if (favFilter === 'movie' && f.kind !== 'movie') return false;
          if (favFilter === 'show' && f.kind !== 'show') return false;
          if (favFilter === 'other' && ['song', 'movie', 'show'].includes(f.kind)) return false;
          if (favFilter === 'pending' && !(f.status === 'pending' && f.isPrivate)) return false;
          if (favFilter === 'live' && !(f.status === 'approved' && !f.isPrivate)) return false;
          if (searchLower) {
            const hay = `${f.title} ${f.creator} ${f.kind}`.toLowerCase();
            if (!hay.includes(searchLower)) return false;
          }
          return true;
        });

        return (
        <div className="space-y-8">
          <div className="border border-[#D8D1C6] bg-[#EFE9DE] p-5 space-y-3 max-w-3xl">
            <div className="space-y-1">
              <h2 className="font-serif text-xl text-[#232323]">
                Quick starter titles (20 songs, 20 movies, 20 shows)
              </h2>
              <p className="text-xs text-[#5E584F] leading-relaxed">
                Load famous titles with their artists, directors, or creators as private drafts. Visitors never see them until you click <span className="font-medium text-[#232323]">Approve & Publish</span>—keep what fits, edit memories, or remove the rest.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={seedingFav}
                onClick={() =>
                  seedFavorites(
                    ALL_MEDIA_SUGGESTIONS,
                    'starter titles (20 songs, 20 movies, 20 shows)',
                    true,
                  )
                }
                className="px-3.5 py-1.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer disabled:opacity-50"
              >
                {seedingFav ? 'Adding...' : 'Add all 60 starters'}
              </button>
              <button
                type="button"
                disabled={seedingFav}
                onClick={() => seedFavorites(FAMOUS_SONGS, 'famous songs')}
                className="px-3 py-1.5 border border-[#8B7460] bg-[#FAF7F2] text-xs hover:bg-[#E7DFD2] cursor-pointer disabled:opacity-50"
              >
                +20 Songs
              </button>
              <button
                type="button"
                disabled={seedingFav}
                onClick={() => seedFavorites(FAMOUS_MOVIES, 'famous movies')}
                className="px-3 py-1.5 border border-[#8B7460] bg-[#FAF7F2] text-xs hover:bg-[#E7DFD2] cursor-pointer disabled:opacity-50"
              >
                +20 Movies
              </button>
              <button
                type="button"
                disabled={seedingFav}
                onClick={() => seedFavorites(FAMOUS_SHOWS, 'famous shows')}
                className="px-3 py-1.5 border border-[#8B7460] bg-[#FAF7F2] text-xs hover:bg-[#E7DFD2] cursor-pointer disabled:opacity-50"
              >
                +20 Shows
              </button>
              {missingThumbCount > 0 && (
                <button
                  type="button"
                  disabled={seedingFav}
                  onClick={() => fillMissingThumbnails(true)}
                  className="px-3 py-1.5 border border-[#617565] bg-[#EFF4F0] text-xs text-[#2B4330] hover:bg-[#E1ECE3] cursor-pointer disabled:opacity-50"
                >
                  {seedingFav ? 'Updating...' : `Fill ${missingThumbCount} missing .jpg thumbnails`}
                </button>
              )}

              {pendingDraftIds.length > 0 && !confirmClearDrafts && (
                <button
                  type="button"
                  disabled={seedingFav}
                  onClick={() => setConfirmClearDrafts(true)}
                  className="px-3 py-1.5 border border-[#D8B4AB] bg-[#FAF7F2] text-xs text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer ml-auto"
                >
                  Remove {pendingDraftIds.length} unapproved drafts
                </button>
              )}
              {confirmClearDrafts && (
                <div className="inline-flex items-center gap-2 ml-auto text-xs">
                  <span className="text-[#7D2614]">Delete {pendingDraftIds.length} drafts?</span>
                  <button
                    type="button"
                    disabled={seedingFav}
                    onClick={async () => {
                      setSeedingFav(true);
                      try {
                        const removed = await batchDeleteFavorites(pendingDraftIds);
                        setConfirmClearDrafts(false);
                        await refresh();
                        flash(`Removed ${removed} unapproved starter drafts.`);
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'Could not remove drafts.',
                        );
                      } finally {
                        setSeedingFav(false);
                      }
                    }}
                    className="px-2.5 py-1 bg-[#7D2614] text-[#F5F1E9] cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearDrafts(false)}
                    className="px-2.5 py-1 border border-[#B8B3AA] bg-[#FAF7F2] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          <form
            ref={favFormRef}
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingFav) return;
              setSavingFav(true);
              setErrorMsg('');
              try {
                if (editingFavId) {
                  await updateFavoriteItem(editingFavId, favDraft);
                  resetFavDraft();
                  await refresh();
                  flash('Music & Entertainment entry updated.');
                } else {
                  await saveFavoriteItem(favDraft);
                  setFavDraft({
                    ...favDraft,
                    title: '',
                    creator: '',
                    sourceUrl: '',
                    associatedMemory: '',
                    reasonAdded: '',
                    relatedMediaUrl: '',
                  });
                  await refresh();
                  flash('Entry added to Music & Entertainment.');
                }
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Could not save entry.');
              } finally {
                setSavingFav(false);
              }
            }}
            className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3 max-w-3xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl">
                {editingFavId
                  ? 'Edit Music & Entertainment entry'
                  : 'Add favorite song, film, show, game, or sport'}
              </h2>
              {editingFavId && (
                <button
                  type="button"
                  onClick={resetFavDraft}
                  className="px-3 py-1 border border-[#B8B3AA] text-xs text-[#5E584F] hover:border-[#232323] cursor-pointer"
                >
                  Cancel editing
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={favDraft.kind}
                onChange={(e) => setFavDraft({ ...favDraft, kind: e.target.value as FavoriteKind })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              >
                <option value="song">Song</option>
                <option value="playlist">Playlist</option>
                <option value="artist">Artist</option>
                <option value="movie">Movie</option>
                <option value="show">Show</option>
                <option value="game">Game</option>
                <option value="sport">Sport</option>
                <option value="other">Other</option>
              </select>
              <input
                required
                placeholder="Title *"
                value={favDraft.title}
                onChange={(e) => setFavDraft({ ...favDraft, title: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
              <input
                placeholder="Artist / Creator"
                value={favDraft.creator}
                onChange={(e) => setFavDraft({ ...favDraft, creator: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
            </div>
            <input
              placeholder="Official external URL (https://)"
              value={favDraft.sourceUrl}
              onChange={(e) => setFavDraft({ ...favDraft, sourceUrl: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <MediaInput
              label="Related cover or memory image (optional)"
              value={favDraft.relatedMediaUrl}
              onChange={(relatedMediaUrl) => setFavDraft({ ...favDraft, relatedMediaUrl })}
              kind="image"
              folder="favorites"
            />
            <textarea
              rows={2}
              placeholder="Associated memory"
              value={favDraft.associatedMemory}
              onChange={(e) => setFavDraft({ ...favDraft, associatedMemory: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <input
              placeholder="Reason added"
              value={favDraft.reasonAdded}
              onChange={(e) => setFavDraft({ ...favDraft, reasonAdded: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={favDraft.isPrivate}
                onChange={(e) => setFavDraft({ ...favDraft, isPrivate: e.target.checked })}
              />
              Private layer
            </label>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <SubmitButton
                label={
                  savingFav
                    ? 'Saving...'
                    : editingFavId
                      ? 'Save changes'
                      : 'Save favorite'
                }
                disabled={savingFav}
              />
              {editingFavId && (
                <button
                  type="button"
                  onClick={resetFavDraft}
                  className="px-4 py-2.5 border border-[#B8B3AA] text-xs text-[#4A4640] hover:border-[#232323] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: `All (${data.favorites.length})` },
                  { id: 'song', label: 'Songs' },
                  { id: 'movie', label: 'Movies' },
                  { id: 'show', label: 'Shows' },
                  { id: 'other', label: 'Games / Other' },
                  { id: 'pending', label: `Private drafts (${pendingDraftIds.length})` },
                  { id: 'live', label: 'Live on page' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFavFilter(tab.id)}
                  className={`px-3 py-1 text-xs cursor-pointer ${
                    favFilter === tab.id
                      ? 'bg-[#232323] text-[#F5F1E9]'
                      : 'border border-[#D8D1C6] bg-[#FAF7F2] text-[#5E584F] hover:border-[#232323]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <input
                type="search"
                value={favSearch}
                onChange={(e) => setFavSearch(e.target.value)}
                placeholder="Filter by title or artist..."
                className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-1 text-xs min-w-[200px] sm:ml-auto"
              />
            </div>

            <VisibilityList
              title="Music & Entertainment"
              rows={filteredFavorites.map((f) => ({
                id: f.id,
                title: f.title,
                meta: `${f.kind} · ${f.creator || 'Creator unspecified'}`,
                status: f.status,
                isPrivate: f.isPrivate,
                thumbUrl: f.relatedMediaUrl || undefined,
              }))}
              onEdit={(id) => {
                const target = data.favorites.find((item) => item.id === id);
                if (!target) return;
                setEditingFavId(target.id);
                setFavDraft({
                  kind: target.kind,
                  title: target.title || '',
                  creator: target.creator || '',
                  sourceUrl: target.sourceUrl || '',
                  associatedMemory: target.associatedMemory || '',
                  reasonAdded: target.reasonAdded || '',
                  relatedMediaUrl: target.relatedMediaUrl || '',
                  isPrivate: Boolean(target.isPrivate),
                  status: target.status,
                });
                favFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              onToggle={async (id, updates) => {
                await updateArchiveVisibility('favorites', id, updates);
                await refresh();
              }}
              onDelete={async (id) => {
                await deleteArchiveItem('favorites', id);
                if (editingFavId === id) resetFavDraft();
                await refresh();
              }}
            />
          </div>
        </div>
        );
      })()}

      {/* Places */}
      {subTab === 'places' && data && (
        <div className="space-y-8">
          <form
            ref={placeFormRef}
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingPlace) return;
              setSavingPlace(true);
              setErrorMsg('');
              try {
                const payload = {
                  ...placeDraft,
                  relatedPeople: placeDraft.relatedPeople
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                };
                if (editingPlaceId) {
                  await updatePlaceMemory(editingPlaceId, payload);
                  resetPlaceDraft();
                  await refresh();
                  flash('Place updated.');
                } else {
                  await savePlaceMemory(payload);
                  setPlaceDraft({
                    ...placeDraft,
                    name: '',
                    visitDate: '',
                    description: '',
                    memoryNotes: '',
                    photoUrl: '',
                    mapsUrl: '',
                    relatedPeople: '',
                  });
                  await refresh();
                  flash('Place saved.');
                }
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Could not save place.');
              } finally {
                setSavingPlace(false);
              }
            }}
            className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3 max-w-3xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl">
                {editingPlaceId ? 'Edit meaningful place' : 'Add meaningful place'}
              </h2>
              {editingPlaceId && (
                <button
                  type="button"
                  onClick={resetPlaceDraft}
                  className="px-3 py-1 border border-[#B8B3AA] text-xs text-[#5E584F] hover:border-[#232323] cursor-pointer"
                >
                  Cancel editing
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#6E5B4A]">
              Privacy rule: use public landmarks, cities, or parks — never private residential addresses.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                placeholder="Place name *"
                value={placeDraft.name}
                onChange={(e) => setPlaceDraft({ ...placeDraft, name: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
              <input
                type="number"
                step="any"
                placeholder="Latitude"
                value={placeDraft.lat}
                onChange={(e) => setPlaceDraft({ ...placeDraft, lat: Number(e.target.value) })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs tabular-nums"
              />
              <input
                type="number"
                step="any"
                placeholder="Longitude"
                value={placeDraft.lng}
                onChange={(e) => setPlaceDraft({ ...placeDraft, lng: Number(e.target.value) })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                placeholder="Visit date"
                value={placeDraft.visitDate}
                onChange={(e) => setPlaceDraft({ ...placeDraft, visitDate: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
              <select
                value={placeDraft.datePrecision}
                onChange={(e) =>
                  setPlaceDraft({
                    ...placeDraft,
                    datePrecision: e.target.value as DatePrecision,
                  })
                }
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              >
                <option value="exact">Exact date</option>
                <option value="approximate">Approximate</option>
                <option value="unknown">Unknown</option>
              </select>
              <input
                placeholder="Related people (comma-separated)"
                value={placeDraft.relatedPeople}
                onChange={(e) => setPlaceDraft({ ...placeDraft, relatedPeople: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
            </div>
            <input
              placeholder="External Maps URL (https://)"
              value={placeDraft.mapsUrl}
              onChange={(e) => setPlaceDraft({ ...placeDraft, mapsUrl: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <MediaInput
              label="Place photograph (optional)"
              value={placeDraft.photoUrl}
              onChange={(photoUrl) => setPlaceDraft({ ...placeDraft, photoUrl })}
              kind="image"
              folder="places"
            />
            <textarea
              rows={2}
              placeholder="Description"
              value={placeDraft.description}
              onChange={(e) => setPlaceDraft({ ...placeDraft, description: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              placeholder="Memory notes (optional)"
              value={placeDraft.memoryNotes}
              onChange={(e) => setPlaceDraft({ ...placeDraft, memoryNotes: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={placeDraft.isPrivate}
                onChange={(e) => setPlaceDraft({ ...placeDraft, isPrivate: e.target.checked })}
              />
              Private layer
            </label>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <SubmitButton
                label={
                  savingPlace ? 'Saving...' : editingPlaceId ? 'Save changes' : 'Save place'
                }
                disabled={savingPlace}
              />
              {editingPlaceId && (
                <button
                  type="button"
                  onClick={resetPlaceDraft}
                  className="px-4 py-2.5 border border-[#B8B3AA] text-xs text-[#4A4640] hover:border-[#232323] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <VisibilityList
            title="Places & Experiences"
            rows={data.places.map((p) => ({
              id: p.id,
              title: p.name,
              meta: `${p.lat.toFixed(2)}, ${p.lng.toFixed(2)} · ${p.visitDate || 'Date unknown'}`,
              status: p.status,
              isPrivate: p.isPrivate,
              thumbUrl: p.photoUrl || undefined,
            }))}
            onEdit={(id) => {
              const target = data.places.find((item) => item.id === id);
              if (!target) return;
              setEditingPlaceId(target.id);
              setPlaceDraft({
                name: target.name || '',
                lat: target.lat ?? 0,
                lng: target.lng ?? 0,
                visitDate: target.visitDate || '',
                datePrecision: target.datePrecision || 'approximate',
                description: target.description || '',
                memoryNotes: target.memoryNotes || '',
                photoUrl: target.photoUrl || '',
                mapsUrl: target.mapsUrl || '',
                relatedPeople: (target.relatedPeople || []).join(', '),
                isPrivate: Boolean(target.isPrivate),
                status: target.status,
              });
              placeFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            onToggle={async (id, updates) => {
              await updateArchiveVisibility('places', id, updates);
              await refresh();
            }}
            onDelete={async (id) => {
              await deleteArchiveItem('places', id);
              if (editingPlaceId === id) resetPlaceDraft();
              await refresh();
            }}
          />
        </div>
      )}

      {/* Documents */}
      {subTab === 'documents' && data && (
        <div className="space-y-8">
          <form
            ref={docFormRef}
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingDoc) return;
              setSavingDoc(true);
              setErrorMsg('');
              try {
                const payload = {
                  ...docDraft,
                  relatedNote: composeDocumentRelatedNote(docDraft.relatedNote, docDriveAttachment),
                };
                if (editingDocId) {
                  await updatePersonalDocument(editingDocId, payload);
                  resetDocDraft();
                  await refresh();
                  flash('Document updated.');
                } else {
                  await savePersonalDocument(payload);
                  setDocDriveAttachment(null);
                  setDocDraft({
                    ...docDraft,
                    title: '',
                    description: '',
                    originalDate: '',
                    mediaUrl: '',
                    relatedNote: '',
                  });
                  await refresh();
                  flash('Document saved.');
                }
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Could not save document.');
              } finally {
                setSavingDoc(false);
              }
            }}
            className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3 max-w-3xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl">
                {editingDocId
                  ? 'Edit personal document or keepsake'
                  : 'Add personal document or keepsake'}
              </h2>
              {editingDocId && (
                <button
                  type="button"
                  onClick={resetDocDraft}
                  className="px-3 py-1 border border-[#B8B3AA] text-xs text-[#5E584F] hover:border-[#232323] cursor-pointer"
                >
                  Cancel editing
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={docDraft.collectionType}
                onChange={(e) =>
                  setDocDraft({
                    ...docDraft,
                    collectionType: e.target.value as DocumentCollectionType,
                  })
                }
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              >
                <option value="education">Education</option>
                <option value="writing">Writing & Notes</option>
                <option value="achievement">Achievement</option>
                <option value="travel">Travel & Tickets</option>
                <option value="object">Keepsake / Object</option>
              </select>
              <input
                placeholder="Original date (optional)"
                value={docDraft.originalDate}
                onChange={(e) => setDocDraft({ ...docDraft, originalDate: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
              <select
                value={docDraft.datePrecision}
                onChange={(e) =>
                  setDocDraft({
                    ...docDraft,
                    datePrecision: e.target.value as DatePrecision,
                  })
                }
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              >
                <option value="exact">Exact date</option>
                <option value="approximate">Approximate</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>
            <input
              required
              placeholder="Title *"
              value={docDraft.title}
              onChange={(e) => setDocDraft({ ...docDraft, title: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm"
            />
            <GoogleDriveDocumentPicker
              value={docDriveAttachment}
              onChange={(next) => {
                setDocDriveAttachment(next);
                if (next && !docDraft.title.trim()) {
                  const suggested = suggestDocumentTitleFromFilename(next.name);
                  if (suggested) {
                    setDocDraft((prev) => ({ ...prev, title: prev.title.trim() ? prev.title : suggested }));
                  }
                }
              }}
            />
            <MediaInput
              label="Preview photo / thumbnail (optional — link, upload, or paste screenshot)"
              value={docDraft.mediaUrl}
              onChange={(mediaUrl) => setDocDraft({ ...docDraft, mediaUrl })}
              kind="image"
              folder="documents"
              helperText="Separate from the Drive PDF above — paste any https:// photo link, upload an image, or press Ctrl+V / drop a screenshot as the cover preview."
            />
            <textarea
              rows={2}
              placeholder="Description"
              value={docDraft.description}
              onChange={(e) => setDocDraft({ ...docDraft, description: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <input
              placeholder="Related note (optional)"
              value={docDraft.relatedNote}
              onChange={(e) => setDocDraft({ ...docDraft, relatedNote: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={docDraft.isPrivate}
                onChange={(e) => setDocDraft({ ...docDraft, isPrivate: e.target.checked })}
              />
              Private layer
            </label>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <SubmitButton
                label={
                  savingDoc ? 'Saving...' : editingDocId ? 'Save changes' : 'Save document'
                }
                disabled={savingDoc}
              />
              {editingDocId && (
                <button
                  type="button"
                  onClick={resetDocDraft}
                  className="px-4 py-2.5 border border-[#B8B3AA] text-xs text-[#4A4640] hover:border-[#232323] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <VisibilityList
            title="Documents & Collections"
            rows={data.documents.map((d) => {
              const { attachment } = parseDocumentDriveAttachment(d.relatedNote);
              const badge = attachment ? ` · ${getDocumentTypeBadge(attachment.mimeType, attachment.name)} (Drive)` : '';
              return {
                id: d.id,
                title: d.title,
                meta: `${d.collectionType} · ${d.originalDate || 'Date unknown'}${badge}`,
                status: d.status,
                isPrivate: d.isPrivate,
                thumbUrl: d.mediaUrl || undefined,
              };
            })}
            onEdit={(id) => {
              const target = data.documents.find((item) => item.id === id);
              if (!target) return;
              const { note, attachment } = parseDocumentDriveAttachment(target.relatedNote);
              setEditingDocId(target.id);
              setDocDriveAttachment(attachment);
              setDocDraft({
                collectionType: target.collectionType,
                title: target.title || '',
                description: target.description || '',
                originalDate: target.originalDate || '',
                datePrecision: target.datePrecision || 'unknown',
                mediaUrl: target.mediaUrl || '',
                relatedNote: note,
                isPrivate: Boolean(target.isPrivate),
                status: target.status,
              });
              docFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            onToggle={async (id, updates) => {
              await updateArchiveVisibility('documents', id, updates);
              await refresh();
            }}
            onDelete={async (id) => {
              await deleteArchiveItem('documents', id);
              if (editingDocId === id) resetDocDraft();
              await refresh();
            }}
          />
        </div>
      )}

      {/* People */}
      {subTab === 'people' && data && (
        <div className="space-y-8">
          <form
            ref={personFormRef}
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingPerson) return;
              setSavingPerson(true);
              setErrorMsg('');
              try {
                if (editingPersonId) {
                  await updatePersonProfile(editingPersonId, personDraft);
                  resetPersonDraft();
                  await refresh();
                  flash('Profile updated.');
                } else {
                  await savePersonProfile(personDraft);
                  setPersonDraft({
                    ...personDraft,
                    displayName: '',
                    relationship: '',
                    description: '',
                    photoUrl: '',
                    sharedMemoriesNote: '',
                    consentRecorded: false,
                  });
                  await refresh();
                  flash('Profile saved.');
                }
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Could not save profile.');
              } finally {
                setSavingPerson(false);
              }
            }}
            className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3 max-w-3xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl">
                {editingPersonId ? 'Edit person profile' : 'Add person profile'}
              </h2>
              {editingPersonId && (
                <button
                  type="button"
                  onClick={resetPersonDraft}
                  className="px-3 py-1 border border-[#B8B3AA] text-xs text-[#5E584F] hover:border-[#232323] cursor-pointer"
                >
                  Cancel editing
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                placeholder="Display name *"
                value={personDraft.displayName}
                onChange={(e) => setPersonDraft({ ...personDraft, displayName: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Relationship *"
                value={personDraft.relationship}
                onChange={(e) => setPersonDraft({ ...personDraft, relationship: e.target.value })}
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              />
              <select
                value={personDraft.category}
                onChange={(e) =>
                  setPersonDraft({ ...personDraft, category: e.target.value as PersonCategory })
                }
                className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
              >
                <option value="family">Family</option>
                <option value="childhood">Childhood</option>
                <option value="school">School</option>
                <option value="college">College</option>
                <option value="work">Work</option>
                <option value="neighbour">Neighbour</option>
                <option value="other">Other</option>
              </select>
            </div>
            <MediaInput
              label="Portrait or photo (optional, consent required)"
              value={personDraft.photoUrl}
              onChange={(photoUrl) => setPersonDraft({ ...personDraft, photoUrl })}
              kind="image"
              folder="people"
            />
            <textarea
              rows={2}
              placeholder="Description"
              value={personDraft.description}
              onChange={(e) => setPersonDraft({ ...personDraft, description: e.target.value })}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              placeholder="Shared memories note (optional)"
              value={personDraft.sharedMemoriesNote}
              onChange={(e) =>
                setPersonDraft({ ...personDraft, sharedMemoriesNote: e.target.value })
              }
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <div className="flex flex-wrap gap-5 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={personDraft.consentRecorded}
                  onChange={(e) =>
                    setPersonDraft({ ...personDraft, consentRecorded: e.target.checked })
                  }
                />
                Consent obtained
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={personDraft.isPrivate}
                  onChange={(e) => setPersonDraft({ ...personDraft, isPrivate: e.target.checked })}
                />
                Private layer
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <SubmitButton
                label={
                  savingPerson ? 'Saving...' : editingPersonId ? 'Save changes' : 'Save profile'
                }
                disabled={savingPerson}
              />
              {editingPersonId && (
                <button
                  type="button"
                  onClick={resetPersonDraft}
                  className="px-4 py-2.5 border border-[#B8B3AA] text-xs text-[#4A4640] hover:border-[#232323] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <VisibilityList
            title="People & Relationships"
            rows={data.people.map((p) => ({
              id: p.id,
              title: p.displayName,
              meta: `${p.category} · ${p.relationship} · ${p.consentRecorded ? 'Consent recorded' : 'No consent flag'}`,
              status: p.status,
              isPrivate: p.isPrivate,
              thumbUrl: p.photoUrl || undefined,
            }))}
            onEdit={(id) => {
              const target = data.people.find((item) => item.id === id);
              if (!target) return;
              setEditingPersonId(target.id);
              setPersonDraft({
                displayName: target.displayName || '',
                relationship: target.relationship || '',
                category: target.category,
                description: target.description || '',
                photoUrl: target.photoUrl || '',
                sharedMemoriesNote: target.sharedMemoriesNote || '',
                consentRecorded: Boolean(target.consentRecorded),
                isPrivate: Boolean(target.isPrivate),
                status: target.status,
              });
              personFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            onToggle={async (id, updates) => {
              await updateArchiveVisibility('people', id, updates);
              await refresh();
            }}
            onDelete={async (id) => {
              await deleteArchiveItem('people', id);
              if (editingPersonId === id) resetPersonDraft();
              await refresh();
            }}
          />
        </div>
      )}

      {/* Layer A: Private Archive Log & Backup Export */}
      {subTab === 'private' && data && (
        <div className="space-y-6">
          <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs text-[#6E5B4A] uppercase tracking-[0.1em]">
                <Lock className="w-3.5 h-3.5" /> Layer A · Administrator-only records
              </div>
              <h2 className="font-serif text-2xl">Source import log & full JSON backup</h2>
              <p className="text-xs text-[#5E584F] max-w-xl">
                Download a complete snapshot of all extended archive collections and import metadata so the family always retains an independent copy.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadJsonBackup(`a-life-preserved-backup-${new Date().toISOString().slice(0, 10)}.json`, data)
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" /> Export JSON backup
            </button>
          </div>

          <div className="divide-y divide-[#D8D1C6] border border-[#D8D1C6] bg-[#FAF7F2]">
            {data.privateArchive.length === 0 ? (
              <p className="p-6 text-xs text-[#635D54]">
                No raw source imports logged yet. Importing a Messenger or WhatsApp export records provenance here.
              </p>
            ) : (
              data.privateArchive.map((rec) => (
                <div key={rec.id} className="p-5 flex items-start justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="font-medium text-[#232323]">
                      {rec.filename} · {rec.platform} · {rec.sourceType}
                    </div>
                    <div className="text-[#6E5B4A] tabular-nums">
                      {rec.recordCount} parsed records · {Math.round(rec.byteSize / 1024)} KB
                    </div>
                    {rec.notes && <p className="text-[#5E584F]">{rec.notes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteArchiveItem('privateArchive', rec.id);
                      await refresh();
                    }}
                    className="p-2 text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
                    aria-label="Delete private import log"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SubmitButton({ label, disabled = false }: { label: string; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer disabled:opacity-50"
    >
      <Plus className="w-3.5 h-3.5" /> {label}
    </button>
  );
}

function VisibilityList({
  title,
  rows,
  onEdit,
  onToggle,
  onDelete,
}: {
  title: string;
  rows: {
    id: string;
    title: string;
    meta: string;
    status: ModerationStatus;
    isPrivate: boolean;
    thumbUrl?: string;
  }[];
  onEdit?: (id: string) => void;
  onToggle: (id: string, updates: { status?: ModerationStatus; isPrivate?: boolean }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  return (
    <div className="space-y-3">
      <div>
        <h3 className="font-serif text-2xl">
          {title} ({rows.length})
        </h3>
        <p className="text-xs text-[#6E5B4A] mt-0.5">
          Only items marked approved and public appear on the public archive pages.
        </p>
      </div>
      <div className="divide-y divide-[#DDD6C9] border border-[#D8D1C6] bg-[#FAF7F2]">
        {rows.length === 0 ? (
          <p className="p-6 text-xs text-[#635D54]">No entries yet.</p>
        ) : (
          rows.map((row) => {
            const isLive = row.status === 'approved' && !row.isPrivate;
            return (
              <div
                key={row.id}
                className="p-4 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {row.thumbUrl && (
                      <div className="w-14 h-14 shrink-0 overflow-hidden border border-[#D8D1C6] bg-[#E9E1D5]">
                        <ArchiveImage
                          src={row.thumbUrl}
                          alt={row.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-serif text-xl">{row.title}</div>
                      <div className="text-xs text-[#6E5B4A] tabular-nums">
                        {row.meta} · {row.status} · {row.isPrivate ? 'Private' : 'Public'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] uppercase tracking-[0.08em] ${
                      isLive ? 'text-[#2F4533]' : 'text-[#8B7460]'
                    }`}
                  >
                    {isLive ? 'Live on page' : 'Hidden from public'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(row.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#8B7460] text-xs text-[#232323] hover:bg-[#EFE9DD] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                  )}
                  {!isLive ? (
                    <button
                      type="button"
                      onClick={() => onToggle(row.id, { status: 'approved', isPrivate: false })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#445648] text-[#F5F1E9] text-xs hover:bg-[#354639] cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve & Publish
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onToggle(row.id, { isPrivate: true })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#B8B3AA] text-xs hover:border-[#232323] cursor-pointer"
                    >
                      <EyeOff className="w-3.5 h-3.5" /> Move to private
                    </button>
                  )}
                  {row.isPrivate && row.status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => onToggle(row.id, { status: 'approved' })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#B8B3AA] text-xs hover:border-[#232323] cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Approve (stay private)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(row.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer ml-auto"
                    aria-label="Delete item"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
