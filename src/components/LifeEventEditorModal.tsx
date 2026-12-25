import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  CURATED_MUSEUM_PALETTE,
  DATE_PRECISION_LABELS,
  IMPORTANCE_LABELS,
  LIFE_CATEGORY_OPTIONS,
  SOURCE_TYPE_LABELS,
  SUGGESTED_LIFE_CHAPTERS,
  VERIFICATION_LABELS,
  VISIBILITY_LABELS,
  createLifeChapter,
  createLifeEvent,
  deleteLifeChapter,
  deleteLifeEvent,
  getCategoryMeta,
  getReadableBoxTokens,
  isEndDateBeforeStart,
  loadLifeEventAdminNote,
  saveLifeEventAdminNote,
  suggestChapterIdForDate,
  updateLifeChapter,
  updateLifeEvent,
  validateMuseumColorContrast,
  type LifeEventInput,
} from '../lib/lifeTimelineService';
import type {
  LifeCategoryAppearanceState,
  LifeChapter,
  LifeEvent,
  LifeEventCategory,
  LifeEventDatePrecision,
  LifeEventImportance,
  LifeEventSourceType,
  LifeEventVerification,
  LifeEventVisibility,
} from '../types/memorial';
import { LifeMarkerNode } from './LifeEventIcon';

const ACCENT_SWATCHES = CURATED_MUSEUM_PALETTE.map((c) => c.hex);

export interface LifeEventEditorPreset {
  dateStart?: string;
  datePrecision?: LifeEventDatePrecision;
  chapterId?: string;
  category?: LifeEventCategory;
  importance?: LifeEventImportance;
  displayOrder?: number;
  isLifePeriod?: boolean;
}

interface LifeEventEditorModalProps {
  open: boolean;
  editingEvent: LifeEvent | null;
  preset?: LifeEventEditorPreset | null;
  chapters: LifeChapter[];
  appearance: LifeCategoryAppearanceState;
  userUid: string;
  onClose: () => void;
  onSaved: (message: string) => void;
  onDeleted: () => void;
}

const EMPTY_FORM: LifeEventInput = {
  title: '',
  description: '',
  category: 'personal_milestone',
  customCategoryLabel: '',
  accentColor: '',
  importance: 'important',
  dateStart: '',
  dateEnd: '',
  datePrecision: 'exact',
  isDateApproximate: false,
  isOpenEnded: false,
  isLifePeriod: false,
  chapterId: '',
  location: '',
  sourceType: 'family',
  sourceDescription: '',
  verificationStatus: 'verified',
  visibility: 'public',
  displayOrder: 0,
  archiveLinkLabel: '',
  archiveLinkQuery: '',
};

