import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, Sparkles, X } from 'lucide-react';
import {
  ALL_COMPANION_CATEGORIES,
  DEFAULT_COMPANION_CONFIG,
  fetchCompanionPerformance,
  fetchCompanionStatus,
  loadCompanionConfig,
  runAdminRetrievalTest,
  saveCompanionConfig,
  triggerCompanionReindex,
} from '../lib/companionService';
import type {
  CompanionCategoryKey,
  CompanionConfig,
  CompanionPerformanceReport,
  CompanionStatus,
} from '../types/memorial';

const PRESET_MODELS = [
  { id: 'gemini-helium', label: 'Gemini Helium (Recommended)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Fast)' },
];

export function CompanionAdminTab() {
  const [config, setConfig] = useState<CompanionConfig>(DEFAULT_COMPANION_CONFIG);
  const [status, setStatus] = useState<CompanionStatus | null>(null);
  const [perf, setPerf] = useState<CompanionPerformanceReport | null>(null);
  const [refreshingPerf, setRefreshingPerf] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [excludeInput, setExcludeInput] = useState('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Retrieval preview test state
  const [testQuery, setTestQuery] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState<
    | {
        key: string;
        typeLabel: string;
        title: string;
        subtitle: string;
        dateLabel: string;
        score: number;
        snippet?: string;
        matchedFields?: string[];
      }[]
    | null
  >(null);

  const loadPerf = useCallback(async () => {
    setRefreshingPerf(true);
    try {
      const report = await fetchCompanionPerformance();
      setPerf(report);
    } catch {
      // Non-fatal if admin token is momentarily unavailable
    } finally {
      setRefreshingPerf(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [cfg, st] = await Promise.all([loadCompanionConfig(), fetchCompanionStatus()]);
      setConfig(cfg);
      setStatus(st);
      loadPerf();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Memory Companion settings.');
    } finally {
      setLoading(false);
    }
  }, [loadPerf]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const toggleCategory = (key: CompanionCategoryKey) => {
    setConfig((prev) => {
      const exists = prev.includedCategories.includes(key);
      const next = exists
        ? prev.includedCategories.filter((c) => c !== key)
        : [...prev.includedCategories, key];
      return { ...prev, includedCategories: next };
    });
  };

  const handleAddExcluded = () => {
    const clean = excludeInput.trim();
    if (!clean) return;
    if (!/^[a-z]+:[a-zA-Z0-9_-]+$/.test(clean)) {
      setErrorMsg('Excluded keys must follow the format collection:id (for example, media:med_123).');
      return;
    }
    setErrorMsg('');
    setConfig((prev) => ({
      ...prev,
      excludedKeys: prev.excludedKeys.includes(clean)
        ? prev.excludedKeys
        : [...prev.excludedKeys, clean],
    }));
    setExcludeInput('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    setErrorMsg('');
    try {
      await saveCompanionConfig(config);
      const refreshed = await triggerCompanionReindex().catch(() => fetchCompanionStatus());
      setStatus(refreshed);
      loadPerf();
      setNotice('Memory Companion settings saved and archive index refreshed.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleReindex = async () => {
    setReindexing(true);
    setNotice('');
    setErrorMsg('');
    try {
      const nextStatus = await triggerCompanionReindex();
      setStatus(nextStatus);
      loadPerf();
      setNotice(`Index rebuilt with ${nextStatus.totalIndexed} approved public records.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not rebuild index.');
    } finally {
      setReindexing(false);
    }
  };

  const handleTestRetrieval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testQuery.trim()) return;
    setTesting(true);
    setErrorMsg('');
    try {
      const res = await runAdminRetrievalTest(testQuery.trim());
      setTestResults(res.results);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not run retrieval test.');
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return <p className="text-xs text-[#5E584F]">Loading Memory Companion settings...</p>;
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#9A846E]" strokeWidth={1.6} />
          <h2 className="font-serif text-3xl">The Memory Companion</h2>
        </div>
        <p className="text-xs text-[#5E584F] leading-relaxed">
          Control which approved public archive collections the AI guide may search and cite. Private, pending, and rejected records are never included.
        </p>
      </div>

      {notice && (
        <div className="border border-[#617565] bg-[#E8EFE9] px-4 py-3 text-xs text-[#2F4533]">{notice}</div>
      )}
      {errorMsg && (
        <div className="border border-[#A44835] bg-[#F7E8E4] px-4 py-3 text-xs text-[#7D2614]">{errorMsg}</div>
      )}

      {/* Status & Usage Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 space-y-1">
          <div className="text-[11px] uppercase tracking-[0.08em] text-[#77736C]">Indexed records</div>
          <div className="font-serif text-2xl tabular-nums">{status?.totalIndexed ?? 0}</div>
          {typeof status?.totalMessagesCount === 'number' && status.totalMessagesCount > 0 && (
            <div className="text-[11px] text-[#77736C] tabular-nums">
              {status.totalMessagesCount} archived messages
            </div>
          )}
        </div>
        <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 space-y-1">
          <div className="text-[11px] uppercase tracking-[0.08em] text-[#77736C]">Questions asked</div>
          <div className="font-serif text-2xl tabular-nums">{status?.metrics.questionsAsked ?? 0}</div>
        </div>
        <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 space-y-1">
          <div className="text-[11px] uppercase tracking-[0.08em] text-[#77736C]">Cited replies</div>
          <div className="font-serif text-2xl tabular-nums">{status?.metrics.groundedReplies ?? 0}</div>
        </div>
        <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 space-y-1">
          <div className="text-[11px] uppercase tracking-[0.08em] text-[#77736C]">Last sync</div>
          <div className="text-xs font-medium text-[#252525] tabular-nums">
            {status?.lastIndexedAt ? new Date(status.lastIndexedAt).toLocaleTimeString() : 'Not yet'}
          </div>
          <button
            type="button"
            onClick={handleReindex}
            disabled={reindexing}
            className="mt-1 inline-flex items-center gap-1 text-[11px] underline underline-offset-4 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${reindexing ? 'animate-spin' : ''}`} />
            {reindexing ? 'Rebuilding...' : 'Rebuild index'}
          </button>
        </div>
      </div>

      {/* Settings Form */}
      <form onSubmit={handleSave} className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 md:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E4E0D8]">
          <div>
            <div className="font-medium text-sm text-[#232323]">Enable public Memory Companion</div>
            <p className="text-xs text-[#6E675D]">
              Show the floating Ask About His Life button to visitors across the memorial archive.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
              className="w-4 h-4 accent-[#445648]"
            />
            {config.enabled ? 'Enabled' : 'Paused'}
          </label>
        </div>

        {/* Model Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#232323]">Gemini model</label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <select
              value={PRESET_MODELS.some((m) => m.id === config.modelName) ? config.modelName : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  setConfig({ ...config, modelName: e.target.value });
                }
              }}
              className="bg-[#FFFFFF] border border-[#D8D1C6] px-3 py-2 text-xs"
            >
              {PRESET_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
              <option value="__custom__">Custom model ID</option>
            </select>
            <input
              value={config.modelName}
              onChange={(e) => setConfig({ ...config, modelName: e.target.value })}
              placeholder="gemini-helium"
              className="bg-[#FFFFFF] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Included Categories */}
        <div className="space-y-2.5">
          <div className="text-xs font-medium text-[#232323]">Approved categories included in AI search</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {ALL_COMPANION_CATEGORIES.map((cat) => {
              const checked = config.includedCategories.includes(cat.key);
              const count = status?.countsByCategory?.[cat.key] ?? 0;
              return (
                <label
                  key={cat.key}
                  className={`flex items-center justify-between gap-2 px-3 py-2 border text-xs cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#617565] bg-[#EBF1EB] text-[#252525]'
                      : 'border-[#DDD6C9] bg-[#FFFFFF] text-[#77736C]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategory(cat.key)}
                      className="accent-[#445648]"
                    />
                    <span className="truncate">{cat.label}</span>
                  </span>
                  <span className="tabular-nums opacity-70 shrink-0">{count}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Excluded Specific Keys */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-[#232323]">Exclude specific archive keys (optional)</div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={excludeInput}
              onChange={(e) => setExcludeInput(e.target.value)}
              placeholder="e.g. conversation:conv_123 or media:med_456"
              className="flex-1 min-w-0 bg-[#FFFFFF] border border-[#D8D1C6] px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleAddExcluded}
              className="px-4 py-2 min-h-[24px] sm:min-h-[40px] border border-[#B8B3AA] text-xs hover:border-[#232323] cursor-pointer whitespace-nowrap"
            >
              Add
            </button>
          </div>
          {config.excludedKeys.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {config.excludedKeys.map((key) => (
                <span
                  key={key}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#EFECE5] border border-[#D8D1C6] text-[11px]"
                >
                  {key}
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        excludedKeys: prev.excludedKeys.filter((k) => k !== key),
                      }))
                    }
                    aria-label={`Remove ${key}`}
                    className="cursor-pointer opacity-70 hover:opacity-100"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs font-medium hover:bg-[#3A3834] cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Saving & refreshing...' : 'Save Companion settings'}
        </button>
      </form>

      {/* Admin-Only Performance Report */}
      <section className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="font-serif text-xl">Performance report</h3>
            <p className="text-xs text-[#6E675D]">
              Aggregate timing for recent requests. No visitor questions or chat transcripts are stored.
            </p>
          </div>
          <button
            type="button"
            onClick={loadPerf}
            disabled={refreshingPerf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#B8B3AA] bg-[#FFFFFF] text-xs hover:border-[#232323] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${refreshingPerf ? 'animate-spin' : ''}`} />
            {refreshingPerf ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
          <div className="border border-[#E4E0D8] bg-[#FFFFFF] p-3">
            <div className="text-[10px] uppercase tracking-[0.08em] text-[#77736C]">Requests</div>
            <div className="font-serif text-xl tabular-nums mt-0.5">{perf?.sampleCount ?? 0}</div>
          </div>
          <div className="border border-[#E4E0D8] bg-[#FFFFFF] p-3">
            <div className="text-[10px] uppercase tracking-[0.08em] text-[#77736C]">Avg TTFT</div>
            <div className="font-serif text-xl tabular-nums mt-0.5">{perf?.avgTtftMs ?? 0} ms</div>
          </div>
          <div className="border border-[#E4E0D8] bg-[#FFFFFF] p-3">
            <div className="text-[10px] uppercase tracking-[0.08em] text-[#77736C]">Avg Retrieval</div>
            <div className="font-serif text-xl tabular-nums mt-0.5">
              {Math.round((perf?.avgDbRetrievalMs ?? 0) + (perf?.avgSearchMs ?? 0))} ms
            </div>
          </div>
          <div className="border border-[#E4E0D8] bg-[#FFFFFF] p-3">
            <div className="text-[10px] uppercase tracking-[0.08em] text-[#77736C]">Avg Total</div>
            <div className="font-serif text-xl tabular-nums mt-0.5">{perf?.avgTotalMs ?? 0} ms</div>
          </div>
          <div className="border border-[#E4E0D8] bg-[#FFFFFF] p-3">
            <div className="text-[10px] uppercase tracking-[0.08em] text-[#77736C]">Cache Hit</div>
            <div className="font-serif text-xl tabular-nums mt-0.5">{perf?.cacheHitRate ?? 0}%</div>
          </div>
          <div className="border border-[#E4E0D8] bg-[#FFFFFF] p-3">
            <div className="text-[10px] uppercase tracking-[0.08em] text-[#77736C]">Index Build</div>
            <div className="font-serif text-xl tabular-nums mt-0.5">{perf?.indexBuildMs ?? status?.indexBuildMs ?? 0} ms</div>
          </div>
        </div>

        {(status?.dossierChars || perf?.dossierChars || status?.dossierActive || perf?.dossierActive) ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border border-[#E4E0D8] bg-[#FFFFFF] text-[11px] text-[#5C574F]">
            <span>
              Archive Dossier:{' '}
              <strong className="font-medium text-[#252525]">
                {(perf?.dossierActive ?? status?.dossierActive) ? 'Active' : 'Inactive'}
              </strong>
            </span>
            <span className="tabular-nums text-[#77736C]">
              {((perf?.dossierChars ?? status?.dossierChars ?? 0) / 1000).toFixed(1)}k chars
            </span>
          </div>
        ) : null}

        {perf && perf.byIntentClass && Object.keys(perf.byIntentClass).length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#77736C]">
              <span className="uppercase tracking-[0.08em]">Intent gate routing</span>
              <span className="tabular-nums">
                avg classify {perf.avgClassifyMs ?? 0} ms · fallback {perf.classifierFallbackRate ?? 0}%
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(perf.byIntentClass).map(([cls, count]) => (
                <span
                  key={cls}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#E4E0D8] bg-[#FFFFFF] text-[11px] text-[#252525]"
                >
                  <span>{cls}</span>
                  <span className="tabular-nums text-[#77736C]">{count}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {perf && Object.keys(perf.byIntent).length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-[0.08em] text-[#77736C]">By query intent</div>
            <div className="overflow-x-auto border border-[#E4E0D8] bg-[#FFFFFF]">
              <table className="w-full text-xs">
                <thead className="bg-[#EFECE5] text-[#5C574F] text-left">
                  <tr>
                    <th className="px-3 py-2 font-medium">Intent</th>
                    <th className="px-3 py-2 font-medium text-right">Count</th>
                    <th className="px-3 py-2 font-medium text-right">Avg TTFT</th>
                    <th className="px-3 py-2 font-medium text-right">Avg Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E0D8]">
                  {Object.entries(perf.byIntent).map(([intent, stats]) => (
                    <tr key={intent}>
                      <td className="px-3 py-2 font-medium text-[#252525]">{intent}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{stats.count}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{stats.avgTtftMs} ms</td>
                      <td className="px-3 py-2 text-right tabular-nums">{stats.avgTotalMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {perf && perf.recent.length > 0 ? (
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-[0.08em] text-[#77736C]">Recent requests</div>
            <div className="overflow-x-auto border border-[#E4E0D8] bg-[#FFFFFF]">
              <table className="w-full text-[11px]">
                <thead className="bg-[#EFECE5] text-[#5C574F] text-left">
                  <tr>
                    <th className="px-2.5 py-2 font-medium">Time</th>
                    <th className="px-2.5 py-2 font-medium">Intent</th>
                    <th className="px-2.5 py-2 font-medium">Model</th>
                    <th className="px-2.5 py-2 font-medium text-right">Search</th>
                    <th className="px-2.5 py-2 font-medium text-right">TTFT</th>
                    <th className="px-2.5 py-2 font-medium text-right">Total</th>
                    <th className="px-2.5 py-2 font-medium text-right">Cache</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E0D8]">
                  {perf.recent.map((row, i) => (
                    <tr key={`${row.timestamp}_${i}`}>
                      <td className="px-2.5 py-1.5 tabular-nums text-[#77736C]">
                        {new Date(row.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="px-2.5 py-1.5 font-medium text-[#252525]">{row.intent}</td>
                      <td className="px-2.5 py-1.5 text-[#5C574F]">{row.modelName}</td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums">
                        {Math.round(row.dbRetrievalMs + row.searchMs)} ms
                      </td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums">{row.ttftMs} ms</td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums">{row.totalMs} ms</td>
                      <td className="px-2.5 py-1.5 text-right text-[#617565]">
                        {row.cacheHit ? 'Hit' : 'Miss'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#77736C]">
            No requests recorded yet since the server started. Ask a question in The Memory Companion to populate timings.
          </p>
        )}
      </section>

      {/* Retrieval Test Preview */}
      <form onSubmit={handleTestRetrieval} className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-4">
        <div className="space-y-1">
          <h3 className="font-serif text-xl">Test archive retrieval</h3>
          <p className="text-xs text-[#6E675D]">
            Preview which approved public records match a search phrase (English, Nepali, or Romanized Nepali). No visitor conversations are stored.
          </p>
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#77736C]" />
            <input
              value={testQuery}
              onChange={(e) => setTestQuery(e.target.value)}
              placeholder="Try: song, pokhara, friend, geet..."
              className="w-full pl-9 pr-3 py-2 bg-[#FFFFFF] border border-[#D8D1C6] text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={testing || !testQuery.trim()}
            className="px-4 py-2 bg-[#445648] text-[#F5F1E9] text-xs cursor-pointer disabled:opacity-50"
          >
            {testing ? 'Searching...' : 'Test search'}
          </button>
        </div>

        {testResults && (
          <div className="divide-y divide-[#E4E0D8] border border-[#E4E0D8] bg-[#FFFFFF]">
            {testResults.length === 0 ? (
              <p className="p-4 text-xs text-[#77736C]">No matching public records found for that phrase.</p>
            ) : (
              testResults.map((hit) => (
                <div key={hit.key} className="p-3.5 flex items-start justify-between gap-4 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-medium text-[#252525] truncate">{hit.title}</div>
                    <div className="text-[#77736C] truncate">
                      {hit.typeLabel} · {hit.key}
                      {hit.dateLabel ? ` · ${hit.dateLabel}` : ''}
                    </div>
                    {hit.matchedFields && hit.matchedFields.length > 0 && (
                      <div className="text-[10.5px] text-[#8B7460] truncate">
                        matched: {hit.matchedFields.join(', ')}
                      </div>
                    )}
                    {hit.snippet && (
                      <p className="text-[11px] text-[#5E584F] line-clamp-2 pt-0.5">{hit.snippet}</p>
                    )}
                  </div>
                  <span className="tabular-nums text-[11px] text-[#617565] shrink-0">
                    score {hit.score}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </form>
    </div>
  );
}
