import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, MessageSquare, Shuffle } from 'lucide-react';
import { ItemAccessGateShell } from './access/CloseFriendsGateView';
import { loadConversationMessages } from '../lib/archiveService';
import { sanitizeExternalUrl } from '../lib/firebase';
import type { ArchivedConversation, ArchivedMessage, ChatPlatform, SectionId } from '../types/memorial';

interface ConversationsSectionProps {
  conversations: ArchivedConversation[];
  onNavigate: (section: SectionId) => void;
}

const PLATFORM_LABELS: Record<'all' | ChatPlatform, string> = {
  all: 'All platforms',
  messenger: 'Messenger',
  whatsapp: 'WhatsApp',
  viber: 'Viber',
  instagram: 'Instagram DM',
  sms: 'SMS',
  other: 'Other',
};

export function ConversationsSection({ conversations, onNavigate }: ConversationsSectionProps) {
  const [platformFilter, setPlatformFilter] = useState<'all' | ChatPlatform>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [participantFilter, setParticipantFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(conversations[0]?.id || '');
  const [messages, setMessages] = useState<ArchivedMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [msgError, setMsgError] = useState('');
  const [matchCursor, setMatchCursor] = useState(0);
  const [pastExcerpt, setPastExcerpt] = useState<{
    conversationTitle: string;
    platform: string;
    message: ArchivedMessage;
  } | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const filteredConversations = useMemo(() => {
    return conversations.filter((c) => {
      if (platformFilter !== 'all' && c.platform !== platformFilter) return false;
      if (groupFilter !== 'all' && c.groupType !== groupFilter) return false;
      if (participantFilter.trim()) {
        const term = participantFilter.trim().toLowerCase();
        if (!c.participants.some((p) => p.toLowerCase().includes(term))) return false;
      }
      if (dateFilter.trim()) {
        const hay = `${c.dateStart} ${c.dateEnd}`;
        if (!hay.includes(dateFilter.trim())) return false;
      }
      return true;
    });
  }, [conversations, platformFilter, groupFilter, participantFilter, dateFilter]);

  const activeConversation =
    filteredConversations.find((c) => c.id === selectedId) || filteredConversations[0] || null;

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!activeConversation) {
        setMessages([]);
        return;
      }
      setLoadingMsgs(true);
      setMsgError('');
      try {
        const rows = await loadConversationMessages(activeConversation.id);
        if (active) setMessages(rows);
      } catch (err) {
        if (active) setMsgError(err instanceof Error ? err.message : 'Unable to load messages.');
      } finally {
        if (active) setLoadingMsgs(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [activeConversation?.id]);

  const matchingIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages
      .filter((m) => m.text.toLowerCase().includes(q) || m.senderName.toLowerCase().includes(q))
      .map((m) => m.id);
  }, [messages, searchQuery]);

  const jumpToMatch = (dir: -1 | 1) => {
    if (matchingIds.length === 0) return;
    const next = (matchCursor + dir + matchingIds.length) % matchingIds.length;
    setMatchCursor(next);
    msgRefs.current[matchingIds[next]]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleRandomExcerpt = async () => {
    if (conversations.length === 0) return;
    const pickConv = conversations[Math.floor(Math.random() * conversations.length)];
    try {
      const rows = await loadConversationMessages(pickConv.id);
      const valid = rows.filter((m) => m.text.trim().length > 0);
      if (valid.length === 0) return;
      const msg = valid[Math.floor(Math.random() * valid.length)];
      setPastExcerpt({
        conversationTitle: pickConv.title,
        platform: PLATFORM_LABELS[pickConv.platform],
        message: msg,
      });
    } catch {
      setMsgError('Unable to load a random excerpt right now.');
    }
  };

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-4 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl mx-auto lg:mx-0">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Conversations & Messages
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              Conversations Kept Intact
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Unedited exchanges saved from Messenger, WhatsApp, Viber, Instagram DM, and SMS.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRandomExcerpt}
            disabled={conversations.length === 0}
            className="inline-flex items-center justify-center gap-2 px-5 min-h-[26px] sm:min-h-[44px] py-3 bg-[#232323] text-[#F5F1E9] text-sm hover:bg-[#3A3834] disabled:opacity-40 whitespace-nowrap w-full max-w-[260px] sm:w-auto sm:max-w-none cursor-pointer"
          >
            <Shuffle className="w-4 h-4" strokeWidth={1.5} />
            <span>A conversation from the past</span>
          </button>
        </div>
      </section>

      {pastExcerpt && (
        <section className="border-b border-[#D8D1C6] bg-[#EDE6DA]">
          <div className="max-w-4xl mx-auto px-4 sm:px-5 md:px-10 py-7 sm:py-8 space-y-3 text-center sm:text-left">
            <div className="text-xs text-[#6E5B4A] tabular-nums break-words">
              Random archived excerpt · {pastExcerpt.platform} · {pastExcerpt.conversationTitle}
              {pastExcerpt.message.timestampLabel ? ` · ${pastExcerpt.message.timestampLabel}` : ''}
            </div>
            <p className="font-serif text-xl sm:text-2xl text-[#232323] leading-relaxed whitespace-pre-line break-words">
              “{pastExcerpt.message.text}”
            </p>
            <p className="text-xs text-[#5E584F]">— {pastExcerpt.message.senderName} (original wording preserved verbatim)</p>
          </div>
        </section>
      )}

      <section className="max-w-[1320px] mx-auto px-4 sm:px-5 md:px-10 py-8 sm:py-10 space-y-8">
        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-center gap-3 pb-6 border-b border-[#D8D1C6]">
          <div className="w-fit max-w-full mx-auto sm:mx-0 flex items-center gap-1.5 overflow-x-auto touch-scroll pb-1 sm:pb-0 sm:flex-wrap">
            {(Object.keys(PLATFORM_LABELS) as ('all' | ChatPlatform)[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlatformFilter(p)}
                className={`px-3 min-h-[24px] sm:min-h-0 py-1.5 text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                  platformFilter === p
                    ? 'bg-[#232323] text-[#F5F1E9]'
                    : 'border border-[#D8D1C6] text-[#5E584F] hover:border-[#232323]'
                }`}
              >
                {PLATFORM_LABELS[p]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              aria-label="Filter by conversation type"
              className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 sm:py-1.5 text-xs w-full sm:w-auto"
            >
              <option value="all">All types</option>
              <option value="private">Private</option>
              <option value="group">Group</option>
              <option value="school">School friends</option>
              <option value="college">College friends</option>
              <option value="personal">Personal</option>
              <option value="planning">Shared planning</option>
            </select>
            <input
              value={participantFilter}
              onChange={(e) => setParticipantFilter(e.target.value)}
              placeholder="Participant..."
              className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 sm:py-1.5 text-xs w-full sm:w-40"
            />
            <input
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              placeholder="Year or date..."
              className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 sm:py-1.5 text-xs w-full sm:w-36 tabular-nums"
            />
          </div>
        </div>

        {conversations.length === 0 ? (
          <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 sm:p-10 md:p-14 text-center space-y-3 sm:space-y-4">
            <MessageSquare className="w-5 h-5 sm:w-6 sm:h-6 mx-auto text-[#8B7460]" strokeWidth={1.5} />
            <h2 className="font-serif text-[12px] sm:text-3xl leading-tight">No conversations added yet</h2>
            <p className="text-[9.5px] sm:text-sm text-[#5E584F] max-w-xl mx-auto leading-relaxed">
              Authorized Facebook Messenger JSON or WhatsApp exports imported by the curator appear here word for word with their original timestamps.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-sm cursor-pointer"
            >
              Open Data Importer
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Conversation Index */}
            <div className="lg:col-span-4 border border-[#D8D1C6] bg-[#FAF7F2] divide-y divide-[#E4DDD1]">
              {filteredConversations.map((conv) => {
                const active = conv.id === activeConversation?.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(conv.id);
                      setSearchQuery('');
                      setMatchCursor(0);
                    }}
                    className={`w-full text-center sm:text-left p-5 transition-colors cursor-pointer ${
                      active ? 'bg-[#EAE2D4]' : 'hover:bg-[#F3EDE3]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2 text-[11px] text-[#6E5B4A] tabular-nums">
                      <span>{PLATFORM_LABELS[conv.platform]} · {conv.groupType}</span>
                      <span>{conv.messageCount} msgs</span>
                    </div>
                    <div className="font-serif text-xl text-[#232323] mt-1">{conv.title}</div>
                    <div className="text-xs text-[#635D54] mt-1 truncate">
                      {conv.participants.join(', ') || 'Participants not listed'}
                    </div>
                    {(conv.dateStart || conv.dateEnd) && (
                      <div className="text-[11px] text-[#8B7460] tabular-nums mt-1">
                        {conv.dateStart} {conv.dateEnd && conv.dateEnd !== conv.dateStart ? `– ${conv.dateEnd}` : ''}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Reader Pane */}
            <div className="lg:col-span-8 border border-[#D8D1C6] bg-[#FAF7F2]">
              {activeConversation && (
                <>
                  <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#D8D1C6] space-y-3 text-center sm:text-left">
                    <div className="flex flex-col sm:flex-row sm:flex-wrap items-center sm:items-start justify-between gap-3 sm:gap-4">
                      <div className="min-w-0">
                        <h2 className="font-serif text-2xl sm:text-3xl break-words">{activeConversation.title}</h2>
                        <p className="text-xs text-[#6E5B4A] mt-0.5 tabular-nums">
                          Source: {activeConversation.sourceLabel || PLATFORM_LABELS[activeConversation.platform]} · {activeConversation.messageCount} preserved messages
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 w-full sm:w-auto">
                        <input
                          value={searchQuery}
                          onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setMatchCursor(0);
                          }}
                          placeholder="Search thread..."
                          className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-1.5 text-xs flex-1 sm:flex-none sm:w-44 min-w-0"
                        />
                        {matchingIds.length > 0 && (
                          <>
                            <span className="text-[11px] tabular-nums text-[#6E5B4A] shrink-0">
                              {matchCursor + 1}/{matchingIds.length}
                            </span>
                            <button type="button" onClick={() => jumpToMatch(-1)} className="min-w-[36px] min-h-[36px] flex items-center justify-center border border-[#D8D1C6] cursor-pointer shrink-0" aria-label="Previous match">
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={() => jumpToMatch(1)} className="min-w-[36px] min-h-[36px] flex items-center justify-center border border-[#D8D1C6] cursor-pointer shrink-0" aria-label="Next match">
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {activeConversation.description && (
                      <p className="text-xs text-[#5E584F] leading-relaxed">{activeConversation.description}</p>
                    )}
                  </div>

                  <ItemAccessGateShell
                    collection="conversations"
                    recordId={activeConversation.id}
                    className="p-4 sm:p-6"
                  >
                    <div className="max-h-[68dvh] md:max-h-[600px] overflow-y-auto touch-scroll space-y-4">
                      {loadingMsgs && <p className="text-xs text-[#6E5B4A]">Loading original message sequence...</p>}
                      {msgError && <p className="text-xs text-[#8C2D19]">{msgError}</p>}
                      {!loadingMsgs && messages.length === 0 && (
                        <p className="text-sm text-[#5E584F] italic">No messages stored for this thread.</p>
                      )}
                      {messages.map((msg) => {
                        const isMatch = matchingIds.includes(msg.id);
                        return (
                          <div
                            key={msg.id}
                            ref={(el) => {
                              msgRefs.current[msg.id] = el;
                            }}
                            className={`p-4 border transition-colors ${
                              isMatch
                                ? 'border-[#617565] bg-[#E8EFE9]'
                                : 'border-[#E6DFD3] bg-[#F5F1E9]'
                            }`}
                          >
                            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                              <span className="font-medium text-[#232323]">{msg.senderName}</span>
                              <span className="text-[#8B7460] tabular-nums">
                                {msg.timestampLabel || 'Timestamp unavailable'}
                              </span>
                            </div>
                            <p className="text-sm text-[#38342E] mt-1.5 leading-relaxed whitespace-pre-line">
                              {msg.text}
                            </p>
                            {sanitizeExternalUrl(msg.attachmentUrl) && (
                              <a
                                href={sanitizeExternalUrl(msg.attachmentUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                referrerPolicy="no-referrer"
                                className="inline-flex items-center gap-1.5 text-xs text-[#445648] underline underline-offset-4 mt-2"
                              >
                                <ExternalLink className="w-3 h-3" /> Open archived attachment ({msg.attachmentType})
                              </a>
                            )}
                            {msg.reactionLabel && (
                              <div className="text-xs text-[#6E5B4A] mt-2">Reactions: {msg.reactionLabel}</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </ItemAccessGateShell>
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