export function LifeEventEditorModal({
  open,
  editingEvent,
  preset,
  chapters,
  appearance,
  userUid,
  onClose,
  onSaved,
  onDeleted,
}: LifeEventEditorModalProps) {
  const [form, setForm] = useState<LifeEventInput>(EMPTY_FORM);
  const [adminNote, setAdminNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [chapterManuallyPicked, setChapterManuallyPicked] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);
    setAdminNote('');

    if (editingEvent) {
      setForm({
        title: editingEvent.title,
        description: editingEvent.description,
        category: editingEvent.category,
        customCategoryLabel: editingEvent.customCategoryLabel,
        accentColor: editingEvent.accentColor,
        importance: editingEvent.importance,
        dateStart: editingEvent.dateStart,
        dateEnd: editingEvent.dateEnd,
        datePrecision: editingEvent.datePrecision,
        isDateApproximate: editingEvent.isDateApproximate,
        isOpenEnded: editingEvent.isOpenEnded,
        isLifePeriod: editingEvent.isLifePeriod,
        chapterId: editingEvent.chapterId,
        location: editingEvent.location,
        sourceType: editingEvent.sourceType,
        sourceDescription: editingEvent.sourceDescription,
        verificationStatus: editingEvent.verificationStatus,
        visibility: editingEvent.visibility,
        displayOrder: editingEvent.displayOrder,
        archiveLinkLabel: editingEvent.archiveLinkLabel,
        archiveLinkQuery: editingEvent.archiveLinkQuery,
      });
      setChapterManuallyPicked(Boolean(editingEvent.chapterId));
      loadLifeEventAdminNote(editingEvent.id)
        .then((n) => setAdminNote(n))
        .catch(() => setAdminNote(''));
    } else {
      setForm({
        ...EMPTY_FORM,
        dateStart: preset?.dateStart ?? '',
        datePrecision: preset?.datePrecision ?? 'exact',
        chapterId: preset?.chapterId ?? '',
        category: preset?.category ?? 'personal_milestone',
        importance: preset?.importance ?? 'important',
        displayOrder: preset?.displayOrder ?? 0,
        isLifePeriod: preset?.isLifePeriod ?? false,
      });
      setChapterManuallyPicked(Boolean(preset?.chapterId));
    }
  }, [open, editingEvent, preset]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isUnknownDate = form.datePrecision === 'unknown';
  const showEndDate =
    !isUnknownDate && !form.isOpenEnded && (form.datePrecision === 'range' || form.isLifePeriod);

  const dateValidationError =
    !isUnknownDate && !form.isOpenEnded && form.dateStart && form.dateEnd && isEndDateBeforeStart(form.dateStart, form.dateEnd)
      ? 'End date cannot be earlier than start date.'
      : '';

  const handleStartDateChange = (val: string) => {
    setForm((prev) => {
      const next = { ...prev, dateStart: val };
      if (!chapterManuallyPicked && val.length >= 4) {
        const suggested = suggestChapterIdForDate(val, chapters);
        if (suggested) next.chapterId = suggested;
      }
      return next;
    });
  };

  const resolvedMeta = getCategoryMeta(
    {
      category: form.category,
      customCategoryLabel: form.customCategoryLabel,
      accentColor: form.accentColor,
    },
    appearance,
  );
  const overrideContrast = form.accentColor
    ? validateMuseumColorContrast(form.accentColor)
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!form.title.trim()) {
      setError('Please enter a title for this life event.');
      return;
    }
    if (form.category === 'custom' && !form.customCategoryLabel.trim()) {
      setError('Please enter a label for your custom category.');
      return;
    }
    if (form.accentColor && overrideContrast && !overrideContrast.valid) {
      setError(overrideContrast.warning);
      return;
    }
    if (dateValidationError) {
      setError(dateValidationError);
      return;
    }

    setSaving(true);
    try {
      let targetEventId = editingEvent?.id || '';
      if (editingEvent) {
        await updateLifeEvent(editingEvent.id, form);
      } else {
        const created = await createLifeEvent(form, userUid);
        targetEventId = created.id;
      }
      if (targetEventId) {
        await saveLifeEventAdminNote(targetEventId, adminNote, userUid);
      }
      onSaved(
        editingEvent
          ? form.datePrecision === 'unknown' || !form.dateStart
            ? 'Life event updated and placed in Events Awaiting a Date.'
            : 'Life event updated and positioned chronologically.'
          : form.datePrecision === 'unknown' || !form.dateStart
            ? 'Life event added to Events Awaiting a Date.'
            : 'Life event added and placed chronologically.',
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save life event.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingEvent) return;
    setDeleting(true);
    setError('');
    try {
      await deleteLifeEvent(editingEvent.id);
      onDeleted();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete life event.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-[#232323]/45 backdrop-blur-[3px] p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="life-event-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-3xl bg-[#FAF7F2] border border-[#D8D1C6] shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 px-6 sm:px-8 py-5 border-b border-[#E3DBD0] bg-[#F5F1E9]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#8B7460]">
              Biographical Chronology
            </p>
            <h2
              id="life-event-editor-title"
              className="font-serif text-2xl sm:text-3xl text-[#232323] mt-0.5"
            >
              {editingEvent ? 'Edit Life Event' : 'Add Life Event'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="p-2 text-[#6B645B] hover:text-[#232323] hover:bg-[#EAE3D8] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 sm:px-8 py-6 space-y-6 max-h-[78vh] overflow-y-auto">
          {error && (
            <div className="border border-[#B98276] bg-[#F8EEEC] text-[#6E362B] px-4 py-3 text-sm">
              {error}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
              Event Title <span className="text-[#8B5E52]">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., Began university studies in architecture"
              className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3.5 py-2.5 text-[#232323] text-sm focus:outline-none focus:border-[#617565]"
            />
          </div>

          {/* Category + Importance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
                Event Category
              </label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    category: e.target.value as LifeEventCategory,
                    importance:
                      e.target.value === 'life_beginning' || e.target.value === 'end_of_life'
                        ? 'major'
                        : p.importance,
                  }))
                }
                className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2.5 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
              >
                {LIFE_CATEGORY_OPTIONS.map((opt) => {
                  const configuredLabel =
                    opt.id !== 'custom'
                      ? appearance.categories[opt.id]?.label || opt.label
                      : opt.label;
                  return (
                    <option key={opt.id} value={opt.id}>
                      {configuredLabel}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
                Importance Level
              </label>
              <select
                value={form.importance}
                onChange={(e) =>
                  setForm((p) => ({ ...p, importance: e.target.value as LifeEventImportance }))
                }
                className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2.5 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
              >
                {(Object.keys(IMPORTANCE_LABELS) as LifeEventImportance[]).map((k) => (
                  <option key={k} value={k}>
                    {IMPORTANCE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {form.category === 'custom' && (
            <div className="space-y-2.5">
              {appearance.customCategories.length > 0 && (
                <div>
                  <span className="block text-[10px] uppercase tracking-[0.16em] text-[#7D7569] mb-1.5">
                    Saved Custom Categories
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {appearance.customCategories.map((c) => {
                      const selected =
                        form.customCategoryLabel.trim().toLowerCase() ===
                        c.label.trim().toLowerCase();
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            setForm((p) => ({ ...p, customCategoryLabel: c.label }))
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border rounded-[4px] transition-colors cursor-pointer ${
                            selected
                              ? 'border-[#232323] bg-[#EAE3D8] text-[#232323]'
                              : 'border-[#D8D1C6] bg-[#FCFBF8] text-[#5C554C] hover:bg-[#EFE8DC]'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: c.color }}
                          />
                          <span>{c.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div>
                <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
                  Custom Category Label <span className="text-[#8B5E52]">*</span>
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={form.customCategoryLabel}
                  onChange={(e) => setForm((p) => ({ ...p, customCategoryLabel: e.target.value }))}
                  placeholder="e.g., Community Service, Creative Practice"
                  className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3.5 py-2.5 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
                />
              </div>
            </div>
          )}

          {/* Category Inheritance vs Individual Event Color Override */}
          <div className="p-4 bg-[#FCFBF8] border border-[#DDD5C8] rounded-[4px] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[4px] bg-[#F5F1E9] border border-[#E4DDD2] flex items-center justify-center shrink-0">
                  <LifeMarkerNode
                    category={form.category}
                    title={form.title}
                    color={
                      overrideContrast && !overrideContrast.valid
                        ? resolvedMeta.inheritedColor
                        : resolvedMeta.color
                    }
                    shape={resolvedMeta.shape}
                    iconKey={resolvedMeta.icon}
                    importance={form.importance}
                    compactPreview
                  />
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#685545] font-medium">
                    Color &amp; Marker Appearance
                  </p>
                  <p className="text-xs text-[#5C554C] mt-0.5">
                    {form.accentColor ? (
                      <>
                        Individual color override{' '}
                        <span className="font-mono text-[#232323]">{form.accentColor}</span>
                      </>
                    ) : (
                      <>
                        Inheriting <span className="font-medium">{resolvedMeta.inheritedLabel}</span>{' '}
                        <span className="font-mono text-[#6B645B]">
                          ({resolvedMeta.inheritedColor})
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              {form.accentColor && (
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, accentColor: '' }))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-[#D8D1C6] rounded-[4px] text-[#4C463E] hover:bg-[#EFE8DC] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset to category default
                </button>
              )}
            </div>

            {(() => {
              const boxColor =
                overrideContrast && !overrideContrast.valid
                  ? resolvedMeta.inheritedColor
                  : resolvedMeta.color;
              const boxTokens = getReadableBoxTokens(boxColor);
              return (
                <div
                  className="px-4 py-3 rounded-[4px] border transition-colors"
                  style={{
                    backgroundColor: boxTokens.surfaceBg,
                    borderColor: boxTokens.badgeBorder,
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono" style={{ color: boxTokens.metaColor }}>
                      {form.dateStart || '1994'}
                    </span>
                    <span className="font-medium" style={{ color: boxTokens.metaColor }}>
                      {resolvedMeta.label}
                    </span>
                  </div>
                  <p className="font-serif text-lg mt-0.5 leading-snug" style={{ color: boxTokens.titleColor }}>
                    {form.title.trim() || 'Preview of colored timeline box'}
                  </p>
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, accentColor: '' }))}
                className={`px-2.5 py-1 text-[11px] border rounded-[4px] transition-colors cursor-pointer ${
                  !form.accentColor
                    ? 'border-[#232323] bg-[#EAE3D8] text-[#232323] font-medium'
                    : 'border-[#D8D1C6] bg-[#FAF7F2] text-[#6B645B]'
                }`}
              >
                Use Category Color
              </button>
              {ACCENT_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, accentColor: swatch }))}
                  aria-label={`Override event color with ${swatch}`}
                  className={`w-6 h-6 rounded-full border transition-transform cursor-pointer ${
                    form.accentColor.toUpperCase() === swatch.toUpperCase()
                      ? 'border-[#232323] scale-115'
                      : 'border-[#D8D1C6]'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
              <div className="flex items-center gap-1.5 ml-auto">
                <input
                  type="color"
                  value={
                    /^#[0-9a-fA-F]{6}$/.test(form.accentColor)
                      ? form.accentColor
                      : resolvedMeta.inheritedColor
                  }
                  onChange={(e) =>
                    setForm((p) => ({ ...p, accentColor: e.target.value.toUpperCase() }))
                  }
                  aria-label="Custom individual event color picker"
                  className="w-7 h-7 p-0.5 bg-[#FAF7F2] border border-[#D8D1C6] cursor-pointer"
                />
                <input
                  type="text"
                  maxLength={7}
                  value={form.accentColor}
                  placeholder={resolvedMeta.inheritedColor}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, accentColor: e.target.value.toUpperCase() }))
                  }
                  aria-label="Custom hex color override"
                  className="w-24 bg-[#FAF7F2] border border-[#D8D1C6] px-2 py-1 text-xs font-mono text-[#232323] focus:outline-none focus:border-[#617565]"
                />
              </div>
            </div>

            {overrideContrast?.warning && (
              <p
                className={`inline-flex items-center gap-1 text-[11px] ${
                  !overrideContrast.valid ? 'text-[#8E3C2F]' : 'text-[#8C6429]'
                }`}
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>{overrideContrast.warning}</span>
              </p>
            )}
          </div>

          {/* Date & Precision */}
          <div className="p-4 sm:p-5 bg-[#F2ECE2]/75 border border-[#DDD5C8] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#685545] font-medium">
                Date & Chronological Placement
              </p>
              <span className="text-[11px] text-[#7D7569]">
                Automatically placed in chronological order
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.15em] text-[#685545] mb-1">
                  Date Precision
                </label>
                <select
                  value={form.datePrecision}
                  onChange={(e) => {
                    const nextPrecision = e.target.value as LifeEventDatePrecision;
                    setForm((p) => ({
                      ...p,
                      datePrecision: nextPrecision,
                      isDateApproximate: nextPrecision === 'approximate' ? true : p.isDateApproximate,
                      dateStart: nextPrecision === 'unknown' ? '' : p.dateStart,
                      dateEnd: nextPrecision === 'unknown' ? '' : p.dateEnd,
                      isOpenEnded: nextPrecision === 'unknown' ? false : p.isOpenEnded,
                    }));
                  }}
                  className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
                >
                  {(Object.keys(DATE_PRECISION_LABELS) as LifeEventDatePrecision[]).map((k) => (
                    <option key={k} value={k}>
                      {DATE_PRECISION_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              {!isUnknownDate && (
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.15em] text-[#685545] mb-1">
                    {showEndDate || form.isOpenEnded ? 'Start Date' : 'Date'} (YYYY, YYYY-MM, or YYYY-MM-DD)
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={form.dateStart}
                    onChange={(e) => handleStartDateChange(e.target.value)}
                    placeholder={
                      form.datePrecision === 'year'
                        ? '1994'
                        : form.datePrecision === 'month_year'
                          ? '1994-06'
                          : '1994-06-15'
                    }
                    className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323] tabular-nums focus:outline-none focus:border-[#617565]"
                  />
                </div>
              )}

              {showEndDate && (
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.15em] text-[#685545] mb-1">
                    End Date (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={form.dateEnd}
                    onChange={(e) => setForm((p) => ({ ...p, dateEnd: e.target.value }))}
                    placeholder="1998-05"
                    className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323] tabular-nums focus:outline-none focus:border-[#617565]"
                  />
                </div>
              )}
            </div>

            {dateValidationError && (
              <p className="text-xs text-[#8E3C2F]">{dateValidationError}</p>
            )}

            {isUnknownDate ? (
              <p className="text-xs text-[#6B645B] italic">
                This event will be preserved inside &ldquo;Events Awaiting a Date&rdquo;. Adding a date later will move it automatically into the timeline.
              </p>
            ) : (
              <div className="flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#4C463E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isDateApproximate || form.datePrecision === 'approximate'}
                    disabled={form.datePrecision === 'approximate'}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, isDateApproximate: e.target.checked }))
                    }
                    className="accent-[#617565]"
                  />
                  Mark as approximate
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#4C463E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isLifePeriod}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        isLifePeriod: e.target.checked,
                        datePrecision:
                          e.target.checked && p.datePrecision !== 'range'
                            ? 'range'
                            : p.datePrecision,
                      }))
                    }
                    className="accent-[#617565]"
                  />
                  Display as continuous life period
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#4C463E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isOpenEnded}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        isOpenEnded: e.target.checked,
                        dateEnd: e.target.checked ? '' : p.dateEnd,
                      }))
                    }
                    className="accent-[#617565]"
                  />
                  Open-ended / Ongoing period
                </label>
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
              Description
            </label>
            <textarea
              rows={4}
              maxLength={4000}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Write a clear, respectful biographical account of this moment or period. Do not invent unknown details."
              className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3.5 py-2.5 text-sm text-[#232323] leading-relaxed focus:outline-none focus:border-[#617565]"
            />
          </div>

          {/* Location + Chapter */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
                Location (optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={form.location}
                onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                placeholder="City, institution, or place"
                className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3.5 py-2.5 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
                Life Chapter
              </label>
              <select
                value={form.chapterId}
                onChange={(e) => {
                  setChapterManuallyPicked(true);
                  setForm((p) => ({ ...p, chapterId: e.target.value }));
                }}
                className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2.5 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
              >
                <option value="">No specific chapter (chronological)</option>
                {chapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Source & Verification */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
                Source Type
              </label>
              <select
                value={form.sourceType}
                onChange={(e) =>
                  setForm((p) => ({ ...p, sourceType: e.target.value as LifeEventSourceType }))
                }
                className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2.5 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
              >
                {(Object.keys(SOURCE_TYPE_LABELS) as LifeEventSourceType[]).map((k) => (
                  <option key={k} value={k}>
                    {SOURCE_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
                Verification Status
              </label>
              <select
                value={form.verificationStatus}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    verificationStatus: e.target.value as LifeEventVerification,
                  }))
                }
                className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2.5 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
              >
                {(Object.keys(VERIFICATION_LABELS) as LifeEventVerification[]).map((k) => (
                  <option key={k} value={k}>
                    {VERIFICATION_LABELS[k].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
              Source & Historical Context (shown in details)
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={form.sourceDescription}
              onChange={(e) => setForm((p) => ({ ...p, sourceDescription: e.target.value }))}
              placeholder="e.g., Confirmed via graduation transcript and family recollections."
              className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3.5 py-2 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
            />
          </div>

          {/* Visibility + Display order */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
                Visibility
              </label>
              <select
                value={form.visibility}
                onChange={(e) =>
                  setForm((p) => ({ ...p, visibility: e.target.value as LifeEventVisibility }))
                }
                className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2.5 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
              >
                {(Object.keys(VISIBILITY_LABELS) as LifeEventVisibility[]).map((k) => (
                  <option key={k} value={k}>
                    {VISIBILITY_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
                Same-Date Tie-Break Order
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={form.displayOrder}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    displayOrder: Number.parseInt(e.target.value, 10) || 0,
                  }))
                }
                className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3.5 py-2.5 text-sm text-[#232323] tabular-nums focus:outline-none focus:border-[#617565]"
              />
            </div>
          </div>

          {/* Optional Text-Only Link to Memory Archive Wall */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E6DFD3]">
            <div>
              <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
                Optional Archive Link Text
              </label>
              <input
                type="text"
                maxLength={120}
                value={form.archiveLinkLabel}
                onChange={(e) => setForm((p) => ({ ...p, archiveLinkLabel: e.target.value }))}
                placeholder="e.g., View related records in Memory Archive"
                className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3.5 py-2 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1.5">
                Archive Search Term (optional)
              </label>
              <input
                type="text"
                maxLength={120}
                value={form.archiveLinkQuery}
                onChange={(e) => setForm((p) => ({ ...p, archiveLinkQuery: e.target.value }))}
                placeholder="Leave blank to open Memory Wall"
                className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3.5 py-2 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
              />
            </div>
          </div>

          {/* Private Admin-Only Note (stored in /adminMeta/notes subcollection) */}
          <div className="p-4 bg-[#EFECE6]/80 border border-[#D5CEC2]">
            <label className="block text-[11px] uppercase tracking-[0.18em] text-[#685545] mb-1">
              Private Administrator Note
            </label>
            <p className="text-[11px] text-[#7D7569] mb-2">
              Stored separately from public records and never readable by visitors.
            </p>
            <textarea
              rows={2}
              maxLength={2000}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Internal verification notes, follow-up questions, or references…"
              className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323] focus:outline-none focus:border-[#617565]"
            />
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E3DBD0]">
            <div>
              {editingEvent && !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs uppercase tracking-[0.14em] text-[#8E3C2F] border border-[#D8BEB8] hover:bg-[#F8EEEC] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Event
                </button>
              )}
              {editingEvent && confirmDelete && (
                <div className="inline-flex items-center gap-2">
                  <span className="text-xs text-[#6E362B]">Delete permanently?</span>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-[#8E3C2F] text-white hover:bg-[#742F25] disabled:opacity-60 cursor-pointer"
                  >
                    {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-1.5 text-xs border border-[#D8D1C6] text-[#5C554C] hover:bg-[#EFE9DE] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs uppercase tracking-[0.14em] border border-[#D8D1C6] text-[#5C554C] hover:bg-[#EFE9DE] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || Boolean(dateValidationError)}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs uppercase tracking-[0.14em] bg-[#445648] text-[#FAF7F2] hover:bg-[#38483B] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                {editingEvent ? 'Save Changes' : 'Add to Timeline'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ChapterManagerModalProps {
  open: boolean;
  chapters: LifeChapter[];
  userUid: string;
  onClose: () => void;
  onChanged: (message: string) => void;
}

export function ChapterManagerModal({
  open,
  chapters,
  userUid,
  onClose,
  onChanged,
}: ChapterManagerModalProps) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [startYearHint, setStartYearHint] = useState('');
  const [endYearHint, setEndYearHint] = useState('');
  const [accentColor, setAccentColor] = useState('#617565');
  const [isPublic, setIsPublic] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setEditingId(null);
    setConfirmDeleteId(null);
    resetForm();
  }, [open]);

  if (!open) return null;

  const resetForm = () => {
    setTitle('');
    setSubtitle('');
    setDescription('');
    setStartYearHint('');
    setEndYearHint('');
    setAccentColor('#617565');
    setIsPublic(true);
    setEditingId(null);
  };

  const startEdit = (ch: LifeChapter) => {
    setEditingId(ch.id);
    setTitle(ch.title);
    setSubtitle(ch.subtitle);
    setDescription(ch.description);
    setStartYearHint(ch.startYearHint > 0 ? String(ch.startYearHint) : '');
    setEndYearHint(ch.endYearHint > 0 ? String(ch.endYearHint) : '');
    setAccentColor(ch.accentColor || '#617565');
    setIsPublic(ch.isPublic);
    setError('');
  };

  const handleSaveChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Chapter title is required.');
      return;
    }
    const sy = startYearHint ? Number.parseInt(startYearHint, 10) || 0 : 0;
    const ey = endYearHint ? Number.parseInt(endYearHint, 10) || 0 : 0;
    if (sy > 0 && ey > 0 && ey < sy) {
      setError('End year cannot be earlier than start year.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const existing = chapters.find((c) => c.id === editingId);
      const payload = {
        title,
        subtitle,
        description,
        orderIndex: existing ? existing.orderIndex : chapters.length,
        startYearHint: sy,
        endYearHint: ey,
        accentColor,
        isPublic,
      };
      if (editingId) {
        await updateLifeChapter(editingId, payload);
        onChanged('Chapter updated.');
      } else {
        await createLifeChapter(payload, userUid);
        onChanged('Chapter created.');
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save chapter.');
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= chapters.length) return;
    const current = chapters[index];
    const swap = chapters[target];
    setBusy(true);
    setError('');
    try {
      await Promise.all([
        updateLifeChapter(current.id, {
          title: current.title,
          subtitle: current.subtitle,
          description: current.description,
          orderIndex: target,
          startYearHint: current.startYearHint,
          endYearHint: current.endYearHint,
          accentColor: current.accentColor,
          isPublic: current.isPublic,
        }),
        updateLifeChapter(swap.id, {
          title: swap.title,
          subtitle: swap.subtitle,
          description: swap.description,
          orderIndex: index,
          startYearHint: swap.startYearHint,
          endYearHint: swap.endYearHint,
          accentColor: swap.accentColor,
          isPublic: swap.isPublic,
        }),
      ]);
      onChanged('Chapter order updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder chapters.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    setError('');
    try {
      await deleteLifeChapter(id);
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      onChanged('Chapter removed. Assigned events remain preserved chronologically.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete chapter.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddSuggestedTemplates = async () => {
    setBusy(true);
    setError('');
    try {
      for (let i = 0; i < SUGGESTED_LIFE_CHAPTERS.length; i += 1) {
        const tpl = SUGGESTED_LIFE_CHAPTERS[i];
        await createLifeChapter(
          {
            title: tpl.title,
            subtitle: tpl.subtitle,
            description: tpl.description,
            orderIndex: chapters.length + i,
            startYearHint: 0,
            endYearHint: 0,
            accentColor: tpl.accentColor,
            isPublic: true,
          },
          userUid,
        );
      }
      onChanged('Editable chapter labels added. No events were created.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create chapter labels.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-[#232323]/45 backdrop-blur-[3px] p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chapter-manager-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-3xl bg-[#FAF7F2] border border-[#D8D1C6] shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 px-6 sm:px-8 py-5 border-b border-[#E3DBD0] bg-[#F5F1E9]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#8B7460]">
              A Life in Time
            </p>
            <h2 id="chapter-manager-title" className="font-serif text-2xl sm:text-3xl text-[#232323] mt-0.5">
              Manage Life Chapters
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chapter manager"
            className="p-2 text-[#6B645B] hover:text-[#232323] hover:bg-[#EAE3D8] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 sm:px-8 py-6 space-y-6 max-h-[78vh] overflow-y-auto">
          {error && (
            <div className="border border-[#B98276] bg-[#F8EEEC] text-[#6E362B] px-4 py-3 text-sm">
              {error}
            </div>
          )}

          {/* Existing chapters */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#685545]">
                Chapters ({chapters.length})
              </p>
              {chapters.length === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAddSuggestedTemplates}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] border border-[#C6CFC7] bg-[#EEF2EF] text-[#3F5343] hover:bg-[#E2E9E3] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Suggested Chapter Labels
                </button>
              )}
            </div>

            {chapters.length === 0 ? (
              <p className="text-sm text-[#6B645B] italic border border-dashed border-[#D8D1C6] p-4 bg-[#FCFBF8]">
                No chapters defined yet. You can add custom chapters below or start with editable chapter labels (no events will be fabricated).
              </p>
            ) : (
              <div className="divide-y divide-[#E4DDD2] border border-[#D8D1C6] bg-[#FCFBF8]">
                {chapters.map((ch, idx) => (
                  <div
                    key={ch.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className="w-2.5 h-2.5 mt-1.5 shrink-0"
                        style={{ backgroundColor: ch.accentColor || '#617565' }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-serif text-lg text-[#232323] leading-tight">
                            {ch.title}
                          </span>
                          {!ch.isPublic && (
                            <span className="text-[10px] uppercase tracking-[0.12em] px-1.5 py-0.5 bg-[#EFECE6] text-[#6B645B] border border-[#D5CEC2]">
                              Hidden
                            </span>
                          )}
                        </div>
                        {ch.subtitle && (
                          <p className="text-xs text-[#6B645B] truncate max-w-md">{ch.subtitle}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy || idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label="Move chapter up"
                        className="p-1.5 text-[#6B645B] hover:text-[#232323] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy || idx === chapters.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label="Move chapter down"
                        className="p-1.5 text-[#6B645B] hover:text-[#232323] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(ch)}
                        className="px-2.5 py-1 text-[11px] border border-[#D8D1C6] text-[#4C463E] hover:bg-[#EFE9DE] cursor-pointer"
                      >
                        Edit
                      </button>
                      {confirmDeleteId === ch.id ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(ch.id)}
                          className="px-2.5 py-1 text-[11px] bg-[#8E3C2F] text-white cursor-pointer"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ch.id)}
                          aria-label={`Delete ${ch.title}`}
                          className="p-1.5 text-[#8E3C2F] hover:bg-[#F8EEEC] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add / Edit form */}
          <form
            onSubmit={handleSaveChapter}
            className="p-4 sm:p-5 bg-[#F2ECE2]/75 border border-[#DDD5C8] space-y-4"
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#685545] font-medium">
                {editingId ? 'Edit Chapter' : 'Create New Chapter'}
              </p>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[11px] text-[#6B645B] underline cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.15em] text-[#685545] mb-1">
                  Title <span className="text-[#8B5E52]">*</span>
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Education and Discovery"
                  className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2 text-sm focus:outline-none focus:border-[#617565]"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.15em] text-[#685545] mb-1">
                  Subtitle
                </label>
                <input
                  type="text"
                  maxLength={220}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="e.g., Years of study and growth"
                  className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2 text-sm focus:outline-none focus:border-[#617565]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.15em] text-[#685545] mb-1">
                Brief Description
              </label>
              <textarea
                rows={2}
                maxLength={1200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional editorial introduction for this period of life."
                className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2 text-sm focus:outline-none focus:border-[#617565]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.15em] text-[#685545] mb-1">
                  Start Year Hint
                </label>
                <input
                  type="number"
                  min={0}
                  max={2200}
                  value={startYearHint}
                  onChange={(e) => setStartYearHint(e.target.value)}
                  placeholder="Optional"
                  className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#617565]"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.15em] text-[#685545] mb-1">
                  End Year Hint
                </label>
                <input
                  type="number"
                  min={0}
                  max={2200}
                  value={endYearHint}
                  onChange={(e) => setEndYearHint(e.target.value)}
                  placeholder="Optional"
                  className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-[#617565]"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#4C463E] py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="accent-[#617565]"
                />
                {isPublic ? (
                  <span className="inline-flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" /> Visible to visitors
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <EyeOff className="w-3.5 h-3.5" /> Admin only
                  </span>
                )}
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setAccentColor(swatch)}
                    aria-label={`Set chapter tone ${swatch}`}
                    className={`w-5 h-5 rounded-full border cursor-pointer ${
                      accentColor.toUpperCase() === swatch.toUpperCase()
                        ? 'border-[#232323] scale-115'
                        : 'border-[#D8D1C6]'
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
                <div className="flex items-center gap-1.5 ml-1">
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#617565'}
                    onChange={(e) => setAccentColor(e.target.value.toUpperCase())}
                    aria-label="Pick custom chapter box color"
                    className="w-7 h-6 p-0.5 bg-[#FCFBF8] border border-[#D8D1C6] cursor-pointer"
                  />
                  <input
                    type="text"
                    maxLength={7}
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value.toUpperCase())}
                    aria-label="Custom chapter hex color"
                    className="w-20 bg-[#FCFBF8] border border-[#D8D1C6] px-2 py-1 text-xs font-mono text-[#232323]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-[0.14em] bg-[#445648] text-[#FAF7F2] hover:bg-[#38483B] disabled:opacity-60 cursor-pointer"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                {editingId ? 'Save Chapter' : 'Add Chapter'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
