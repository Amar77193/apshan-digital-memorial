import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Globe,
  Headphones,
  HelpCircle,
  Image as ImageIcon,
  Lock,
  Loader2,
  Unlock,
  Video,
  X,
} from 'lucide-react';
import { useAccessGate } from '../../context/AccessGateContext';
import { useResolvedMediaUrl } from '../../lib/freeMediaStore';
import { sanitizeExternalUrl, sanitizeUrl } from '../../lib/firebase';
import type {
  AccessGateCollectionKey,
  CloseFriendAttachment,
  CloseFriendDecryptedPayload,
  CloseFriendGatePublic,
  CloseFriendPayloadPublic,
} from '../../types/accessGate';

export type AccessTabMode = 'public' | 'close';

interface AccessGateTabBarProps {
  activeTab: AccessTabMode;
  onChange: (tab: AccessTabMode) => void;
  unlocked: boolean;
  protectedCount: number;
  className?: string;
}

export const AccessGateTabBar: React.FC<AccessGateTabBarProps> = ({
  activeTab,
  onChange,
  unlocked,
  protectedCount,
  className = '',
}) => {
  return (
    <div
      role="tablist"
      aria-label="Content visibility tabs"
      className={`flex items-center gap-[20px] sm:gap-6 border-b border-[#D8D1C6] ${className}`}
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'public'}
        onClick={() => onChange('public')}
        className={`relative inline-flex items-center gap-[6px] min-h-[42px] px-[2px] py-[8px] text-[13px] tracking-[0.02em] transition-colors cursor-pointer whitespace-nowrap ${
          activeTab === 'public'
            ? 'text-[#232323] font-medium'
            : 'text-[#6B655B] hover:text-[#232323]'
        }`}
      >
        <Globe className="w-[14px] h-[14px]" />
        <span>Public</span>
        {activeTab === 'public' && (
          <span className="absolute left-0 right-0 bottom-[-1px] h-[2px] bg-[#445648]" />
        )}
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'close'}
        onClick={() => onChange('close')}
        className={`relative inline-flex items-center gap-[6px] min-h-[42px] px-[2px] py-[8px] text-[13px] tracking-[0.02em] transition-colors cursor-pointer whitespace-nowrap ${
          activeTab === 'close'
            ? 'text-[#232323] font-medium'
            : 'text-[#6B655B] hover:text-[#232323]'
        }`}
      >
        {unlocked ? (
          <Unlock className="w-[14px] h-[14px] text-[#445648]" />
        ) : (
          <Lock className="w-[14px] h-[14px] text-[#8B7460]" />
        )}
        <span>Close Friends &amp; Relatives</span>
        {!unlocked && protectedCount > 0 && (
          <span className="text-[11px] text-[#8B7460] tabular-nums">({protectedCount})</span>
        )}
        {activeTab === 'close' && (
          <span className="absolute left-0 right-0 bottom-[-1px] h-[2px] bg-[#445648]" />
        )}
      </button>
    </div>
  );
};

interface CloseFriendsGatePanelProps {
  gate: CloseFriendGatePublic;
  payload: CloseFriendPayloadPublic;
  onUnlocked: () => void;
  onReturnPublic: () => void;
}

