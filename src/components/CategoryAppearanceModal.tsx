import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  CURATED_MUSEUM_PALETTE,
  DEFAULT_HEADER_BOX_COLOR,
  LIFE_EVENT_CATEGORIES,
  STANDARD_LIFE_CATEGORIES,
  VALID_MARKER_ICONS,
  VALID_MARKER_SHAPES,
  getDefaultCategoryAppearance,
  getReadableBoxTokens,
  saveCategoryAppearance,
  validateMuseumColorContrast,
} from '../lib/lifeTimelineService';
import type {
  CustomLifeCategoryConfig,
  LifeCategoryAppearanceState,
  LifeMarkerIconKey,
  LifeMarkerShape,
  StandardLifeCategoryId,
} from '../types/memorial';
import { LifeEventIcon, LifeMarkerNode } from './LifeEventIcon';

const SHAPE_LABELS: Record<LifeMarkerShape, string> = {
  circle: 'Radiant Circle',
  petal: 'Soft Petal',
  diamond: 'Faceted Diamond',
  hexagon: 'Hexagon',
  crest: 'Eight-Point Crest',
  shield: 'Shield',
  twin_rings: 'Interlocking Rings',
  pentagon: 'Pentagon',
  square: 'Archival Square',
};

const ICON_LABELS: Record<LifeMarkerIconKey, string> = {
  auto: 'Contextual (Auto)',
  none: 'No Inner Icon',
  sunrise: 'Sunrise',
  feather: 'Feather',
  book: 'Book',
  graduation: 'Graduation Cap',
  briefcase: 'Briefcase',
  award: 'Award Ribbon',
  trophy: 'Trophy',
  compass: 'Compass',
  plane: 'Journey / Plane',
  map_pin: 'Place Pin',
  home: 'Home',
  users: 'Family / People',
  heart: 'Heart',
  gem: 'Milestone Gem',
  circle: 'Quiet Circle',
  waypoints: 'Waypoints',
};

interface CategoryAppearanceModalProps {
  open: boolean;
  appearance: LifeCategoryAppearanceState;
  userUid: string;
  onClose: () => void;
  onSaved: (next: LifeCategoryAppearanceState, message: string) => void;
}

