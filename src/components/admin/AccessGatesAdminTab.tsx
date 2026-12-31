import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  KeyRound,
  Link2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  adminDeleteGate,
  adminDeletePayload,
  adminDeletePayloadBatch,
  adminListAccessData,
  adminSaveGate,
  adminSavePayloadBatch,
  adminTestMatch,
  type AdminGateRecord,
  type AdminPayloadRecord,
} from '../../lib/accessGateService';
import { loadExtendedAdminData, type ExtendedAdminData } from '../../lib/archiveService';
import { formatLifeDateLabel, loadLifeTimeline } from '../../lib/lifeTimelineService';
import type { AdminWorkspaceData } from '../../lib/memorialService';
import type { LifeEvent } from '../../types/memorial';
import { useAccessGate } from '../../context/AccessGateContext';
import {
  ACCESS_GATE_COLLECTIONS,
  TIMELINE_EARLY_LIFE_RECORD_ID,
  makeAccessPayloadDocId,
  type AccessGateAppearance,
  type AccessGateCollectionKey,
  type AccessGateScope,
  type AccessGateSensitivity,
  type AccessGateTestMatchResponse,
  type CloseFriendAttachment,
} from '../../types/accessGate';

interface AccessGatesAdminTabProps {
  workspace: AdminWorkspaceData | null;
  onFlash?: (msg: string) => void;
}

type SubTab = 'gates' | 'assign' | 'test';

interface GateFormState {
  id?: string;
  label: string;
  scope: AccessGateScope;
  groupKey: string;
  question: string;
  hint: string;
  noticeTitle: string;
  noticeBody: string;
  cooldownSeconds: number;
  maxAttempts: number;
  allowAiCheck: boolean;
  active: boolean;
  primaryAnswer: string;
  acceptedVariantsText: string;
  keywordsText: string;
  sensitivity: AccessGateSensitivity;
  aiContextNote: string;
}

const DEFAULT_GATE_FORM: GateFormState = {
  label: '',
  scope: 'item',
  groupKey: '',
  question: '',
  hint: '',
  noticeTitle: 'Close Friends & Relatives Only',
  noticeBody:
    'This section holds personal details reserved for close friends and relatives who knew him personally. Only the public version is shown until access is verified.',
  cooldownSeconds: 30,
  maxAttempts: 3,
  allowAiCheck: true,
  active: true,
  primaryAnswer: '',
  acceptedVariantsText: '',
  keywordsText: '',
  sensitivity: 'balanced',
  aiContextNote: '',
};

interface RecordOption {
  collection: AccessGateCollectionKey;
  id: string;
  title: string;
  subtitle?: string;
}

type BrowseCollectionFilter = 'all' | AccessGateCollectionKey;