export const CloseFriendsGatePanel: React.FC<CloseFriendsGatePanelProps> = ({
  gate,
  payload,
  onUnlocked,
  onReturnPublic,
}) => {
  const { verifyAnswer, getCooldownRemaining } = useAccessGate();
  const [answer, setAnswer] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);

  const cooldownLeft = getCooldownRemaining(gate.id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer.trim() || submitting || cooldownLeft > 0) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await verifyAnswer(gate.id, answer.trim());
      if (res.unlocked) {
        setAnswer('');
        setFeedback(null);
        setRemainingAttempts(null);
        onUnlocked();
      } else {
        setFeedback(res.reason);
        setRemainingAttempts(
          typeof res.remainingAttempts === 'number' ? res.remainingAttempts : null,
        );
      }
    } catch {
      setFeedback(
        'Could not check your answer right now. Please try again in a moment, or continue viewing the public version.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#FAF7F2] border border-[#D8D1C6] px-[18px] py-[20px] sm:p-7 space-y-[16px]">
      {/* Respectful notice explaining why this specific content is restricted */}
      <div className="border-l-2 border-[#8B7460] pl-[14px] space-y-[6px]">
        <p className="text-[11px] uppercase tracking-[0.14em] text-[#8B7460] font-medium">
          {gate.noticeTitle || 'Close Friends & Relatives Only'}
        </p>
        <p className="text-[14px] leading-[1.6] text-[#3F3A34]">
          {gate.noticeBody ||
            'This section holds personal details reserved for close friends and relatives who knew him personally. Only the public version is shown until access is verified.'}
        </p>
        {payload.teaserSummary && (
          <p className="text-[12px] text-[#6B655B] pt-[2px]">
            Inside once verified: {payload.teaserSummary}
          </p>
        )}
      </div>

      {/* Group scope note */}
      {gate.scope === 'group' && gate.groupKey && (
        <p className="text-[12px] text-[#445648]">
          Verifying this question unlocks all items shared under &ldquo;{gate.groupKey}&rdquo; for
          this browser session.
        </p>
      )}

      {/* Verification question */}
      <div className="space-y-[8px] pt-[4px]">
        <p className="text-[11px] uppercase tracking-[0.12em] text-[#6B655B]">
          Verification Question
        </p>
        <h4 className="font-serif text-[21px] sm:text-[24px] leading-[1.32] text-[#232323] font-normal">
          {gate.question}
        </h4>
        {gate.hint && (
          <div>
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="inline-flex items-center gap-[6px] text-[12px] text-[#617565] hover:text-[#445648] underline underline-offset-4 cursor-pointer min-h-[32px]"
            >
              <HelpCircle className="w-[13px] h-[13px]" />
              <span>{showHint ? 'Hide hint' : 'Need a gentle hint?'}</span>
            </button>
            {showHint && (
              <p className="mt-[6px] text-[13px] italic text-[#5B544B]">{gate.hint}</p>
            )}
          </div>
        )}
      </div>

      {/* Answer form */}
      <form onSubmit={handleSubmit} className="space-y-[12px]">
        <div>
          <label
            htmlFor={`gate-answer-${gate.id}`}
            className="block text-[12px] text-[#5B544B] mb-[6px]"
          >
            Your answer (English, Nepali, or Romanized Nepali are all welcome)
          </label>
          <input
            id={`gate-answer-${gate.id}`}
            type="text"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            disabled={submitting || cooldownLeft > 0}
            autoComplete="off"
            placeholder="Write what you remember..."
            className="w-full min-h-[44px] px-[12px] py-[10px] bg-white border border-[#CFC7BA] text-[#232323] text-[14px] placeholder:text-[#9A9184] focus:outline-none focus:border-[#445648] disabled:opacity-60"
          />
        </div>

        {/* Notice on mismatch or cooldown */}
        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-[10px] border border-[#C9A79F] bg-[#F7EFED] px-[12px] py-[10px] text-[13px] leading-[1.55] text-[#6E2E23]"
          >
            <AlertCircle className="w-[16px] h-[16px] shrink-0 mt-[2px] text-[#8E3C2F]" />
            <div className="space-y-[2px]">
              <p>{feedback}</p>
              {remainingAttempts !== null && remainingAttempts > 0 && cooldownLeft === 0 && (
                <p className="text-[12px] text-[#7D4339] tabular-nums">
                  {remainingAttempts} attempt{remainingAttempts === 1 ? '' : 's'} remaining before a
                  brief pause.
                </p>
              )}
              <p className="text-[12px] text-[#5B544B]">
                This content remains restricted because it is kept for close friends and relatives.
                You can continue viewing everything shared publicly.
              </p>
            </div>
          </div>
        )}

        {cooldownLeft > 0 && (
          <p className="text-[13px] text-[#8E3C2F] tabular-nums">
            Please pause for {cooldownLeft}s before trying again.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-[10px] pt-[2px]">
          <button
            type="submit"
            disabled={!answer.trim() || submitting || cooldownLeft > 0}
            className="inline-flex items-center justify-center gap-[8px] min-h-[44px] px-[18px] py-[10px] bg-[#445648] text-[#FAF7F2] text-[13px] tracking-[0.03em] hover:bg-[#37463A] transition-colors disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-[14px] h-[14px] animate-spin" />
                <span>Checking your answer...</span>
              </>
            ) : (
              <>
                <Unlock className="w-[14px] h-[14px]" />
                <span>Unlock close-friends view</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onReturnPublic}
            className="inline-flex items-center justify-center min-h-[44px] px-[14px] py-[10px] border border-[#CFC7BA] text-[#4E4840] text-[13px] hover:border-[#8B7460] hover:text-[#232323] transition-colors cursor-pointer"
          >
            Continue viewing Public content
          </button>
        </div>
      </form>
    </div>
  );
};