export function CategoryAppearanceModal({
  open,
  appearance,
  userUid,
  onClose,
  onSaved,
}: CategoryAppearanceModalProps) {
  const [draft, setDraft] = useState<LifeCategoryAppearanceState>(() =>
    getDefaultCategoryAppearance(),
  );
  const [activeTab, setActiveTab] = useState<'standard' | 'custom'>('standard');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setDraft({
      headerColor: appearance.headerColor || DEFAULT_HEADER_BOX_COLOR,
      categories: { ...appearance.categories },
      customCategories: appearance.customCategories.map((c) => ({ ...c })),
    });
  }, [open, appearance]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const updateStandard = (
    id: StandardLifeCategoryId,
    patch: Partial<LifeCategoryAppearanceState['categories'][StandardLifeCategoryId]>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      categories: {
        ...prev.categories,
        [id]: { ...prev.categories[id], ...patch },
      },
    }));
  };

  const resetSingleStandard = (id: StandardLifeCategoryId) => {
    const def = getDefaultCategoryAppearance().categories[id];
    updateStandard(id, { ...def });
  };

  const handleRestoreAllDefaults = () => {
    const def = getDefaultCategoryAppearance();
    setDraft((prev) => ({
      headerColor: def.headerColor || DEFAULT_HEADER_BOX_COLOR,
      categories: def.categories,
      customCategories: prev.customCategories,
    }));
    setError('');
  };

  const addCustomCategory = () => {
    const idx = draft.customCategories.length + 1;
    const fallbackSwatch =
      CURATED_MUSEUM_PALETTE[idx % CURATED_MUSEUM_PALETTE.length]?.hex || '#63949A';
    const nextItem: CustomLifeCategoryConfig = {
      id: `custom_${Date.now()}_${idx}`,
      label: `Custom Theme ${idx}`,
      color: fallbackSwatch,
      shape: 'hexagon',
      icon: 'waypoints',
    };
    setDraft((prev) => ({
      ...prev,
      customCategories: [...prev.customCategories, nextItem],
    }));
  };

  const updateCustom = (
    index: number,
    patch: Partial<CustomLifeCategoryConfig>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      customCategories: prev.customCategories.map((c, i) =>
        i === index ? { ...c, ...patch } : c,
      ),
    }));
  };

  const removeCustom = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      customCategories: prev.customCategories.filter((_, i) => i !== index),
    }));
  };

  // Validate contrast across header box and all categories before save
  const headerColorValue = draft.headerColor || DEFAULT_HEADER_BOX_COLOR;
  const headerContrast = validateMuseumColorContrast(headerColorValue);

  const invalidStandard = STANDARD_LIFE_CATEGORIES.filter((id) => {
    const c = draft.categories[id];
    return !c.label.trim() || !validateMuseumColorContrast(c.color).valid;
  });

  const invalidCustom = draft.customCategories.filter(
    (c) => !c.label.trim() || !validateMuseumColorContrast(c.color).valid,
  );

  const hasBlockingIssues =
    !headerContrast.valid || invalidStandard.length > 0 || invalidCustom.length > 0;

  const handleSave = async () => {
    if (hasBlockingIssues) {
      setError(
        'Please resolve any empty category names or unreadable light colors before saving.',
      );
      return;
    }
    setSaving(true);
    setError('');
    try {
      const saved = await saveCategoryAppearance(draft, userUid);
      onSaved(saved, 'Category appearance saved across the timeline.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save category appearance.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-[#232323]/45 backdrop-blur-[3px] p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-appearance-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-4xl bg-[#FAF7F2] border border-[#D8D1C6] shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 px-6 sm:px-8 py-5 border-b border-[#E3DBD0] bg-[#F5F1E9]">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#8B7460]">
              Semantic Visual System
            </p>
            <h2
              id="category-appearance-title"
              className="font-serif text-2xl sm:text-3xl text-[#232323] mt-0.5"
            >
              Category Appearance Settings
            </h2>
            <p className="text-xs text-[#6B645B] mt-1">
              Customize category colors, geometric spine markers, icons, and custom categories. Events without an explicit color override update automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close appearance settings"
            className="p-2 text-[#6B645B] hover:text-[#232323] hover:bg-[#EAE3D8] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-6 sm:px-8 pt-4 border-b border-[#E3DBD0] bg-[#FAF7F2] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('standard')}
              className={`pb-3 text-xs uppercase tracking-[0.14em] border-b-2 transition-colors cursor-pointer ${
                activeTab === 'standard'
                  ? 'border-[#445648] text-[#232323] font-medium'
                  : 'border-transparent text-[#7D7569] hover:text-[#232323]'
              }`}
            >
              Standard Categories ({STANDARD_LIFE_CATEGORIES.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('custom')}
              className={`pb-3 text-xs uppercase tracking-[0.14em] border-b-2 transition-colors cursor-pointer ${
                activeTab === 'custom'
                  ? 'border-[#445648] text-[#232323] font-medium'
                  : 'border-transparent text-[#7D7569] hover:text-[#232323]'
              }`}
            >
              Custom Categories ({draft.customCategories.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleRestoreAllDefaults}
            className="mb-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] border border-[#D8D1C6] rounded-[4px] text-[#5C554C] hover:bg-[#EFE8DC] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Restore Original Palette
          </button>
        </div>

        <div className="px-6 sm:px-8 py-6 max-h-[64vh] overflow-y-auto space-y-5">
          {error && (
            <div className="border border-[#B98276] bg-[#F8EEEC] text-[#6E362B] px-4 py-3 text-sm">
              {error}
            </div>
          )}

          {activeTab === 'standard' ? (
            <div className="space-y-4">
              {/* Exhibition Opening Header Box Color */}
              {(() => {
                const previewHex = headerContrast.valid
                  ? headerColorValue
                  : DEFAULT_HEADER_BOX_COLOR;
                const tokens = getReadableBoxTokens(previewHex);
                const isModified =
                  headerColorValue.toUpperCase() !== DEFAULT_HEADER_BOX_COLOR.toUpperCase();
                return (
                  <div className="p-4 sm:p-5 bg-[#FCFBF8] border border-[#DDD5C8] rounded-[6px] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block w-3 h-3 rounded-full border border-[#D8D1C6] shrink-0"
                            style={{ backgroundColor: previewHex }}
                          />
                          <span className="font-serif text-lg text-[#232323]">
                            Exhibition Opening Box (A LIFE IN TIME)
                          </span>
                        </div>
                        <p className="text-[11px] text-[#7D7569]">
                          Full fill color for the opening biographical header box at the top of the timeline.
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div
                          className="hidden sm:flex flex-col items-center px-4 py-2 rounded-[4px] border text-center shadow-xs"
                          style={{
                            backgroundColor: tokens.surfaceBg,
                            borderColor: tokens.badgeBorder,
                          }}
                        >
                          <span
                            className="font-serif text-xs tracking-[0.06em]"
                            style={{ color: tokens.titleColor }}
                          >
                            A LIFE IN TIME
                          </span>
                        </div>
                        {isModified && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                headerColor: DEFAULT_HEADER_BOX_COLOR,
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-[#D8D1C6] rounded-[4px] text-[#6B645B] hover:bg-[#EFE8DC] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#ECE6DB]">
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={
                            /^#[0-9a-fA-F]{6}$/.test(headerColorValue)
                              ? headerColorValue
                              : DEFAULT_HEADER_BOX_COLOR
                          }
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              headerColor: e.target.value.toUpperCase(),
                            }))
                          }
                          aria-label="Pick color for Exhibition Opening Box"
                          className="w-8 h-7 p-0.5 bg-[#FAF7F2] border border-[#D8D1C6] cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          maxLength={7}
                          value={headerColorValue}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              headerColor: e.target.value.toUpperCase(),
                            }))
                          }
                          aria-label="Hex color for Exhibition Opening Box"
                          className="w-24 bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs font-mono text-[#232323] focus:outline-none focus:border-[#445648]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              headerColor: DEFAULT_HEADER_BOX_COLOR,
                            }))
                          }
                          title={`Archival Cream (${DEFAULT_HEADER_BOX_COLOR})`}
                          aria-label="Set Exhibition Opening Box color to Archival Cream"
                          className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                            headerColorValue.toUpperCase() ===
                            DEFAULT_HEADER_BOX_COLOR.toUpperCase()
                              ? 'border-[#232323] scale-125'
                              : 'border-[#D8D1C6]'
                          }`}
                          style={{ backgroundColor: DEFAULT_HEADER_BOX_COLOR }}
                        />
                        {CURATED_MUSEUM_PALETTE.map((swatch) => (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                headerColor: swatch.hex,
                              }))
                            }
                            title={`${swatch.name} (${swatch.hex})`}
                            aria-label={`Set Exhibition Opening Box color to ${swatch.name}`}
                            className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                              headerColorValue.toUpperCase() === swatch.hex.toUpperCase()
                                ? 'border-[#232323] scale-125'
                                : 'border-[#D8D1C6]'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {STANDARD_LIFE_CATEGORIES.map((id) => {
                const cfg = draft.categories[id];
                const meta = LIFE_EVENT_CATEGORIES[id];
                const def = getDefaultCategoryAppearance().categories[id];
                const contrast = validateMuseumColorContrast(cfg.color);
                const isModified =
                  cfg.label !== def.label ||
                  cfg.color.toUpperCase() !== def.color.toUpperCase() ||
                  cfg.shape !== def.shape ||
                  cfg.icon !== def.icon;

                return (
                  <div
                    key={id}
                    className="p-4 sm:p-5 bg-[#FCFBF8] border border-[#DDD5C8] rounded-[6px] space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      {/* Live Marker & Card Accent Preview */}
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="flex items-center justify-center w-11 h-11 rounded-[4px] bg-[#F5F1E9] border border-[#E4DDD2] shrink-0">
                          <LifeMarkerNode
                            category={id}
                            color={contrast.valid ? cfg.color : def.color}
                            shape={cfg.shape}
                            iconKey={cfg.icon}
                            importance="important"
                            compactPreview
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: contrast.valid ? cfg.color : def.color }}
                            />
                            <span className="font-serif text-lg text-[#232323] truncate">
                              {cfg.label || meta.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#7D7569]">{meta.meaning}</p>
                        </div>
                      </div>

                      {/* Mini Filled Box Preview + Reset */}
                      <div className="flex items-center gap-3">
                        {(() => {
                          const previewColor = contrast.valid ? cfg.color : def.color;
                          const tokens = getReadableBoxTokens(previewColor);
                          return (
                            <div
                              className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-[4px] border text-[11px] shadow-xs"
                              style={{
                                backgroundColor: tokens.surfaceBg,
                                borderColor: tokens.badgeBorder,
                                color: tokens.titleColor,
                              }}
                            >
                              <LifeEventIcon
                                category={id}
                                iconKey={cfg.icon}
                                className="w-3.5 h-3.5"
                              />
                              <span className="font-serif text-sm font-medium">
                                {cfg.label || meta.label}
                              </span>
                            </div>
                          );
                        })()}
                        {isModified && (
                          <button
                            type="button"
                            onClick={() => resetSingleStandard(id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-[#D8D1C6] rounded-[4px] text-[#6B645B] hover:bg-[#EFE8DC] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Controls Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-2 border-t border-[#ECE6DB]">
                      <div>
                        <label className="block text-[10px] uppercase tracking-[0.16em] text-[#685545] mb-1">
                          Display Name
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={cfg.label}
                          onChange={(e) => updateStandard(id, { label: e.target.value })}
                          className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs text-[#232323] focus:outline-none focus:border-[#445648]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase tracking-[0.16em] text-[#685545] mb-1">
                          Semantic Color
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={/^#[0-9a-fA-F]{6}$/.test(cfg.color) ? cfg.color : def.color}
                            onChange={(e) =>
                              updateStandard(id, { color: e.target.value.toUpperCase() })
                            }
                            aria-label={`Pick color for ${cfg.label}`}
                            className="w-8 h-7 p-0.5 bg-[#FAF7F2] border border-[#D8D1C6] cursor-pointer shrink-0"
                          />
                          <input
                            type="text"
                            maxLength={7}
                            value={cfg.color}
                            onChange={(e) =>
                              updateStandard(id, { color: e.target.value.toUpperCase() })
                            }
                            className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs font-mono text-[#232323] focus:outline-none focus:border-[#445648]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase tracking-[0.16em] text-[#685545] mb-1">
                          Geometric Shape
                        </label>
                        <select
                          value={cfg.shape}
                          onChange={(e) =>
                            updateStandard(id, { shape: e.target.value as LifeMarkerShape })
                          }
                          className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs text-[#232323] focus:outline-none focus:border-[#445648]"
                        >
                          {VALID_MARKER_SHAPES.map((s) => (
                            <option key={s} value={s}>
                              {SHAPE_LABELS[s]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase tracking-[0.16em] text-[#685545] mb-1">
                          Line Icon
                        </label>
                        <select
                          value={cfg.icon}
                          onChange={(e) =>
                            updateStandard(id, { icon: e.target.value as LifeMarkerIconKey })
                          }
                          className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs text-[#232323] focus:outline-none focus:border-[#445648]"
                        >
                          {VALID_MARKER_ICONS.map((k) => (
                            <option key={k} value={k}>
                              {ICON_LABELS[k]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Quick Muted Palette Strip & Contrast Validation */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {CURATED_MUSEUM_PALETTE.map((swatch) => (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() => updateStandard(id, { color: swatch.hex })}
                            title={`${swatch.name} (${swatch.hex})`}
                            aria-label={`Set ${cfg.label} color to ${swatch.name}`}
                            className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                              cfg.color.toUpperCase() === swatch.hex.toUpperCase()
                                ? 'border-[#232323] scale-125'
                                : 'border-[#D8D1C6]'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        ))}
                      </div>

                      {contrast.warning ? (
                        <p
                          className={`inline-flex items-center gap-1 text-[11px] ${
                            !contrast.valid ? 'text-[#8E3C2F]' : 'text-[#8C6429]'
                          }`}
                        >
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{contrast.warning}</span>
                        </p>
                      ) : (
                        <span className="text-[11px] font-mono text-[#7D7569]">
                          Box text contrast {contrast.contrastRatio}:1
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
                <p className="text-xs text-[#6B645B]">
                  Named custom categories let administrators introduce specialized biographical themes. When an event uses a matching Custom Category Label, it automatically inherits that theme&apos;s color, shape, and icon.
                </p>
                <button
                  type="button"
                  onClick={addCustomCategory}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs bg-[#445648] text-[#FAF7F2] rounded-[4px] hover:bg-[#37463A] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Custom Category
                </button>
              </div>

              {draft.customCategories.length === 0 ? (
                <p className="font-serif italic text-sm text-[#7D7569] border border-dashed border-[#D8D1C6] rounded-[6px] p-6 bg-[#FCFBF8] text-center">
                  No saved custom categories yet. Click &ldquo;Add Custom Category&rdquo; above to create one.
                </p>
              ) : (
                draft.customCategories.map((c, idx) => {
                  const contrast = validateMuseumColorContrast(c.color);
                  return (
                    <div
                      key={c.id}
                      className="p-4 bg-[#FCFBF8] border border-[#DDD5C8] rounded-[6px] space-y-3.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex items-center justify-center w-10 h-10 rounded-[4px] bg-[#F5F1E9] border border-[#E4DDD2]">
                            <LifeMarkerNode
                              category="custom"
                              color={contrast.valid ? c.color : '#7B766D'}
                              shape={c.shape}
                              iconKey={c.icon}
                              importance="important"
                              compactPreview
                            />
                          </div>
                          {(() => {
                            const tokens = getReadableBoxTokens(
                              contrast.valid ? c.color : '#7B766D',
                            );
                            return (
                              <div
                                className="px-3 py-1.5 rounded-[4px] border"
                                style={{
                                  backgroundColor: tokens.surfaceBg,
                                  borderColor: tokens.badgeBorder,
                                  color: tokens.titleColor,
                                }}
                              >
                                <span className="font-serif text-base font-medium">
                                  {c.label || 'Unnamed Category'}
                                </span>
                              </div>
                            );
                          })()}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCustom(idx)}
                          aria-label={`Remove ${c.label}`}
                          className="p-1.5 text-[#8E3C2F] hover:bg-[#F8EEEC] rounded-[4px] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.16em] text-[#685545] mb-1">
                            Category Name
                          </label>
                          <input
                            type="text"
                            maxLength={60}
                            value={c.label}
                            onChange={(e) => updateCustom(idx, { label: e.target.value })}
                            className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs text-[#232323]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.16em] text-[#685545] mb-1">
                            Color
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={/^#[0-9a-fA-F]{6}$/.test(c.color) ? c.color : '#7B766D'}
                              onChange={(e) =>
                                updateCustom(idx, { color: e.target.value.toUpperCase() })
                              }
                              className="w-8 h-7 p-0.5 bg-[#FAF7F2] border border-[#D8D1C6] cursor-pointer shrink-0"
                            />
                            <input
                              type="text"
                              maxLength={7}
                              value={c.color}
                              onChange={(e) =>
                                updateCustom(idx, { color: e.target.value.toUpperCase() })
                              }
                              className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs font-mono text-[#232323]"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.16em] text-[#685545] mb-1">
                            Shape
                          </label>
                          <select
                            value={c.shape}
                            onChange={(e) =>
                              updateCustom(idx, { shape: e.target.value as LifeMarkerShape })
                            }
                            className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs text-[#232323]"
                          >
                            {VALID_MARKER_SHAPES.map((s) => (
                              <option key={s} value={s}>
                                {SHAPE_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase tracking-[0.16em] text-[#685545] mb-1">
                            Icon
                          </label>
                          <select
                            value={c.icon}
                            onChange={(e) =>
                              updateCustom(idx, { icon: e.target.value as LifeMarkerIconKey })
                            }
                            className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs text-[#232323]"
                          >
                            {VALID_MARKER_ICONS.map((k) => (
                              <option key={k} value={k}>
                                {ICON_LABELS[k]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {contrast.warning && (
                        <p
                          className={`inline-flex items-center gap-1 text-[11px] ${
                            !contrast.valid ? 'text-[#8E3C2F]' : 'text-[#8C6429]'
                          }`}
                        >
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{contrast.warning}</span>
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        <div className="px-6 sm:px-8 py-4 border-t border-[#E3DBD0] bg-[#F5F1E9] flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[#7D7569]">
            Individual events with explicit custom colors keep their override until reset inside the event editor.
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs uppercase tracking-[0.14em] border border-[#D8D1C6] text-[#5C554C] hover:bg-[#EFE9DE] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || hasBlockingIssues}
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs uppercase tracking-[0.14em] bg-[#445648] text-[#FAF7F2] hover:bg-[#37463A] disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              Save Appearance
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
