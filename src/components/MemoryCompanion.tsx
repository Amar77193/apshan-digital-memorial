import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  ExternalLink,
  Maximize2,
  MessageSquare,
  Minimize2,
  RotateCcw,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { fetchCompanionStatus, streamCompanionMessage } from '../lib/companionService';
import { sanitizeUrl } from '../lib/firebase';
import type { WallMemoryItem } from '../lib/memoryWall';
import type {
  CompanionCategoryKey,
  CompanionChatMessage,
  CompanionSource,
  CompanionStatus,
  SectionId,
} from '../types/memorial';

interface MemoryCompanionProps {
  personName: string;
  activeSection: SectionId;
  allWallItems: WallMemoryItem[];
  contextItem: WallMemoryItem | null;
  onDismissContext: () => void;
  onOpenMemoryKey: (key: string, fallbackSection: SectionId) => void;
  onNavigate: (section: SectionId) => void;
  enabled?: boolean;
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#252525]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedReply({ text, streaming }: { text: string; streaming?: boolean }) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim());
  const renderCursor = (show: boolean) =>
    streaming && show ? (
      <span className="inline-block w-1.5 h-3.5 ml-1 bg-[#9A846E] align-middle animate-pulse" />
    ) : null;

  return (
    <div className="space-y-2.5 text-[9.5px] sm:text-[13.5px] leading-[1.62] text-[#33302B]">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').filter((l) => l.trim());
        const isLastBlock = bIdx === blocks.length - 1;

        if (lines.length === 1 && /^---+$/.test(lines[0].trim())) {
          return <hr key={bIdx} className="border-[#E4E0D8] my-2" />;
        }

        const elements: React.ReactNode[] = [];
        let listBuffer: string[] = [];

        const flushList = (keySuffix: string, includeCursor: boolean) => {
          if (listBuffer.length === 0) return;
          const items = listBuffer;
          listBuffer = [];
          elements.push(
            <ul key={`ul_${bIdx}_${keySuffix}`} className="space-y-1.5 pl-4 list-disc marker:text-[#9A846E]">
              {items.map((item, lIdx) => (
                <li key={lIdx}>
                  {renderInlineBold(item)}
                  {renderCursor(includeCursor && lIdx === items.length - 1)}
                </li>
              ))}
            </ul>,
          );
        };

        lines.forEach((rawLine, lIdx) => {
          const line = rawLine.trim();
          const isLastLine = isLastBlock && lIdx === lines.length - 1;
          if (/^---+$/.test(line)) {
            flushList(`hr_${lIdx}`, false);
            elements.push(<hr key={`hr_${bIdx}_${lIdx}`} className="border-[#E4E0D8] my-2" />);
          } else if (/^#{1,3}\s+/.test(line)) {
            flushList(`h_${lIdx}`, false);
            const headingText = line.replace(/^#{1,3}\s+/, '');
            elements.push(
              <h4
                key={`h_${bIdx}_${lIdx}`}
                className="font-serif text-[10.5px] sm:text-[16px] leading-snug text-[#252525] pt-1"
              >
                {renderInlineBold(headingText)}
                {renderCursor(isLastLine)}
              </h4>,
            );
          } else if (/^[-*•]\s+/.test(rawLine.trimStart())) {
            listBuffer.push(rawLine.trimStart().replace(/^[-*•]\s+/, ''));
          } else {
            flushList(`p_${lIdx}`, false);
            elements.push(
              <p key={`p_${bIdx}_${lIdx}`} className="whitespace-pre-line">
                {renderInlineBold(rawLine)}
                {renderCursor(isLastLine)}
              </p>,
            );
          }
        });

        flushList('end', isLastBlock);

        return (
          <div key={bIdx} className="space-y-1.5">
            {elements}
          </div>
        );
      })}
    </div>
  );
}