const ResolvedAttachmentCard: React.FC<{ attachment: CloseFriendAttachment }> = ({
  attachment,
}) => {
  const resolvedUrl = useResolvedMediaUrl(attachment.url);
  const safeHref = sanitizeUrl(resolvedUrl || attachment.url);
  const safeExternalHref = sanitizeExternalUrl(resolvedUrl || attachment.url);

  const iconForType = () => {
    switch (attachment.type) {
      case 'photo':
        return <ImageIcon className="w-[15px] h-[15px] text-[#617565]" />;
      case 'video':
        return <Video className="w-[15px] h-[15px] text-[#617565]" />;
      case 'audio':
        return <Headphones className="w-[15px] h-[15px] text-[#617565]" />;
      case 'document':
        return <FileText className="w-[15px] h-[15px] text-[#617565]" />;
      default:
        return <ExternalLink className="w-[15px] h-[15px] text-[#617565]" />;
    }
  };

  return (
    <div className="border border-[#D8D1C6] bg-white p-[12px] sm:p-4 space-y-[10px]">
      <div className="flex items-start justify-between gap-[10px]">
        <div className="flex items-center gap-[8px] min-w-0">
          {iconForType()}
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-[#232323] truncate">{attachment.title}</p>
            {attachment.date && (
              <p className="text-[12px] text-[#6B655B]">{attachment.date}</p>
            )}
          </div>
        </div>
        {safeExternalHref && (
          <a
            href={safeExternalHref}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
            className="inline-flex items-center gap-[4px] text-[12px] text-[#445648] hover:underline shrink-0 min-h-[32px]"
          >
            <span>Open</span>
            <ExternalLink className="w-[12px] h-[12px]" />
          </a>
        )}
      </div>

      {!safeHref && attachment.url.startsWith('fsmedia:') && (
        <div className="h-[140px] bg-[#EFE9DF] flex items-center justify-center text-[12px] text-[#6B655B]">
          Loading attachment...
        </div>
      )}

      {safeHref && attachment.type === 'photo' && (
        <img
          src={safeHref}
          alt={attachment.title}
          className="w-full max-h-[360px] object-cover bg-[#EFE9DF]"
          loading="lazy"
        />
      )}

      {safeHref && attachment.type === 'video' && (
        <video
          src={safeHref}
          controls
          preload="metadata"
          className="w-full max-h-[360px] bg-black"
        />
      )}

      {safeHref && attachment.type === 'audio' && (
        <audio src={safeHref} controls preload="metadata" className="w-full" />
      )}

      {attachment.caption && (
        <p className="text-[13px] leading-[1.55] text-[#4E4840]">{attachment.caption}</p>
      )}
    </div>
  );
};

interface CloseFriendsUnlockedViewProps {
  gate: CloseFriendGatePublic;
  content: CloseFriendDecryptedPayload;
  onLockAgain: () => void;
}

export const CloseFriendsUnlockedView: React.FC<CloseFriendsUnlockedViewProps> = ({
  gate,
  content,
  onLockAgain,
}) => {
  return (
    <div className="bg-[#FAF7F2] border border-[#BFD0C1] px-[18px] py-[20px] sm:p-7 space-y-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-[10px] border-b border-[#D8D1C6] pb-[12px]">
        <div className="flex items-center gap-[8px]">
          <Unlock className="w-[15px] h-[15px] text-[#445648]" />
          <span className="text-[12px] uppercase tracking-[0.12em] text-[#445648] font-medium">
            Unlocked for this session
            {gate.scope === 'group' && gate.groupKey ? ` · ${gate.groupKey}` : ''}
          </span>
        </div>
        <button
          type="button"
          onClick={onLockAgain}
          className="inline-flex items-center gap-[6px] min-h-[36px] px-[10px] py-[6px] border border-[#CFC7BA] text-[12px] text-[#4E4840] hover:text-[#232323] hover:border-[#8B7460] cursor-pointer"
        >
          <Lock className="w-[12px] h-[12px]" />
          <span>Lock again</span>
        </button>
      </div>

      {(content.dateLabel || content.locationLabel) && (
        <div className="flex flex-wrap gap-x-[18px] gap-y-[6px] text-[13px] text-[#6B655B]">
          {content.dateLabel && <span>{content.dateLabel}</span>}
          {content.locationLabel && <span>{content.locationLabel}</span>}
        </div>
      )}

      {content.extendedStory && (
        <div className="space-y-[6px]">
          <p className="text-[11px] uppercase tracking-[0.12em] text-[#8B7460]">
            Personal Story &amp; Context
          </p>
          <p className="text-[15px] leading-[1.7] text-[#2B2723] whitespace-pre-line">
            {content.extendedStory}
          </p>
        </div>
      )}

      {content.personalNotes && (
        <div className="border-l-2 border-[#617565] pl-[14px] space-y-[4px]">
          <p className="text-[11px] uppercase tracking-[0.12em] text-[#617565]">
            Family &amp; Close Friends Note
          </p>
          <p className="text-[14px] leading-[1.65] text-[#3F3A34] whitespace-pre-line">
            {content.personalNotes}
          </p>
        </div>
      )}

      {content.attachments && content.attachments.length > 0 && (
        <div className="space-y-[10px]">
          <p className="text-[11px] uppercase tracking-[0.12em] text-[#8B7460]">
            Additional Files &amp; Media ({content.attachments.length})
          </p>
          <div className="grid grid-cols-1 gap-[12px]">
            {content.attachments.map((att) => (
              <ResolvedAttachmentCard key={att.id} attachment={att} />
            ))}
          </div>
        </div>
      )}

      {!content.extendedStory &&
        !content.personalNotes &&
        (!content.attachments || content.attachments.length === 0) && (
          <p className="text-[14px] text-[#6B655B]">
            No additional details have been added to this close-friends section yet.
          </p>
        )}
    </div>
  );
};

interface ItemAccessGateShellProps {
  collection: AccessGateCollectionKey;
  recordId: string;
  children: React.ReactNode;
  className?: string;
  /** When true, locked `close_preview_only` items open directly on the verification tab. */
  defaultToUnlockTabWhenLocked?: boolean;
}

/**
 * Wraps an item's detail view. If the item has no active Close Friends gate,
 * renders `children` untouched with zero extra chrome.
 */
export const ItemAccessGateShell: React.FC<ItemAccessGateShellProps> = ({
  collection,
  recordId,
  children,
  className = '',
  defaultToUnlockTabWhenLocked = false,
}) => {
  const {
    getPayloadForItem,
    getGateById,
    isGateUnlocked,
    getCachedContent,
    fetchPayload,
    lockGate,
  } = useAccessGate();

  const payload = getPayloadForItem(collection, recordId);
  const gate = payload ? getGateById(payload.gateId) : null;
  const unlocked = gate ? isGateUnlocked(gate.id) : false;
  const isLockedPreview = Boolean(
    payload && gate && payload.appearance === 'close_preview_only' && !unlocked,
  );
  const cachedContent = payload ? getCachedContent(collection, recordId) : null;

  const [tab, setTab] = useState<AccessTabMode>(() =>
    defaultToUnlockTabWhenLocked && isLockedPreview ? 'close' : 'public',
  );
  const [content, setContent] = useState<CloseFriendDecryptedPayload | null>(cachedContent);
  const [loadingContent, setLoadingContent] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    setTab(defaultToUnlockTabWhenLocked && isLockedPreview ? 'close' : 'public');
    setLoadError(null);
    setContent(getCachedContent(collection, recordId));
  }, [collection, recordId, getCachedContent, defaultToUnlockTabWhenLocked, isLockedPreview]);

  useEffect(() => {
    if (!unlocked || !payload || !gate || tab !== 'close') return;
    if (content) return;
    let active = true;
    setLoadingContent(true);
    setLoadError(null);
    fetchPayload(collection, recordId)
      .then((res) => {
        if (!active) return;
        if (res.ok) {
          setContent(res.content);
        } else {
          setLoadError(res.error);
        }
      })
      .finally(() => {
        if (active) setLoadingContent(false);
      });
    return () => {
      active = false;
    };
  }, [unlocked, payload, gate, tab, content, collection, recordId, fetchPayload]);

  // No active gate assigned to this item — show normal public view cleanly.
  if (!payload || !gate) {
    return <>{children}</>;
  }

  return (
    <div className={`space-y-[16px] ${className}`}>
      <AccessGateTabBar
        activeTab={tab}
        onChange={setTab}
        unlocked={unlocked}
        protectedCount={payload.protectedCount}
      />

      {tab === 'public' ? (
        <div className="space-y-[14px]">
          {payload.appearance === 'close_preview_only' && !unlocked ? (
            <div className="border-l-2 border-[#8B7460] bg-[#FAF7F2] px-[14px] py-[12px] text-[13px] leading-[1.6] text-[#4E4840]">
              <p className="font-medium text-[#232323]">
                {gate.noticeTitle || 'Close Friends & Relatives Only'}
              </p>
              <p className="mt-[2px]">
                {gate.noticeBody ||
                  'Only a brief preview is available publicly. Switch to the Close Friends & Relatives tab to verify access.'}
              </p>
              <button
                type="button"
                onClick={() => setTab('close')}
                className="mt-[10px] inline-flex items-center gap-[6px] min-h-[38px] px-[14px] py-[8px] bg-[#445648] text-[#FAF7F2] text-[12px] tracking-[0.02em] hover:bg-[#37463A] transition-colors cursor-pointer"
              >
                <Unlock className="w-[13px] h-[13px]" />
                <span>Answer question to unlock</span>
              </button>
            </div>
          ) : (
            children
          )}
        </div>
      ) : unlocked ? (
        loadingContent ? (
          <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-8 flex items-center justify-center gap-[10px] text-[14px] text-[#5B544B]">
            <Loader2 className="w-[16px] h-[16px] animate-spin text-[#445648]" />
            <span>Opening close-friends details...</span>
          </div>
        ) : loadError ? (
          <div className="bg-[#F7EFED] border border-[#C9A79F] p-5 text-[14px] text-[#6E2E23] space-y-[8px]">
            <p>{loadError}</p>
            <button
              type="button"
              onClick={() => {
                lockGate(gate.id);
                setContent(null);
                setLoadError(null);
              }}
              className="text-[12px] underline underline-offset-4 cursor-pointer"
            >
              Try verifying again
            </button>
          </div>
        ) : content ? (
          <CloseFriendsUnlockedView
            gate={gate}
            content={content}
            onLockAgain={() => {
              lockGate(gate.id);
              setContent(null);
            }}
          />
        ) : null
      ) : (
        <CloseFriendsGatePanel
          gate={gate}
          payload={payload}
          onUnlocked={() => {
            setLoadingContent(true);
            setLoadError(null);
            void fetchPayload(collection, recordId)
              .then((res) => {
                if (res.ok) setContent(res.content);
                else setLoadError(res.error);
              })
              .finally(() => setLoadingContent(false));
          }}
          onReturnPublic={() => setTab('public')}
        />
      )}
    </div>
  );
};