export const AccessGatesAdminTab: React.FC<AccessGatesAdminTabProps> = ({
  workspace,
  onFlash,
}) => {
  const { refreshMeta } = useAccessGate();
  const [subTab, setSubTab] = useState<SubTab>('gates');
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [gates, setGates] = useState<AdminGateRecord[]>([]);
  const [payloads, setPayloads] = useState<AdminPayloadRecord[]>([]);
  const [extended, setExtended] = useState<ExtendedAdminData | null>(null);
  const [lifeEvents, setLifeEvents] = useState<LifeEvent[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Gate form state
  const [gateForm, setGateForm] = useState<GateFormState>(DEFAULT_GATE_FORM);

  // Assignment form state (supports multi-item atomic events, including across collections)
  const [assignCollection, setAssignCollection] = useState<BrowseCollectionFilter>('all');
  const [selectedTargets, setSelectedTargets] = useState<
    Array<{ collection: AccessGateCollectionKey; recordId: string }>
  >([]);
  const [itemSearchQuery, setItemSearchQuery] = useState('');
  const [manualRecordId, setManualRecordId] = useState('');
  const [eventLabel, setEventLabel] = useState('');
  const [editingEvent, setEditingEvent] = useState<{
    key: string;
    batchId?: string;
    label: string;
    originalPayloadIds: string[];
  } | null>(null);
  const [editingSingleItem, setEditingSingleItem] = useState(false);
  const [saveAsNewEvent, setSaveAsNewEvent] = useState(false);
  const [expandedEventKeys, setExpandedEventKeys] = useState<Set<string>>(() => new Set());
  const [confirmDeleteEventKey, setConfirmDeleteEventKey] = useState<string | null>(null);
  const [linkedGateFilter, setLinkedGateFilter] = useState('');
  const [assignGateId, setAssignGateId] = useState('');
  const [assignAppearance, setAssignAppearance] =
    useState<AccessGateAppearance>('public_plus_close');
  const [assignActive, setAssignActive] = useState(true);
  const [extendedStory, setExtendedStory] = useState('');
  const [personalNotes, setPersonalNotes] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [attachments, setAttachments] = useState<CloseFriendAttachment[]>([]);

  // Test match state
  const [testGateId, setTestGateId] = useState('');
  const [testSampleAnswer, setTestSampleAnswer] = useState('');
  const [testResult, setTestResult] = useState<AccessGateTestMatchResponse | null>(null);
  const [testing, setTesting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [accessRes, extRes, timelineRes] = await Promise.all([
        adminListAccessData(),
        loadExtendedAdminData().catch(() => null),
        loadLifeTimeline(true).catch(() => null),
      ]);
      setConfigured(accessRes.configured);
      setGates(accessRes.gates);
      setPayloads(accessRes.payloads);
      if (extRes) setExtended(extRes);
      if (timelineRes) setLifeEvents(timelineRes.events || []);
      if (!assignGateId && accessRes.gates[0]) {
        setAssignGateId(accessRes.gates[0].id);
      }
      if (!testGateId && accessRes.gates[0]) {
        setTestGateId(accessRes.gates[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load access gates.');
    } finally {
      setLoading(false);
    }
  }, [assignGateId, testGateId]);

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recordOptionsByCollection = useMemo<Record<AccessGateCollectionKey, RecordOption[]>>(() => {
    return {
      memories: (workspace?.memories || []).map((m) => ({
        collection: 'memories',
        id: m.id,
        title: m.title,
        subtitle: m.dateLabel || m.category,
      })),
      mediaItems: (extended?.mediaItems || []).map((m) => ({
        collection: 'mediaItems',
        id: m.id,
        title: m.title,
        subtitle: `${m.mediaType} · ${m.album || m.originalDate || ''}`,
      })),
      documents: (extended?.documents || []).map((d) => ({
        collection: 'documents',
        id: d.id,
        title: d.title,
        subtitle: d.collectionType,
      })),
      audioRecordings: (workspace?.audioRecordings || []).map((a) => ({
        collection: 'audioRecordings',
        id: a.id,
        title: a.title,
        subtitle: a.category,
      })),
      museumItems: (workspace?.museumItems || []).map((m) => ({
        collection: 'museumItems',
        id: m.id,
        title: m.title,
        subtitle: m.category || m.kind,
      })),
      conversations: (extended?.conversations || []).map((c) => ({
        collection: 'conversations',
        id: c.id,
        title: c.title,
        subtitle: c.platform,
      })),
      places: (extended?.places || []).map((p) => ({
        collection: 'places',
        id: p.id,
        title: p.name,
        subtitle: p.visitDate || p.description?.slice(0, 60) || 'Place',
      })),
      people: (extended?.people || []).map((p) => ({
        collection: 'people',
        id: p.id,
        title: p.displayName,
        subtitle: [p.category, p.relationship].filter(Boolean).join(' · ') || 'Person',
      })),
      favorites: (extended?.favorites || []).map((f) => ({
        collection: 'favorites',
        id: f.id,
        title: f.title,
        subtitle: f.kind,
      })),
      socialPosts: (extended?.socialPosts || []).map((s) => ({
        collection: 'socialPosts',
        id: s.id,
        title: s.title,
        subtitle: s.platform,
      })),
      sharedLinks: (extended?.sharedLinks || []).map((l) => ({
        collection: 'sharedLinks',
        id: l.id,
        title: l.title,
        subtitle: l.platform,
      })),
      quiltTiles: (workspace?.quiltTiles || []).map((q) => ({
        collection: 'quiltTiles',
        id: q.id,
        title: q.title || q.meaningfulWord || `Quilt Tile #${q.slotIndex + 1}`,
        subtitle: [q.tileType, q.contributorName].filter(Boolean).join(' · ') || 'Memory Quilt',
      })),
      gardenPlants: (workspace?.gardenPlants || []).map((g) => ({
        collection: 'gardenPlants',
        id: g.id,
        title: g.dedication || g.variety || g.species,
        subtitle: [g.species, g.contributorName].filter(Boolean).join(' · ') || 'Garden Plant',
      })),
      gardenEvents: (workspace?.gardenEvents || []).map((e) => ({
        collection: 'gardenEvents',
        id: e.id,
        title: e.title,
        subtitle: [e.dateLabel, e.location].filter(Boolean).join(' · ') || 'Garden Event',
      })),
      legacyInitiatives: (workspace?.legacyInitiatives || []).map((l) => ({
        collection: 'legacyInitiatives',
        id: l.id,
        title: l.title,
        subtitle: [l.category, l.statusLabel].filter(Boolean).join(' · ') || 'Legacy Initiative',
      })),
      tableEntries: (workspace?.tableEntries || []).map((t) => ({
        collection: 'tableEntries',
        id: t.id,
        title: t.title,
        subtitle: [t.category, t.contributorName].filter(Boolean).join(' · ') || 'Table Entry',
      })),
      reflections: (workspace?.reflections || []).map((r) => ({
        collection: 'reflections',
        id: r.id,
        title: r.title,
        subtitle: `Reflection #${r.orderIndex + 1}`,
      })),
      lifeEvents: [
        {
          collection: 'lifeEvents' as const,
          id: TIMELINE_EARLY_LIFE_RECORD_ID,
          title: 'Timeline — Up to Completed Higher Education (Blur Lock)',
          subtitle:
            'Blurs birth & entries through completed higher education; unlocking frees the whole timeline',
        },
        ...lifeEvents.map((ev) => ({
          collection: 'lifeEvents' as const,
          id: ev.id,
          title: ev.title,
          subtitle: [formatLifeDateLabel(ev), ev.location].filter(Boolean).join(' · ') || ev.category,
        })),
      ],
    };
  }, [workspace, extended, lifeEvents]);

  const allRecordOptions = useMemo<RecordOption[]>(() => {
    const out: RecordOption[] = [];
    for (const c of ACCESS_GATE_COLLECTIONS) {
      out.push(...(recordOptionsByCollection[c.key] || []));
    }
    return out;
  }, [recordOptionsByCollection]);

  const currentRecordOptions =
    assignCollection === 'all' ? allRecordOptions : recordOptionsByCollection[assignCollection] || [];

  const filteredRecordOptions = useMemo(() => {
    const q = itemSearchQuery.trim().toLowerCase();
    if (!q) return currentRecordOptions;
    return currentRecordOptions.filter((opt) => {
      const colLabel = (ACCESS_GATE_COLLECTIONS.find((c) => c.key === opt.collection)?.label || '').toLowerCase();
      return (
        opt.title.toLowerCase().includes(q) ||
        (opt.subtitle || '').toLowerCase().includes(q) ||
        colLabel.includes(q) ||
        opt.id.toLowerCase().includes(q)
      );
    });
  }, [currentRecordOptions, itemSearchQuery]);

  const recordTitleByKey = useMemo(() => {
    const m = new Map<string, string>();
    for (const [col, list] of Object.entries(recordOptionsByCollection)) {
      for (const opt of list) {
        m.set(`${col}::${opt.id}`, opt.title);
      }
    }
    return m;
  }, [recordOptionsByCollection]);

  const payloadByKey = useMemo(() => {
    const m = new Map<string, AdminPayloadRecord>();
    for (const p of payloads) {
      m.set(`${p.collection}::${p.recordId}`, p);
    }
    return m;
  }, [payloads]);

  const selectedKeySet = useMemo(() => {
    return new Set(selectedTargets.map((t) => `${t.collection}::${t.recordId}`));
  }, [selectedTargets]);

  const collectionLabelByKey = useMemo(() => {
    const m = new Map<AccessGateCollectionKey, string>();
    for (const c of ACCESS_GATE_COLLECTIONS) m.set(c.key, c.label);
    return m;
  }, []);

  const filteredPayloads = useMemo(() => {
    if (!linkedGateFilter) return payloads;
    return payloads.filter((p) => p.gateId === linkedGateFilter);
  }, [payloads, linkedGateFilter]);

  interface LinkedEventGroup {
    key: string;
    batchId?: string;
    label: string;
    gateId: string;
    appearance: AccessGateAppearance;
    active: boolean;
    teaserSummary: string;
    updatedAt: string;
    collectionsSummary: string;
    items: AdminPayloadRecord[];
  }

  const linkedEvents = useMemo<LinkedEventGroup[]>(() => {
    const groups = new Map<string, AdminPayloadRecord[]>();
    for (const p of filteredPayloads) {
      const dc = p.decryptedContent;
      const attSig = (dc.attachments || [])
        .map((a) => `${a.type}:${a.title}:${a.url}`)
        .join('|');
      const key = dc.batchId
        ? `batch:${dc.batchId}`
        : `legacy:${p.gateId}|${p.appearance}|${p.active}|${dc.dateLabel || ''}|${dc.locationLabel || ''}|${dc.extendedStory || ''}|${dc.personalNotes || ''}|${attSig}`;
      const list = groups.get(key);
      if (list) list.push(p);
      else groups.set(key, [p]);
    }

    const result: LinkedEventGroup[] = [];
    for (const [key, items] of groups.entries()) {
      const first = items[0];
      const dc = first.decryptedContent;
      const autoTitleParts = [dc.dateLabel, dc.locationLabel].filter(Boolean);
      const storySnippet = dc.extendedStory?.trim()
        ? dc.extendedStory.trim().slice(0, 42) + (dc.extendedStory.trim().length > 42 ? '…' : '')
        : '';
      const label =
        dc.batchLabel?.trim() ||
        (autoTitleParts.length > 0 ? autoTitleParts.join(' · ') : '') ||
        storySnippet ||
        (items.length === 1
          ? recordTitleByKey.get(`${first.collection}::${first.recordId}`) || first.recordId
          : first.teaserSummary || 'Linked group event');

      const colCounts = new Map<string, number>();
      let newestAt = '';
      for (const item of items) {
        const colLabel = collectionLabelByKey.get(item.collection) || item.collection;
        colCounts.set(colLabel, (colCounts.get(colLabel) || 0) + 1);
        if (item.updatedAt > newestAt) newestAt = item.updatedAt;
      }
      const collectionsSummary = Array.from(colCounts.entries())
        .map(([lbl, cnt]) => (colCounts.size > 1 ? `${cnt} ${lbl}` : lbl))
        .join(' · ');

      result.push({
        key,
        batchId: dc.batchId,
        label,
        gateId: first.gateId,
        appearance: first.appearance,
        active: first.active,
        teaserSummary: first.teaserSummary,
        updatedAt: newestAt,
        collectionsSummary,
        items,
      });
    }

    result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return result;
  }, [filteredPayloads, recordTitleByKey, collectionLabelByKey]);

  const toggleEventExpanded = (key: string) => {
    setExpandedEventKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleTarget = (collection: AccessGateCollectionKey, recordId: string) => {
    const key = `${collection}::${recordId}`;
    setSelectedTargets((prev) => {
      if (prev.some((t) => `${t.collection}::${t.recordId}` === key)) {
        return prev.filter((t) => `${t.collection}::${t.recordId}` !== key);
      }
      return [...prev, { collection, recordId }];
    });
  };

  const selectAllFiltered = () => {
    setSelectedTargets((prev) => {
      const existing = new Set(prev.map((t) => `${t.collection}::${t.recordId}`));
      const next = [...prev];
      for (const opt of filteredRecordOptions) {
        const key = `${opt.collection}::${opt.id}`;
        if (!existing.has(key)) {
          next.push({ collection: opt.collection, recordId: opt.id });
          existing.add(key);
        }
      }
      return next;
    });
  };

  const clearFilteredSelection = () => {
    const filteredKeys = new Set(filteredRecordOptions.map((opt) => `${opt.collection}::${opt.id}`));
    setSelectedTargets((prev) => prev.filter((t) => !filteredKeys.has(`${t.collection}::${t.recordId}`)));
  };

  const handleAddManualRecordId = () => {
    if (assignCollection === 'all') return;
    const trimmed = manualRecordId.trim();
    if (!trimmed) return;
    const key = `${assignCollection}::${trimmed}`;
    setSelectedTargets((prev) =>
      prev.some((t) => `${t.collection}::${t.recordId}` === key)
        ? prev
        : [...prev, { collection: assignCollection, recordId: trimmed }],
    );
    setManualRecordId('');
  };

  const handleSaveGate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await adminSaveGate({
        id: gateForm.id,
        label: gateForm.label.trim(),
        scope: gateForm.scope,
        groupKey: gateForm.scope === 'group' ? gateForm.groupKey.trim() : '',
        question: gateForm.question.trim(),
        hint: gateForm.hint.trim(),
        noticeTitle: gateForm.noticeTitle.trim(),
        noticeBody: gateForm.noticeBody.trim(),
        cooldownSeconds: Number(gateForm.cooldownSeconds) || 30,
        maxAttempts: Number(gateForm.maxAttempts) || 3,
        allowAiCheck: gateForm.allowAiCheck,
        active: gateForm.active,
        primaryAnswer: gateForm.primaryAnswer.trim(),
        acceptedVariants: gateForm.acceptedVariantsText
          .split(/[\n,]/)
          .map((s) => s.trim())
          .filter(Boolean),
        keywords: gateForm.keywordsText
          .split(/[\n,]/)
          .map((s) => s.trim())
          .filter(Boolean),
        sensitivity: gateForm.sensitivity,
        aiContextNote: gateForm.aiContextNote.trim(),
      });
      setGateForm(DEFAULT_GATE_FORM);
      await loadAll();
      await refreshMeta();
      onFlash?.('Question gate saved and encrypted on the server.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save question gate.');
    } finally {
      setSaving(false);
    }
  };

  const handleEditGate = (g: AdminGateRecord) => {
    setGateForm({
      id: g.id,
      label: g.label,
      scope: g.scope,
      groupKey: g.groupKey,
      question: g.question,
      hint: g.hint,
      noticeTitle: g.noticeTitle,
      noticeBody: g.noticeBody,
      cooldownSeconds: g.cooldownSeconds,
      maxAttempts: g.maxAttempts,
      allowAiCheck: g.allowAiCheck,
      active: g.active,
      primaryAnswer: g.secretMeta.primaryAnswer,
      acceptedVariantsText: g.secretMeta.acceptedVariants.join(', '),
      keywordsText: g.secretMeta.keywords.join(', '),
      sensitivity: g.secretMeta.sensitivity,
      aiContextNote: g.secretMeta.aiContextNote,
    });
    setSubTab('gates');
  };

  const handleDeleteGate = async (id: string) => {
    setError('');
    try {
      await adminDeleteGate(id);
      await loadAll();
      await refreshMeta();
      onFlash?.('Question gate removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete gate.');
    }
  };

  const resetAssignForm = () => {
    setSelectedTargets([]);
    setEventLabel('');
    setEditingEvent(null);
    setEditingSingleItem(false);
    setSaveAsNewEvent(false);
    setExtendedStory('');
    setPersonalNotes('');
    setDateLabel('');
    setLocationLabel('');
    setAttachments([]);
  };

  const handleEditEvent = (evt: LinkedEventGroup) => {
    const first = evt.items[0];
    setAssignCollection(first.collection);
    setSelectedTargets(evt.items.map((p) => ({ collection: p.collection, recordId: p.recordId })));
    setAssignGateId(evt.gateId);
    setAssignAppearance(evt.appearance);
    setAssignActive(evt.active);
    setEventLabel(first.decryptedContent.batchLabel || '');
    setExtendedStory(first.decryptedContent.extendedStory || '');
    setPersonalNotes(first.decryptedContent.personalNotes || '');
    setDateLabel(first.decryptedContent.dateLabel || '');
    setLocationLabel(first.decryptedContent.locationLabel || '');
    setAttachments(first.decryptedContent.attachments || []);
    setEditingEvent({
      key: evt.key,
      batchId: evt.batchId,
      label: evt.label,
      originalPayloadIds: evt.items.map((p) => p.id),
    });
    setEditingSingleItem(false);
    setSaveAsNewEvent(false);
    setSubTab('assign');
  };

  const handleEditSinglePayload = (p: AdminPayloadRecord) => {
    setAssignCollection(p.collection);
    setSelectedTargets([{ collection: p.collection, recordId: p.recordId }]);
    setAssignGateId(p.gateId);
    setAssignAppearance(p.appearance);
    setAssignActive(p.active);
    setEventLabel('');
    setExtendedStory(p.decryptedContent.extendedStory || '');
    setPersonalNotes(p.decryptedContent.personalNotes || '');
    setDateLabel(p.decryptedContent.dateLabel || '');
    setLocationLabel(p.decryptedContent.locationLabel || '');
    setAttachments(p.decryptedContent.attachments || []);
    setEditingEvent(null);
    setEditingSingleItem(true);
    setSaveAsNewEvent(false);
    setSubTab('assign');
  };

  const handleSavePayload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedTargets.length === 0 || !assignGateId) {
      setError('Select at least one item and an assigned question gate.');
      return;
    }
    setSaving(true);
    setError('');

    const content = {
      extendedStory: extendedStory.trim(),
      personalNotes: personalNotes.trim(),
      dateLabel: dateLabel.trim() || undefined,
      locationLabel: locationLabel.trim() || undefined,
      attachments: attachments.filter((a) => a.title.trim() && a.url.trim()),
    };

    const selectedDocIds = new Set(
      selectedTargets.map((t) => makeAccessPayloadDocId(t.collection, t.recordId)),
    );
    const shouldUpdateExistingEvent = Boolean(editingEvent && !saveAsNewEvent);
    const removePayloadIds =
      shouldUpdateExistingEvent && editingEvent
        ? editingEvent.originalPayloadIds.filter((id) => !selectedDocIds.has(id))
        : [];

    try {
      const res = await adminSavePayloadBatch({
        targets: selectedTargets,
        removePayloadIds: removePayloadIds.length > 0 ? removePayloadIds : undefined,
        gateId: assignGateId,
        appearance: assignAppearance,
        active: assignActive,
        batchId: shouldUpdateExistingEvent ? editingEvent?.batchId : undefined,
        batchLabel: eventLabel.trim() || undefined,
        content,
      });

      resetAssignForm();
      await loadAll();
      await refreshMeta();

      const removedNote =
        res.removedIds.length > 0 ? ` (${res.removedIds.length} removed from event)` : '';
      onFlash?.(
        res.count === 1
          ? `Saved 1 item as its own close-friends event${removedNote}.`
          : `Saved ${res.count} items together in 1 atomic event${removedNote}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save close-friends event.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (evt: LinkedEventGroup) => {
    setError('');
    setConfirmDeleteEventKey(null);
    try {
      const ids = evt.items.map((p) => p.id);
      const count = await adminDeletePayloadBatch(ids);
      if (editingEvent?.key === evt.key) {
        resetAssignForm();
      }
      await loadAll();
      await refreshMeta();
      onFlash?.(
        count === 1
          ? 'Removed 1 linked item.'
          : `Removed event (${count} linked items) atomically.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove linked event.');
    }
  };

  const handleDeletePayload = async (id: string) => {
    setError('');
    try {
      await adminDeletePayload(id);
      await loadAll();
      await refreshMeta();
      onFlash?.('Item gate assignment removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove assignment.');
    }
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const g = gates.find((x) => x.id === testGateId);
    if (!g) return;
    setTesting(true);
    setTestResult(null);
    setError('');
    try {
      const res = await adminTestMatch({
        question: g.question,
        sampleAnswer: testSampleAnswer.trim(),
        primaryAnswer: g.secretMeta.primaryAnswer,
        acceptedVariants: g.secretMeta.acceptedVariants,
        keywords: g.secretMeta.keywords,
        sensitivity: g.secretMeta.sensitivity,
        allowAiCheck: g.allowAiCheck,
        aiContextNote: g.secretMeta.aiContextNote,
      });
      setTestResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test failed.');
    } finally {
      setTesting(false);
    }
  };

  const addAttachmentRow = () => {
    setAttachments((prev) => [
      ...prev,
      {
        id: `att_${Date.now().toString(36)}_${prev.length}`,
        type: 'photo',
        title: '',
        url: '',
        caption: '',
      },
    ]);
  };

  const updateAttachment = (idx: number, patch: Partial<CloseFriendAttachment>) => {
    setAttachments((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const removeAttachment = (idx: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx));
  };

  const gateNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of gates) m.set(g.id, g.label);
    return m;
  }, [gates]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D8D1C6] pb-4">
        <div className="space-y-1">
          <h2 className="font-serif text-2xl sm:text-3xl text-[#232323]">
            Access &amp; Questions
          </h2>
          <p className="text-sm text-[#5E584F] max-w-2xl">
            Manage the two-tier Public vs. Close Friends &amp; Relatives experience. Expected
            answers and protected details are encrypted on the server and never exposed to public
            visitors.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 border border-[#CFC7BA] bg-[#FAF7F2] text-xs text-[#232323] hover:border-[#445648] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {!configured && (
        <div className="flex items-start gap-3 border border-[#D4A688] bg-[#FDF5EF] p-4 text-xs text-[#6E341A] leading-relaxed">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#A44A21]" />
          <div>
            <p className="font-medium">Server secret not set yet (ACCESS_GATE_SECRET)</p>
            <p className="mt-1">
              Right now the server is using a temporary in-memory key, so saved answers and
              protected content will not decrypt after a server restart. Add{' '}
              <code className="px-1 bg-white/70">ACCESS_GATE_SECRET</code> (any long random string)
              in Settings &rarr; Secrets before deploying permanently.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="border border-[#C9A79F] bg-[#F7EFED] px-4 py-3 text-xs text-[#6E2E23]">
          {error}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#D8D1C6]">
        {[
          { id: 'gates' as SubTab, label: 'Questions & Groups', icon: KeyRound },
          { id: 'assign' as SubTab, label: 'Assign to Items', icon: Link2 },
          { id: 'test' as SubTab, label: 'Test Match', icon: FlaskConical },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#445648] text-[#232323] font-medium'
                  : 'border-transparent text-[#6B655B] hover:text-[#232323]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Sub-tab 1: Questions & Groups */}
      {subTab === 'gates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveGate}
            className="lg:col-span-6 bg-[#FAF7F2] border border-[#D8D1C6] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl text-[#232323]">
                {gateForm.id ? 'Edit question gate' : 'Create question gate'}
              </h3>
              {gateForm.id && (
                <button
                  type="button"
                  onClick={() => setGateForm(DEFAULT_GATE_FORM)}
                  className="text-xs text-[#6B655B] underline cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">Admin label *</label>
                <input
                  required
                  value={gateForm.label}
                  onChange={(e) => setGateForm((f) => ({ ...f, label: e.target.value }))}
                  placeholder="e.g. Childhood home group"
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">Unlock scope</label>
                <select
                  value={gateForm.scope}
                  onChange={(e) =>
                    setGateForm((f) => ({ ...f, scope: e.target.value as AccessGateScope }))
                  }
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                >
                  <option value="item">Single item only</option>
                  <option value="group">Shared group unlock</option>
                </select>
              </div>
            </div>

            {gateForm.scope === 'group' && (
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">Group name *</label>
                <input
                  required
                  value={gateForm.groupKey}
                  onChange={(e) => setGateForm((f) => ({ ...f, groupKey: e.target.value }))}
                  placeholder="e.g. Family, College Friends, Pokhara Trip"
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-[#5E584F] mb-1">
                Verification question (shown to visitors) *
              </label>
              <textarea
                required
                rows={2}
                value={gateForm.question}
                onChange={(e) => setGateForm((f) => ({ ...f, question: e.target.value }))}
                placeholder="What nickname did close friends call him in college?"
                className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-[#5E584F] mb-1">Optional gentle hint</label>
              <input
                value={gateForm.hint}
                onChange={(e) => setGateForm((f) => ({ ...f, hint: e.target.value }))}
                placeholder="Short clue without giving away the answer"
                className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
              />
            </div>

            <div className="border-t border-[#D8D1C6] pt-3 space-y-3">
              <p className="text-xs font-medium text-[#445648]">
                Expected answers (encrypted on server — hidden from visitors)
              </p>
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">
                  Primary expected answer *
                </label>
                <input
                  required
                  value={gateForm.primaryAnswer}
                  onChange={(e) => setGateForm((f) => ({ ...f, primaryAnswer: e.target.value }))}
                  placeholder="Supports English, Nepali, or Romanized Nepali"
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">
                  Accepted variants (comma or newline separated)
                </label>
                <textarea
                  rows={2}
                  value={gateForm.acceptedVariantsText}
                  onChange={(e) =>
                    setGateForm((f) => ({ ...f, acceptedVariantsText: e.target.value }))
                  }
                  placeholder="e.g. Pokhara, Pokhra, पोखरा"
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">
                  Keywords (comma separated)
                </label>
                <input
                  value={gateForm.keywordsText}
                  onChange={(e) => setGateForm((f) => ({ ...f, keywordsText: e.target.value }))}
                  placeholder="e.g. lakeside, phewa, boat"
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-[#5E584F] mb-1">Match strictness</label>
                  <select
                    value={gateForm.sensitivity}
                    onChange={(e) =>
                      setGateForm((f) => ({
                        ...f,
                        sensitivity: e.target.value as AccessGateSensitivity,
                      }))
                    }
                    className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                  >
                    <option value="strict">Strict</option>
                    <option value="balanced">Balanced</option>
                    <option value="generous">Generous</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#5E584F] mb-1">Max tries</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={gateForm.maxAttempts}
                    onChange={(e) =>
                      setGateForm((f) => ({ ...f, maxAttempts: Number(e.target.value) || 3 }))
                    }
                    className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5E584F] mb-1">Pause (sec)</label>
                  <input
                    type="number"
                    min={10}
                    max={600}
                    value={gateForm.cooldownSeconds}
                    onChange={(e) =>
                      setGateForm((f) => ({ ...f, cooldownSeconds: Number(e.target.value) || 30 }))
                    }
                    className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">
                  Optional AI closeness note (admin-only context)
                </label>
                <input
                  value={gateForm.aiContextNote}
                  onChange={(e) => setGateForm((f) => ({ ...f, aiContextNote: e.target.value }))}
                  placeholder="e.g. Accept either short nickname or full Nepali spelling"
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                />
              </div>
            </div>

            <div className="border-t border-[#D8D1C6] pt-3 space-y-3">
              <p className="text-xs font-medium text-[#8B7460]">
                Notice shown to explain why this content is restricted
              </p>
              <input
                value={gateForm.noticeTitle}
                onChange={(e) => setGateForm((f) => ({ ...f, noticeTitle: e.target.value }))}
                placeholder="Close Friends & Relatives Only"
                className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
              />
              <textarea
                rows={2}
                value={gateForm.noticeBody}
                onChange={(e) => setGateForm((f) => ({ ...f, noticeBody: e.target.value }))}
                placeholder="Explain respectfully why non-close visitors cannot view these personal files."
                className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#3F3A34]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gateForm.allowAiCheck}
                  onChange={(e) => setGateForm((f) => ({ ...f, allowAiCheck: e.target.checked }))}
                />
                Enable AI closeness fallback check
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gateForm.active}
                  onChange={(e) => setGateForm((f) => ({ ...f, active: e.target.checked }))}
                />
                Active
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-[#445648] text-[#FAF7F2] text-sm hover:bg-[#37463A] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : gateForm.id ? 'Update gate' : 'Save gate'}
            </button>
          </form>

          {/* Existing gates list */}
          <div className="lg:col-span-6 space-y-3">
            <h3 className="font-serif text-xl text-[#232323]">
              Saved gates ({gates.length})
            </h3>
            {gates.length === 0 ? (
              <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-6 text-sm text-[#6B655B]">
                No close-friends questions yet. Create your first gate on the left.
              </div>
            ) : (
              gates.map((g) => (
                <div
                  key={g.id}
                  className="bg-white border border-[#D8D1C6] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-sm text-[#232323]">{g.label}</span>
                        <span className="text-[11px] text-[#617565]">
                          {g.scope === 'group' ? `Group: ${g.groupKey}` : 'Single item'}
                        </span>
                        {!g.active && (
                          <span className="text-[11px] text-[#8E3C2F]">Paused</span>
                        )}
                      </div>
                      <p className="font-serif text-lg text-[#2E2A25] mt-1">{g.question}</p>
                      {g.secretMeta.decryptError ? (
                        <p className="text-xs text-[#8E3C2F] mt-1">
                          Could not decrypt saved answer (check ACCESS_GATE_SECRET).
                        </p>
                      ) : (
                        <p className="text-xs text-[#6B655B] mt-1">
                          Encrypted answer set · {g.secretMeta.acceptedVariants.length} variants ·{' '}
                          {g.secretMeta.keywords.length} keywords ·{' '}
                          {g.allowAiCheck ? 'AI check on' : 'Fuzzy only'}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditGate(g)}
                        aria-label={`Edit ${g.label}`}
                        className="p-2 text-[#445648] hover:bg-[#F1ECE3] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteGate(g.id)}
                        aria-label={`Delete ${g.label}`}
                        className="p-2 text-[#8E3C2F] hover:bg-[#F7EFED] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Assign to Items */}
      {subTab === 'assign' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSavePayload}
            className="lg:col-span-7 bg-[#FAF7F2] border border-[#D8D1C6] p-5 space-y-4"
          >
            <h3 className="font-serif text-xl text-[#232323]">
              Link close-friends content to items
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">Question gate *</label>
                <select
                  required
                  value={assignGateId}
                  onChange={(e) => setAssignGateId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                >
                  <option value="">Choose a gate...</option>
                  {gates.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label} {g.scope === 'group' ? `(${g.groupKey})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">Browse archive collection</label>
                <select
                  value={assignCollection}
                  onChange={(e) => {
                    setAssignCollection(e.target.value as BrowseCollectionFilter);
                    setItemSearchQuery('');
                  }}
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                >
                  <option value="all">All uploaded content ({allRecordOptions.length})</option>
                  {ACCESS_GATE_COLLECTIONS.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label} ({(recordOptionsByCollection[c.key] || []).length})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs text-[#5E584F]">
                  Items to protect * — check one or more (you can switch collections to mix types)
                </label>
                <span className="text-xs font-medium text-[#445648] tabular-nums">
                  {selectedTargets.length} selected
                </span>
              </div>

              {selectedTargets.length > 0 && (
                <div className="bg-white border border-[#CFC7BA] p-2.5 flex flex-wrap items-center gap-1.5 max-h-28 overflow-y-auto">
                  {selectedTargets.map((target) => {
                    const key = `${target.collection}::${target.recordId}`;
                    const label = recordTitleByKey.get(key) || target.recordId;
                    return (
                      <span
                        key={key}
                        className="inline-flex items-center gap-1 bg-[#EFF5F0] border border-[#BFD0C1] text-[#26422C] text-[11px] px-2 py-0.5 max-w-full"
                      >
                        <span className="truncate max-w-[190px]">{label}</span>
                        <span className="text-[#5E7463] shrink-0">
                          ({collectionLabelByKey.get(target.collection) || target.collection})
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleTarget(target.collection, target.recordId)}
                          aria-label={`Remove ${label}`}
                          className="text-[#445648] hover:text-[#8E3C2F] cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setSelectedTargets([])}
                    className="text-[11px] text-[#8E3C2F] underline ml-auto cursor-pointer px-1"
                  >
                    Clear all
                  </button>
                </div>
              )}

              {currentRecordOptions.length > 0 ? (
                <div className="bg-white border border-[#CFC7BA]">
                  <div className="flex flex-wrap items-center gap-2 p-2 border-b border-[#E5DFD5]">
                    <div className="relative flex-1 min-w-[160px]">
                      <Search className="w-3.5 h-3.5 text-[#8A8277] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={itemSearchQuery}
                        onChange={(e) => setItemSearchQuery(e.target.value)}
                        placeholder={
                          assignCollection === 'all'
                            ? 'Search all uploaded content (people, places, photos, etc.)...'
                            : `Search ${collectionLabelByKey.get(assignCollection) || 'items'}...`
                        }
                        className="w-full pl-8 pr-2.5 py-1.5 bg-[#FAF7F2] border border-[#DDD6CA] text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={selectAllFiltered}
                      disabled={filteredRecordOptions.length === 0}
                      className="px-2 py-1 text-[11px] border border-[#CFC7BA] bg-[#FAF7F2] text-[#3F3A34] hover:bg-[#EFEAE0] disabled:opacity-40 cursor-pointer"
                    >
                      Select all ({filteredRecordOptions.length})
                    </button>
                    <button
                      type="button"
                      onClick={clearFilteredSelection}
                      disabled={filteredRecordOptions.length === 0}
                      className="px-2 py-1 text-[11px] border border-[#CFC7BA] bg-white text-[#6B655B] hover:bg-[#F5F1EA] disabled:opacity-40 cursor-pointer"
                    >
                      Unselect shown
                    </button>
                  </div>

                  <div className="max-h-64 overflow-y-auto divide-y divide-[#EFEAE0]">
                    {filteredRecordOptions.length === 0 ? (
                      <p className="p-3 text-xs text-[#6B655B]">
                        No items match &ldquo;{itemSearchQuery}&rdquo;.
                      </p>
                    ) : (
                      filteredRecordOptions.map((opt) => {
                        const key = `${opt.collection}::${opt.id}`;
                        const checked = selectedKeySet.has(key);
                        const existingPayload = payloadByKey.get(key);
                        const onSameGate = existingPayload && existingPayload.gateId === assignGateId;
                        const existingGateLabel = existingPayload
                          ? gateNameById.get(existingPayload.gateId) || existingPayload.gateId
                          : '';
                        const colLabel = collectionLabelByKey.get(opt.collection) || opt.collection;

                        return (
                          <label
                            key={key}
                            className={`flex items-start gap-2.5 px-3 py-2 cursor-pointer transition-colors ${
                              checked ? 'bg-[#EFF5F0]' : 'hover:bg-[#FAF7F2]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTarget(opt.collection, opt.id)}
                              className="mt-0.5 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-medium text-[#232323] truncate">
                                  {opt.title}
                                </span>
                                {existingPayload && (
                                  <span
                                    className={`text-[10px] shrink-0 ${
                                      onSameGate ? 'text-[#445648]' : 'text-[#8B7460]'
                                    }`}
                                  >
                                    {onSameGate
                                      ? 'Already on this gate'
                                      : `Currently: ${existingGateLabel}`}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[#6B655B] truncate">
                                {assignCollection === 'all' ? colLabel : ''}
                                {assignCollection === 'all' && opt.subtitle ? ' · ' : ''}
                                {opt.subtitle || ''}
                              </p>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : assignCollection === 'all' ? (
                <p className="p-3 bg-white border border-[#CFC7BA] text-xs text-[#6B655B]">
                  No uploaded records loaded yet.
                </p>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    value={manualRecordId}
                    onChange={(e) => setManualRecordId(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddManualRecordId();
                      }
                    }}
                    placeholder="No records loaded — enter a record ID"
                    className="flex-1 px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleAddManualRecordId}
                    className="px-3 py-2 border border-[#CFC7BA] bg-white text-xs text-[#232323] hover:bg-[#F5F1EA] cursor-pointer"
                  >
                    Add ID
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">How it appears publicly</label>
                <select
                  value={assignAppearance}
                  onChange={(e) => setAssignAppearance(e.target.value as AccessGateAppearance)}
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                >
                  <option value="public_plus_close">Public view + Close Friends tab</option>
                  <option value="close_preview_only">Preview notice only until unlocked</option>
                </select>
                <p className="mt-1 text-[11px] leading-snug text-[#6B655B]">
                  {assignAppearance === 'close_preview_only'
                    ? 'Hides the photo, video, file, or messages from strangers until they answer the question.'
                    : 'Strangers still see the public item; only the extra Close Friends tab is locked.'}
                </p>
              </div>
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">Event label (optional)</label>
                <input
                  value={eventLabel}
                  onChange={(e) => setEventLabel(e.target.value)}
                  placeholder="e.g. Hetauda picnic set"
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#3F3A34]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={assignActive}
                  onChange={(e) => setAssignActive(e.target.checked)}
                />
                Active
              </label>
              {editingEvent && (
                <label className="inline-flex items-center gap-2 cursor-pointer text-[#6B655B]">
                  <input
                    type="checkbox"
                    checked={saveAsNewEvent}
                    onChange={(e) => setSaveAsNewEvent(e.target.checked)}
                  />
                  Save as new separate event
                </label>
              )}
            </div>

            {(editingEvent || editingSingleItem) && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EFF5F0] border border-[#BFD0C1] px-3 py-2 text-xs text-[#26422C]">
                <span>
                  {editingEvent
                    ? saveAsNewEvent
                      ? `Copying "${editingEvent.label}" as a brand-new event (original stays unchanged).`
                      : `Editing event "${editingEvent.label}" (${editingEvent.originalPayloadIds.length} item${editingEvent.originalPayloadIds.length === 1 ? '' : 's'}) — changes apply atomically.`
                    : 'Editing 1 item — saving splits it into its own separate event without changing sibling items.'}
                </span>
                <button
                  type="button"
                  onClick={resetAssignForm}
                  className="text-[#445648] underline cursor-pointer shrink-0"
                >
                  Cancel edit
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">Extra date (optional)</label>
                <input
                  value={dateLabel}
                  onChange={(e) => setDateLabel(e.target.value)}
                  placeholder="e.g. Summer 2019"
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5E584F] mb-1">Extra location (optional)</label>
                <input
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                  placeholder="e.g. Family house, Lalitpur"
                  className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#5E584F] mb-1">
                Extended story (close friends &amp; relatives only)
              </label>
              <textarea
                rows={4}
                value={extendedStory}
                onChange={(e) => setExtendedStory(e.target.value)}
                placeholder="Write the personal details meant only for close friends and family..."
                className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-[#5E584F] mb-1">
                Personal notes (optional)
              </label>
              <textarea
                rows={2}
                value={personalNotes}
                onChange={(e) => setPersonalNotes(e.target.value)}
                placeholder="Private context or memories shared only after verification..."
                className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
              />
            </div>

            <div className="space-y-3 border-t border-[#D8D1C6] pt-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#445648]">
                  Protected attachments (photos, videos, audio, documents, links)
                </p>
                <button
                  type="button"
                  onClick={addAttachmentRow}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#CFC7BA] bg-white text-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add file/link
                </button>
              </div>
              {attachments.map((att, idx) => (
                <div
                  key={att.id}
                  className="bg-white border border-[#D8D1C6] p-3 space-y-2 relative"
                >
                  <button
                    type="button"
                    onClick={() => removeAttachment(idx)}
                    aria-label="Remove attachment"
                    className="absolute top-2 right-2 p-1 text-[#8E3C2F] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pr-6">
                    <select
                      value={att.type}
                      onChange={(e) =>
                        updateAttachment(idx, {
                          type: e.target.value as CloseFriendAttachment['type'],
                        })
                      }
                      className="px-2 py-1.5 border border-[#CFC7BA] text-xs"
                    >
                      <option value="photo">Photo</option>
                      <option value="video">Video</option>
                      <option value="audio">Audio</option>
                      <option value="document">Document</option>
                      <option value="link">Link</option>
                    </select>
                    <input
                      value={att.title}
                      onChange={(e) => updateAttachment(idx, { title: e.target.value })}
                      placeholder="Title"
                      className="sm:col-span-2 px-2 py-1.5 border border-[#CFC7BA] text-xs"
                    />
                  </div>
                  <input
                    value={att.url}
                    onChange={(e) => updateAttachment(idx, { url: e.target.value })}
                    placeholder="https://... or fsmedia:<id> or /assets/..."
                    className="w-full px-2 py-1.5 border border-[#CFC7BA] text-xs"
                  />
                  <input
                    value={att.caption || ''}
                    onChange={(e) => updateAttachment(idx, { caption: e.target.value })}
                    placeholder="Optional caption"
                    className="w-full px-2 py-1.5 border border-[#CFC7BA] text-xs"
                  />
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={saving || gates.length === 0 || selectedTargets.length === 0}
              className="px-5 py-2.5 bg-[#445648] text-[#FAF7F2] text-sm hover:bg-[#37463A] disabled:opacity-50 cursor-pointer"
            >
              {saving
                ? 'Saving atomically...'
                : editingEvent && !saveAsNewEvent
                  ? `Update event (${selectedTargets.length} item${selectedTargets.length === 1 ? '' : 's'})`
                  : selectedTargets.length > 1
                    ? `Save close-friends content (${selectedTargets.length} items as 1 event)`
                    : 'Save close-friends content'}
            </button>
          </form>

          {/* Existing atomic linked events (compact, collapsible) */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-serif text-xl text-[#232323]">
                  Linked events ({linkedEvents.length})
                </h3>
                <p className="text-[11px] text-[#6B655B] tabular-nums">
                  {filteredPayloads.length} linked item{filteredPayloads.length === 1 ? '' : 's'}
                  {linkedGateFilter ? ` of ${payloads.length}` : ''} · each save is 1 atomic event
                </p>
              </div>
              {gates.length > 0 && payloads.length > 0 && (
                <select
                  value={linkedGateFilter}
                  onChange={(e) => setLinkedGateFilter(e.target.value)}
                  aria-label="Filter linked events by gate"
                  className="px-2.5 py-1 bg-white border border-[#CFC7BA] text-xs"
                >
                  <option value="">All gates</option>
                  {gates.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {linkedEvents.length === 0 ? (
              <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-5 text-sm text-[#6B655B]">
                {linkedGateFilter
                  ? 'No events are linked to this gate yet.'
                  : 'No items have close-friends content attached yet.'}
              </div>
            ) : (
              linkedEvents.map((evt) => {
                const isExpanded = expandedEventKeys.has(evt.key);
                const isConfirmingDelete = confirmDeleteEventKey === evt.key;
                const isEditingThis = editingEvent?.key === evt.key;

                return (
                  <div
                    key={evt.key}
                    className={`bg-white border ${
                      isEditingThis ? 'border-[#445648]' : 'border-[#D8D1C6]'
                    }`}
                  >
                    {/* Compact event header row */}
                    <div className="flex items-center gap-2 px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleEventExpanded(evt.key)}
                        aria-label={isExpanded ? 'Collapse event items' : 'Expand event items'}
                        className="p-0.5 text-[#5E584F] hover:text-[#232323] cursor-pointer shrink-0"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleEventExpanded(evt.key)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Lock className="w-3 h-3 text-[#617565] shrink-0" />
                          <span className="text-sm font-medium text-[#232323] truncate">
                            {evt.label}
                          </span>
                          <span className="text-[11px] font-medium text-[#445648] shrink-0 tabular-nums">
                            ({evt.items.length})
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6B655B] truncate">
                          {gateNameById.get(evt.gateId) || evt.gateId} · {evt.collectionsSummary} ·{' '}
                          {evt.appearance === 'close_preview_only' ? 'Preview only' : 'Public + Tab'}
                          {!evt.active ? ' · Paused' : ''}
                        </p>
                      </button>

                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDeleteEvent(evt)}
                            className="px-2 py-1 bg-[#8E3C2F] text-white text-[11px] cursor-pointer"
                          >
                            Remove {evt.items.length}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEventKey(null)}
                            className="px-1.5 py-1 border border-[#CFC7BA] text-[11px] text-[#5E584F] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditEvent(evt)}
                            className="p-1.5 text-[#445648] hover:bg-[#F1ECE3] cursor-pointer"
                            aria-label={`Edit event ${evt.label}`}
                            title="Edit entire event atomically"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEventKey(evt.key)}
                            className="p-1.5 text-[#8E3C2F] hover:bg-[#F7EFED] cursor-pointer"
                            aria-label={`Remove event ${evt.label}`}
                            title="Remove entire event"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Expanded compact item rows */}
                    {isExpanded && (
                      <div className="border-t border-[#EAE4D9] bg-[#FAF7F2] divide-y divide-[#EAE4D9]">
                        {evt.items.map((p) => {
                          const itemTitle =
                            recordTitleByKey.get(`${p.collection}::${p.recordId}`) || p.recordId;
                          return (
                            <div
                              key={p.id}
                              className="flex items-center justify-between gap-2 px-3 py-1.5 pl-8"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-xs text-[#232323] truncate">{itemTitle}</p>
                                <p className="text-[10px] text-[#6B655B] truncate">
                                  {collectionLabelByKey.get(p.collection) || p.collection}
                                </p>
                              </div>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleEditSinglePayload(p)}
                                  className="p-1 text-[#445648] hover:bg-[#EAE4D9] cursor-pointer"
                                  aria-label={`Edit ${itemTitle} separately`}
                                  title="Edit this item separately (splits out)"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeletePayload(p.id)}
                                  className="p-1 text-[#8E3C2F] hover:bg-[#F7EFED] cursor-pointer"
                                  aria-label={`Remove ${itemTitle}`}
                                  title="Remove just this item"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 3: Test Match */}
      {subTab === 'test' && (
        <form
          onSubmit={handleRunTest}
          className="max-w-xl bg-[#FAF7F2] border border-[#D8D1C6] p-5 space-y-4"
        >
          <h3 className="font-serif text-xl text-[#232323]">Test answer matching</h3>
          <p className="text-xs text-[#5E584F]">
            Check how a visitor&rsquo;s answer (English, Nepali, or Romanized Nepali) is evaluated
            by the fuzzy matcher and optional AI closeness check.
          </p>
          <div>
            <label className="block text-xs text-[#5E584F] mb-1">Choose gate</label>
            <select
              required
              value={testGateId}
              onChange={(e) => setTestGateId(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
            >
              <option value="">Select a question gate...</option>
              {gates.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label} — {g.question}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#5E584F] mb-1">Sample visitor answer</label>
            <input
              required
              value={testSampleAnswer}
              onChange={(e) => setTestSampleAnswer(e.target.value)}
              placeholder="Try a typo, Romanized Nepali spelling, or close phrasing..."
              className="w-full px-3 py-2 bg-white border border-[#CFC7BA] text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={testing || !testGateId}
            className="px-5 py-2.5 bg-[#445648] text-[#FAF7F2] text-sm hover:bg-[#37463A] disabled:opacity-50 cursor-pointer"
          >
            {testing ? 'Checking...' : 'Run match test'}
          </button>

          {testResult && (
            <div
              className={`border p-4 text-sm space-y-1 ${
                testResult.matched
                  ? 'border-[#BFD0C1] bg-[#EFF5F0] text-[#26422C]'
                  : 'border-[#C9A79F] bg-[#F7EFED] text-[#6E2E23]'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {testResult.matched ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                <span>{testResult.matched ? 'Would Unlock' : 'Would Stay Locked'}</span>
              </div>
              <p className="text-xs">
                Method: {testResult.matchMethod} · Score: {Math.round(testResult.score * 100)}% ·
                AI used: {testResult.usedAi ? 'Yes' : 'No'}
              </p>
              {testResult.reason && <p className="text-xs pt-1">{testResult.reason}</p>}
            </div>
          )}
        </form>
      )}
    </div>
  );
};