function buildDynamicSuggestions(
  personName: string,
  available: CompanionCategoryKey[],
  wallItems: WallMemoryItem[],
): string[] {
  const shortName = personName?.trim() ? personName.trim().split(' ')[0] : 'him';
  const has = (k: CompanionCategoryKey) =>
    available.includes(k) ||
    wallItems.some((it) => {
      if (k === 'media') return it.sourceCollection === 'media';
      if (k === 'conversations') return it.sourceCollection === 'conversation';
      if (k === 'audio') return it.sourceCollection === 'audio';
      if (k === 'favorites') return it.sourceCollection === 'favorite';
      if (k === 'places') return it.sourceCollection === 'place';
      if (k === 'documents') return it.sourceCollection === 'document';
      if (k === 'people') return it.sourceCollection === 'person';
      if (k === 'memories') return it.sourceCollection === 'memory';
      if (k === 'social') return it.sourceCollection === 'social';
      if (k === 'links') return it.sourceCollection === 'link';
      if (k === 'museum') return it.sourceCollection === 'museum';
      return false;
    });

  const out: string[] = [];
  if (has('profile') && has('timeline')) {
    out.push(`Tell me everything about ${shortName}'s life and timeline.`);
  } else if (has('profile')) {
    out.push(`Tell me about ${shortName}'s life from the archive.`);
  } else if (has('timeline')) {
    out.push(`Walk me through the key moments in ${shortName}'s timeline.`);
  }
  if (has('favorites')) {
    out.push(`Which songs, films, or favorites were saved for ${shortName}, and why?`);
  }
  if (has('conversations')) {
    out.push('What happened in the archived conversations?');
  }
  if (has('museum')) {
    out.push('What rooms and stories are in the museum?');
  }
  if (has('media')) {
    out.push('What photographs or videos are preserved here?');
  }
  if (has('reflections')) {
    out.push('What reflections have been shared in the archive?');
  }
  if (has('garden')) {
    out.push('What has been planted in the remembrance garden?');
  }
  if (has('places')) {
    out.push('Which places and travel memories are recorded?');
  }
  if (has('audio')) {
    out.push('Are there voice recordings or transcripts I can explore?');
  }
  if (has('memories')) {
    out.push('What memories have friends and family shared?');
  }
  if (has('quilt')) {
    out.push('What stories appear on the memory quilt?');
  }
  if (has('legacy')) {
    out.push('What living legacy initiatives are preserved here?');
  }
  if (has('documents')) {
    out.push('What personal documents or writings are archived?');
  }
  if (has('table')) {
    out.push('What entries sit at the Table of Memories?');
  }
  if (out.length === 0) {
    out.push('What is currently in this archive?');
  }
  return out.slice(0, 4);
}

const SECTION_LABELS: Partial<Record<SectionId, string>> = {
  wall: 'Memory Wall',
  conversations: 'Conversations',
  media: 'Media Library',
  voices: 'Voice Archive',
  favorites: 'Music & Entertainment',
  social: 'Social Media',
  links: 'Shared Links',
  documents: 'Personal Documents',
  places: 'Places & Travel',
  people: 'People',
  timeline: 'Life Timeline',
  museum: 'The Museum',
  memories: 'Shared Memories',
  quilt: 'Memory Quilt',
  garden: 'Remembrance Garden',
  legacy: 'Living Legacy',
  table: 'Table of Memories',
  reflection: 'Reflections',
  remembered: 'Remembered',
  about: 'About',
  search: 'Search',
};