interface CloseFriendsUnlockModalProps {
  target: {
    collection: AccessGateCollectionKey;
    recordId: string;
    title: string;
  } | null;
  onClose: () => void;
}

/**
 * Dialog modal allowing visitors to read the lock notice and answer the
 * verification question directly from locked collection cards.
 */
export const CloseFriendsUnlockModal: React.FC<CloseFriendsUnlockModalProps> = ({
  target,
  onClose,
}) => {
  const { getPayloadForItem, getGateById, isGateUnlocked } = useAccessGate();

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  if (!target) return null;
  const payload = getPayloadForItem(target.collection, target.recordId);
  const gate = payload ? getGateById(payload.gateId) : null;
  if (!payload || !gate) return null;

  const unlocked = isGateUnlocked(gate.id);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Unlock ${target.title}`}
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-[#161512]/72 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[#FAF7F2] border border-[#D8D1C6] text-[#232323] max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-3 border-b border-[#D8D1C6] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[10.5px] uppercase tracking-[0.14em] text-[#8B7460]">
              Close Friends Verification
            </p>
            <h3 className="font-serif text-lg sm:text-xl truncate">{target.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification dialog"
            className="min-w-[34px] min-h-[34px] flex items-center justify-center border border-[#D8D1C6] hover:border-[#232323] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-5 overflow-y-auto">
          {unlocked ? (
            <div className="bg-[#EEF4EE] border border-[#BFD0C1] p-5 text-center space-y-3">
              <div className="inline-flex items-center justify-center w-10 h-10 bg-[#445648] text-[#FAF7F2]">
                <Unlock className="w-5 h-5" />
              </div>
              <p className="font-serif text-xl text-[#232323]">Unlocked for this session</p>
              <p className="text-xs text-[#4E4840]">
                The protected details and original link for this item are now visible.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 bg-[#445648] text-[#FAF7F2] text-xs cursor-pointer hover:bg-[#37463A]"
              >
                View unlocked item
              </button>
            </div>
          ) : (
            <CloseFriendsGatePanel
              gate={gate}
              payload={payload}
              onUnlocked={onClose}
              onReturnPublic={onClose}
            />
          )}
        </div>
      </div>
    </div>
  );
};