export function MemoryCompanion({
  personName,
  activeSection,
  allWallItems,
  contextItem,
  onDismissContext,
  onOpenMemoryKey,
  onNavigate,
  enabled = true,
}: MemoryCompanionProps) {
  const [open, setOpen] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [status, setStatus] = useState<CompanionStatus | null>(null);
  const [messages, setMessages] = useState<CompanionChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    fetchCompanionStatus()
      .then((s) => {
        if (active) setStatus(s);
      })
      .catch(() => {
        // Leave null silently; panel handles errors on interaction
      });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    scrollEndRef.current?.scrollIntoView({ behavior: sending ? 'auto' : 'smooth' });
  }, [messages, sending, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const suggestions = useMemo(
    () => buildDynamicSuggestions(personName, status?.availableCategories || [], allWallItems),
    [personName, status?.availableCategories, allWallItems],
  );

  // Hide floating button inside admin workspace or if explicitly disabled
  if (activeSection === 'admin' && !open) return null;
  if (status && !status.enabled && !open) return null;

  const stopGeneration = () => {
    abortRef.current?.abort();
  };

  const submitPrompt = async (promptText: string, replaceAssistantId?: string) => {
    const clean = promptText.trim();
    if (!clean || sending) return;

    const historyForApi = messages
      .filter((m) => !m.error && !m.streaming && m.id !== replaceAssistantId && m.text.trim())
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    const assistantId = replaceAssistantId || `a_${Date.now()}`;
    const controller = new AbortController();
    abortRef.current = controller;

    if (replaceAssistantId) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === replaceAssistantId
            ? {
                ...m,
                text: '',
                sources: undefined,
                relatedMemories: undefined,
                error: false,
                stopped: false,
                streaming: true,
                statusLabel: 'Searching the memory archive...',
                retryPrompt: clean,
              }
            : m,
        ),
      );
    } else {
      const now = Date.now();
      const userMsg: CompanionChatMessage = {
        id: `u_${now}`,
        role: 'user',
        text: clean,
        createdAt: new Date(now).toISOString(),
      };
      const placeholderMsg: CompanionChatMessage = {
        id: assistantId,
        role: 'assistant',
        text: '',
        createdAt: new Date(now).toISOString(),
        streaming: true,
        statusLabel: 'Searching the memory archive...',
        retryPrompt: clean,
      };
      setMessages((prev) => [...prev, userMsg, placeholderMsg]);
      setInput('');
    }

    setSending(true);
    let accumulated = '';

    try {
      await streamCompanionMessage(
        {
          message: clean,
          history: historyForApi,
          context: {
            activeSection,
            selectedMemoryKey: contextItem?.key,
            selectedConversationId:
              contextItem?.sourceCollection === 'conversation' ? contextItem.sourceId : undefined,
          },
        },
        {
          onStatus: () => {
            // Keep loading indicator uniform and hide internal routing/search activity
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, statusLabel: 'Searching the memory archive...' } : m,
              ),
            );
          },
          onDelta: (delta) => {
            accumulated += delta;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, text: accumulated, statusLabel: undefined }
                  : m,
              ),
            );
          },
          onDone: ({ reply, sources, relatedMemories }) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      text:
                        (reply && reply.trim()) ||
                        accumulated ||
                        'I could not find enough recorded evidence in the archive to answer that.',
                      sources,
                      relatedMemories,
                      streaming: false,
                      statusLabel: undefined,
                    }
                  : m,
              ),
            );
          },
        },
        controller.signal,
      );

      // Ensure streaming flag clears even if server ended without explicit done event
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId && m.streaming
            ? {
                ...m,
                text: accumulated || m.text || 'I could not find matching details in the approved archive.',
                streaming: false,
                statusLabel: undefined,
              }
            : m,
        ),
      );
    } catch (err) {
      if (controller.signal.aborted) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: accumulated,
                  streaming: false,
                  stopped: true,
                  statusLabel: undefined,
                  retryPrompt: clean,
                }
              : m,
          ),
        );
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text:
                    err instanceof Error
                      ? err.message
                      : 'Unable to reach The Memory Companion right now.',
                  error: true,
                  streaming: false,
                  statusLabel: undefined,
                  retryPrompt: clean,
                }
              : m,
          ),
        );
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setSending(false);
    }
  };

  const handleOpenSource = (src: CompanionSource) => {
    const existsOnWall = allWallItems.some((it) => it.key === src.key);
    if (existsOnWall) {
      onOpenMemoryKey(src.key, src.targetSection);
    } else if (src.targetSection) {
      setOpen(false);
      onNavigate(src.targetSection);
    }
  };

  const contextLabel = contextItem
    ? `${contextItem.typeLabel} · ${contextItem.title}`
    : SECTION_LABELS[activeSection];

  if (!enabled) return null;

  return (
    <>
      {/* Subtle Floating Trigger Button */}
      {!open && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            window.setTimeout(() => inputRef.current?.focus(), 120);
          }}
          aria-label="Open The Memory Companion"
          className="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] right-[max(0.5rem,env(safe-area-inset-right))] z-40 inline-flex items-center gap-1.5 px-2.5 sm:px-4 min-h-[28px] sm:min-h-[44px] py-1.5 sm:py-3 bg-[#252525] text-[#F5F2EC] border border-[#3C3933] shadow-md sm:shadow-lg hover:bg-[#3A3732] active:bg-[#1B1A17] transition-colors cursor-pointer whitespace-nowrap"
        >
          <MessageSquare className="w-3 h-3 sm:w-4 sm:h-4 text-[#D8C5AE]" strokeWidth={1.6} />
          <span className="text-[9.5px] sm:text-xs font-medium tracking-[0.02em]">Ask About His Life</span>
        </button>
      )}

      {/* Companion Chat Drawer / Full-Screen Mode */}
      {open && (
        <div
          role="dialog"
          aria-modal={fullScreen ? 'true' : 'false'}
          aria-label="The Memory Companion"
          className={
            fullScreen
              ? 'fixed inset-0 h-dvh z-50 bg-[#F5F2EC] flex flex-col'
              : 'fixed inset-0 h-dvh md:inset-auto md:bottom-5 md:right-5 z-50 md:w-[440px] md:h-[650px] md:max-h-[84dvh] bg-[#F5F2EC] md:border md:border-[#DDD7CB] md:shadow-2xl flex flex-col overflow-hidden'
          }
        >
          {/* Header */}
          <div className="px-3 sm:px-5 pt-[max(0.5rem,env(safe-area-inset-top))] md:pt-4 pb-2 sm:pb-3.5 bg-[#FFFFFF] border-b border-[#E4E0D8] flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <Sparkles className="w-3 h-3 sm:w-4 sm:h-4 text-[#9A846E] shrink-0" strokeWidth={1.6} />
                <h2 className="font-serif text-[13px] sm:text-[1.35rem] leading-none text-[#252525] truncate">
                  The Memory Companion
                </h2>
              </div>
              <p className="text-[8.5px] sm:text-[11px] text-[#77736C] mt-0.5 sm:mt-1 truncate">
                Answers grounded in saved archive records.
              </p>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    setMessages([]);
                  }}
                  title="Clear conversation"
                  aria-label="Clear conversation"
                  className="min-w-[28px] min-h-[28px] md:min-w-0 md:min-h-0 md:p-2 flex items-center justify-center text-[#77736C] hover:text-[#252525] hover:bg-[#F5F2EC] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setFullScreen((f) => !f)}
                title={fullScreen ? 'Compact panel' : 'Full-screen view'}
                aria-label={fullScreen ? 'Exit full screen' : 'Expand to full screen'}
                className="hidden md:flex p-2 text-[#77736C] hover:text-[#252525] hover:bg-[#F5F2EC] cursor-pointer"
              >
                {fullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close The Memory Companion"
                className="min-w-[28px] min-h-[28px] md:min-w-0 md:min-h-0 md:p-2 flex items-center justify-center text-[#77736C] hover:text-[#252525] hover:bg-[#F5F2EC] cursor-pointer"
              >
                <X className="w-3.5 h-3.5 md:w-4 md:h-4" />
              </button>
            </div>
          </div>

          {/* Context Awareness Strip */}
          {contextLabel && (
            <div className="px-3 sm:px-5 py-1.5 sm:py-2 bg-[#EFECE5] border-b border-[#E4E0D8] flex items-center justify-between gap-2 text-[9px] sm:text-[11px] text-[#5C574F] shrink-0">
              <span className="truncate min-w-0">
                Context: <strong className="font-medium text-[#252525]">{contextLabel}</strong>
              </span>
              {contextItem && (
                <button
                  type="button"
                  onClick={onDismissContext}
                  aria-label="Clear memory context"
                  className="p-1 text-[#77736C] hover:text-[#252525] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Conversation Canvas */}
          <div className="flex-1 overflow-y-auto touch-scroll px-4 sm:px-5 py-4 sm:py-5 space-y-5">
            <div className={fullScreen ? 'max-w-3xl mx-auto space-y-5' : 'space-y-5'}>
              {messages.length === 0 ? (
                <div className="py-6 space-y-6">
                  <div className="space-y-2 text-center">
                    <div className="w-10 h-10 mx-auto border border-[#DDD7CB] bg-[#FFFFFF] flex items-center justify-center text-[#9A846E]">
                      <BookOpen className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <h3 className="font-serif text-2xl md:text-3xl text-[#252525] leading-tight">
                      Read across the archive.
                    </h3>
                    <p className="text-xs text-[#77736C] leading-relaxed max-w-sm mx-auto">
                      Ask in English, Nepali, or Romanized Nepali. Replies rely only on approved public records kept here.
                    </p>
                  </div>

                  <div className="space-y-2 text-center sm:text-left">
                    <div className="text-[11px] uppercase tracking-[0.12em] text-[#77736C]">
                      Suggested questions
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {suggestions.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => submitPrompt(prompt)}
                          className="w-full text-center sm:text-left px-3.5 py-2.5 bg-[#FFFFFF] border border-[#E4E0D8] hover:border-[#9A846E] text-xs text-[#33302B] leading-snug transition-colors cursor-pointer"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} space-y-2`}
                  >
                    <div
                      className={`max-w-[92%] sm:max-w-[90%] min-w-0 break-words px-3.5 sm:px-4 py-3 border ${
                        msg.role === 'user'
                          ? 'bg-[#252525] text-[#F5F2EC] border-[#252525] text-[10px] sm:text-[13.5px] leading-relaxed'
                          : msg.error
                            ? 'bg-[#F7E8E4] text-[#7D2614] border-[#D8B4AB] text-xs leading-relaxed'
                            : 'bg-[#FFFFFF] text-[#252525] border-[#E4E0D8]'
                      }`}
                    >
                      {msg.role === 'assistant' && !msg.error ? (
                        msg.text ? (
                          <>
                            <FormattedReply text={msg.text} streaming={msg.streaming} />
                            {msg.stopped && (
                              <div className="mt-2 pt-2 border-t border-[#ECE7DD] flex items-center justify-between gap-2 text-[11px] text-[#77736C]">
                                <span>Response stopped.</span>
                                {msg.retryPrompt && !sending && (
                                  <button
                                    type="button"
                                    onClick={() => submitPrompt(msg.retryPrompt!, msg.id)}
                                    className="underline underline-offset-4 text-[#252525] hover:text-[#9A846E] cursor-pointer"
                                  >
                                    Retry
                                  </button>
                                )}
                              </div>
                            )}
                          </>
                        ) : msg.streaming ? (
                          <p className="text-xs text-[#77736C] italic">
                            Searching the memory archive...
                          </p>
                        ) : msg.stopped ? (
                          <div className="flex items-center gap-3 text-xs text-[#77736C]">
                            <span>Response stopped.</span>
                            {msg.retryPrompt && !sending && (
                              <button
                                type="button"
                                onClick={() => submitPrompt(msg.retryPrompt!, msg.id)}
                                className="underline underline-offset-4 text-[#252525] hover:text-[#9A846E] cursor-pointer"
                              >
                                Retry
                              </button>
                            )}
                          </div>
                        ) : null
                      ) : msg.error ? (
                        <div className="space-y-2">
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                          {msg.retryPrompt && !sending && (
                            <button
                              type="button"
                              onClick={() => submitPrompt(msg.retryPrompt!, msg.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium underline underline-offset-4 text-[#7D2614] hover:opacity-80 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Try again
                            </button>
                          )}
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      )}
                    </div>

                    {/* Primary Supporting Archive Citations (shown ONLY after response completes) */}
                    {msg.role === 'assistant' && !msg.streaming && msg.sources && msg.sources.length > 0 && (
                      <div className="w-full space-y-1.5 pt-1">
                        <div className="text-[10.5px] uppercase tracking-[0.12em] text-[#77736C]">
                          Sources
                        </div>
                        <div
                          className={`grid gap-2 ${
                            fullScreen ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                          }`}
                        >
                          {msg.sources.map((src) => {
                            const safeExt = sanitizeUrl(src.externalUrl);
                            return (
                              <div
                                key={src.key}
                                className="flex items-stretch gap-2.5 p-2 bg-[#FFFFFF] border border-[#E4E0D8] hover:border-[#788574] transition-colors"
                              >
                                <button
                                  type="button"
                                  onClick={() => handleOpenSource(src)}
                                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                                >
                                  {src.thumbnailUrl ? (
                                    <div className="w-11 h-11 shrink-0 overflow-hidden bg-[#ECE7DD]">
                                      <ArchiveImage
                                        src={src.thumbnailUrl}
                                        alt={src.title}
                                        loading="lazy"
                                        className="w-full h-full object-cover object-top"
                                      />
                                    </div>
                                  ) : null}
                                  <div className="min-w-0 flex-1">
                                    <div className="text-[10px] text-[#788574] truncate">
                                      {src.evidenceLabel || src.typeLabel}
                                      {src.dateLabel ? ` · ${src.dateLabel}` : ''}
                                    </div>
                                    <div className="font-serif text-[11px] sm:text-[14.5px] text-[#252525] leading-tight truncate">
                                      {src.title}
                                    </div>
                                    {src.snippet && (
                                      <p className="text-[11px] text-[#77736C] truncate mt-0.5">
                                        {src.snippet}
                                      </p>
                                    )}
                                  </div>
                                </button>
                                {safeExt && (
                                  <a
                                    href={safeExt}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`Open external link for ${src.title}`}
                                    className="min-w-[36px] min-h-[36px] flex items-center justify-center self-center text-[#77736C] hover:text-[#252525] shrink-0"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Strictly Separated Related Memories (0–3 genuinely connected records; omitted if empty) */}
                    {msg.role === 'assistant' &&
                      !msg.streaming &&
                      msg.relatedMemories &&
                      msg.relatedMemories.length > 0 && (
                        <div className="w-full space-y-1.5 pt-2 border-t border-[#E6E0D6]">
                          <div className="text-[10.5px] uppercase tracking-[0.12em] text-[#77736C]">
                            Related Memories
                          </div>
                          <div
                            className={`grid gap-2 ${
                              fullScreen ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                            }`}
                          >
                            {msg.relatedMemories.map((src) => (
                              <button
                                key={src.key}
                                type="button"
                                onClick={() => handleOpenSource(src)}
                                className="flex items-start gap-2.5 p-2.5 bg-[#FAF8F4] border border-[#E4E0D8] hover:border-[#9A846E] text-left transition-colors cursor-pointer"
                              >
                                {src.thumbnailUrl ? (
                                  <div className="w-10 h-10 shrink-0 overflow-hidden bg-[#ECE7DD]">
                                    <ArchiveImage
                                      src={src.thumbnailUrl}
                                      alt={src.title}
                                      loading="lazy"
                                      className="w-full h-full object-cover object-top"
                                    />
                                  </div>
                                ) : null}
                                <div className="min-w-0 flex-1">
                                  <div className="font-serif text-[11px] sm:text-[14px] text-[#252525] leading-tight truncate">
                                    {src.title}
                                  </div>
                                  {src.snippet && (
                                    <p className="text-[11px] text-[#6A655D] line-clamp-2 mt-0.5 leading-snug">
                                      {src.snippet}
                                    </p>
                                  )}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>
                ))
              )}

              <div ref={scrollEndRef} />
            </div>
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (sending) {
                stopGeneration();
              } else {
                submitPrompt(input);
              }
            }}
            className="px-3.5 sm:px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:pb-4 bg-[#FFFFFF] border-t border-[#E4E0D8] shrink-0"
          >
            <div className={fullScreen ? 'max-w-3xl mx-auto' : ''}>
              <div className="flex items-end gap-2 border border-[#D8D1C6] bg-[#FAF8F4] focus-within:border-[#9A846E] px-3 py-2">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (!sending) submitPrompt(input);
                    }
                  }}
                  maxLength={1500}
                  placeholder="Ask about a memory, song, or place..."
                  className="flex-1 min-w-0 bg-transparent text-base md:text-sm text-[#252525] placeholder:text-[#8E887E] resize-none focus:outline-none max-h-28 leading-snug"
                />
                {sending ? (
                  <button
                    type="button"
                    onClick={stopGeneration}
                    aria-label="Stop generating"
                    title="Stop response"
                    className="w-10 h-10 md:w-9 md:h-9 bg-[#7D2614] text-[#F5F2EC] flex items-center justify-center shrink-0 hover:bg-[#611D0E] cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    aria-label="Send question"
                    className="w-10 h-10 md:w-9 md:h-9 bg-[#252525] text-[#F5F2EC] flex items-center justify-center shrink-0 hover:bg-[#3B3833] disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-center sm:justify-between gap-2 text-[10.5px] text-[#8E887E] text-center">
                <span className="truncate">Grounded in public approved records</span>
                <span className="shrink-0">English · नेपाली</span>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
