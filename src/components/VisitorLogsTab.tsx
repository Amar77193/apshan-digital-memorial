import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ExternalLink,
  Globe,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { formatTimestamp } from '../lib/memorialService';
import {
  deleteVisitorLog,
  deleteVisitorLogsBatch,
  loadVisitorLogs,
} from '../lib/visitorLogService';
import type { VisitorLogEntry } from '../types/memorial';

type LogFilter = 'all' | 'visit' | 'gps' | 'admin_login';
type DatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

function toLocalDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateBoundary(dateStr: string, endOfDay: boolean): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = endOfDay
    ? new Date(y, m - 1, d, 23, 59, 59, 999)
    : new Date(y, m - 1, d, 0, 0, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function extractEntryDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    const d = (value as { toDate: () => Date }).toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'seconds' in value &&
    typeof (value as { seconds: unknown }).seconds === 'number'
  ) {
    const sec = (value as { seconds: number }).seconds;
    const ns =
      'nanoseconds' in value && typeof (value as { nanoseconds: unknown }).nanoseconds === 'number'
        ? (value as { nanoseconds: number }).nanoseconds
        : 0;
    const d = new Date(sec * 1000 + Math.floor(ns / 1_000_000));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'string') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatEntryTime(value: unknown): string {
  const dt = extractEntryDate(value);
  if (!dt) return formatTimestamp(value);
  return dt.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function summarizeDevice(ua: string): string {
  if (!ua) return 'Unknown device';
  const os = /iPhone/i.test(ua)
    ? 'iPhone'
    : /iPad/i.test(ua)
      ? 'iPad'
      : /Android/i.test(ua)
        ? 'Android'
        : /Mac OS X|Macintosh/i.test(ua)
          ? 'macOS'
          : /Windows/i.test(ua)
            ? 'Windows'
            : /Linux/i.test(ua)
              ? 'Linux'
              : 'Other OS';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/i.test(ua)
      ? 'Opera'
      : /Chrome\/|CriOS\//i.test(ua)
        ? 'Chrome'
        : /Firefox\/|FxiOS\//i.test(ua)
          ? 'Firefox'
          : /Safari\//i.test(ua)
            ? 'Safari'
            : 'Browser';
  return `${browser} · ${os}`;
}

function eventLabel(entry: VisitorLogEntry): string {
  if (entry.eventType === 'admin_login') return 'Admin Login';
  if (entry.eventType === 'gps_granted') return 'GPS Shared';
  return 'Visitor Visit';
}

function buildMapsUrl(lat: number, lng: number): string {
  const safeLat = Number.isFinite(lat) ? lat.toFixed(6) : '0';
  const safeLng = Number.isFinite(lng) ? lng.toFixed(6) : '0';
  return `https://www.google.com/maps?q=${encodeURIComponent(`${safeLat},${safeLng}`)}`;
}

export function VisitorLogsTab() {
  const [logs, setLogs] = useState<VisitorLogEntry[]>([]);
  const [filter, setFilter] = useState<LogFilter>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);
  const lastClickedIndexRef = useRef<number | null>(null);
  const shiftPressedRef = useRef(false);

  const dateBounds = useMemo(() => {
    const startDate = fromDate ? parseDateBoundary(fromDate, false) : null;
    const endDate = toDate ? parseDateBoundary(toDate, true) : null;
    return { startDate, endDate };
  }, [fromDate, toDate]);

  const hasDateRange = Boolean(dateBounds.startDate || dateBounds.endDate);

  const fetchLogs = useCallback(
    async (
      isRefresh = false,
      overrideRange?: { startDate?: Date | null; endDate?: Date | null },
    ) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg('');
      setStatusNote('');
      try {
        const range = overrideRange ?? dateBounds;
        const hasServerRange = Boolean(range.startDate || range.endDate);
        const rows = await loadVisitorLogs({
          maxRows: hasServerRange ? 500 : 300,
          startDate: range.startDate ?? null,
          endDate: range.endDate ?? null,
        });
        setLogs(rows);
        setSelectedIds(new Set());
        setConfirmBulkDelete(false);
        lastClickedIndexRef.current = null;
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Unable to load visitor logs.';
        if (raw.toLowerCase().includes('permission') || raw.toLowerCase().includes('insufficient')) {
          setErrorMsg(
            'Visitor logs access is waiting for the updated firestore.rules to be deployed on the Firebase project (trusty-magnet-513712-t8).',
          );
        } else {
          setErrorMsg(raw);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [dateBounds],
  );

  useEffect(() => {
    fetchLogs(false, { startDate: null, endDate: null });
    // Initial load fetches recent entries; subsequent range fetches happen on Refresh or explicit server load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyDatePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    setConfirmBulkDelete(false);
    setStatusNote('');
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
      return;
    }
    const now = new Date();
    const todayStr = toLocalDateInputValue(now);
    if (preset === 'today') {
      setFromDate(todayStr);
      setToDate(todayStr);
      return;
    }
    const daysBack = preset === '7d' ? 6 : 29;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysBack);
    setFromDate(toLocalDateInputValue(start));
    setToDate(todayStr);
  };

  const handleFromDateChange = (nextFrom: string) => {
    setFromDate(nextFrom);
    if (nextFrom && toDate && nextFrom > toDate) {
      setToDate(nextFrom);
    }
    setDatePreset(nextFrom || toDate ? 'custom' : 'all');
    setConfirmBulkDelete(false);
    setStatusNote('');
  };

  const handleToDateChange = (nextTo: string) => {
    setToDate(nextTo);
    if (nextTo && fromDate && nextTo < fromDate) {
      setFromDate(nextTo);
    }
    setDatePreset(fromDate || nextTo ? 'custom' : 'all');
    setConfirmBulkDelete(false);
    setStatusNote('');
  };

  const dateFilteredLogs = useMemo(() => {
    const { startDate, endDate } = dateBounds;
    if (!startDate && !endDate) return logs;
    const startMs = startDate ? startDate.getTime() : -Infinity;
    const endMs = endDate ? endDate.getTime() : Infinity;

    return logs.filter((entry) => {
      const dt = extractEntryDate(entry.createdAt);
      if (!dt) return false;
      const ms = dt.getTime();
      return ms >= startMs && ms <= endMs;
    });
  }, [logs, dateBounds]);

  const stats = useMemo(() => {
    const countries = new Set<string>();
    let gpsCount = 0;
    let adminLogins = 0;
    for (const row of dateFilteredLogs) {
      const c = (row.country || '').trim();
      if (c && c !== 'Unknown' && c !== 'Local / Private Network') {
        countries.add(c);
      }
      if (row.hasGps) gpsCount += 1;
      if (row.eventType === 'admin_login') adminLogins += 1;
    }
    return {
      total: dateFilteredLogs.length,
      countries: countries.size,
      gpsCount,
      adminLogins,
    };
  }, [dateFilteredLogs]);

  const filteredLogs = useMemo(() => {
    if (filter === 'all') return dateFilteredLogs;
    if (filter === 'gps') return dateFilteredLogs.filter((r) => r.hasGps);
    if (filter === 'admin_login') {
      return dateFilteredLogs.filter((r) => r.eventType === 'admin_login');
    }
    return dateFilteredLogs.filter((r) => r.eventType === 'visit');
  }, [dateFilteredLogs, filter]);

  // Keep selectedIds synced strictly to currently visible rows so hidden entries are never deleted unexpectedly
  useEffect(() => {
    const visibleSet = new Set(filteredLogs.map((r) => r.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (visibleSet.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
    lastClickedIndexRef.current = null;
  }, [filteredLogs]);

  const selectedCount = selectedIds.size;
  const allFilteredSelected =
    filteredLogs.length > 0 && filteredLogs.every((row) => selectedIds.has(row.id));
  const someFilteredSelected = selectedCount > 0 && !allFilteredSelected;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  const toggleSelectAllVisible = () => {
    setConfirmBulkDelete(false);
    setStatusNote('');
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredLogs.map((r) => r.id)));
    }
  };

  const toggleRowSelection = (
    rowId: string,
    rowIndex: number,
    shiftKey: boolean,
  ) => {
    setConfirmBulkDelete(false);
    setStatusNote('');
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (
        shiftKey &&
        lastClickedIndexRef.current !== null &&
        lastClickedIndexRef.current >= 0 &&
        lastClickedIndexRef.current < filteredLogs.length
      ) {
        const start = Math.min(lastClickedIndexRef.current, rowIndex);
        const end = Math.max(lastClickedIndexRef.current, rowIndex);
        const shouldSelect = !prev.has(rowId);
        for (let i = start; i <= end; i += 1) {
          const targetId = filteredLogs[i]?.id;
          if (!targetId) continue;
          if (shouldSelect) next.add(targetId);
          else next.delete(targetId);
        }
      } else if (next.has(rowId)) {
        next.delete(rowId);
      } else {
        next.add(rowId);
      }
      return next;
    });
    lastClickedIndexRef.current = rowIndex;
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setErrorMsg('');
    setStatusNote('');
    try {
      await deleteVisitorLog(id);
      setLogs((prev) => prev.filter((row) => row.id !== id));
      setSelectedIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete log entry.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleBulkDelete = async () => {
    const idsToDelete = Array.from(selectedIds);
    if (idsToDelete.length === 0) return;

    setBulkDeleting(true);
    setErrorMsg('');
    setStatusNote('');
    try {
      const deletedCount = await deleteVisitorLogsBatch(idsToDelete);
      const removed = new Set(idsToDelete);
      setLogs((prev) => prev.filter((row) => !removed.has(row.id)));
      setSelectedIds(new Set());
      setConfirmBulkDelete(false);
      lastClickedIndexRef.current = null;
      setStatusNote(
        `Deleted ${deletedCount} visitor ${deletedCount === 1 ? 'log' : 'logs'}.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete selected visitor logs.',
      );
    } finally {
      setBulkDeleting(false);
    }
  };

  if (loading) {
    return <p className="text-xs text-[#5E584F]">Loading visitor login records...</p>;
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#617565]" strokeWidth={1.6} />
            <h2 className="font-serif text-3xl">Visitor Logs</h2>
          </div>
          <p className="text-xs text-[#5E584F] leading-relaxed max-w-2xl">
            Private timeline of visitor arrivals and administrator logins, including server-detected IP address, country, timestamp, and optional GPS coordinates. Visible only to verified administrators.
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchLogs(true)}
          disabled={refreshing || bulkDeleting}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#B8B3AA] bg-[#FFFFFF] text-xs hover:border-[#232323] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing...' : hasDateRange ? 'Refresh range' : 'Refresh'}
        </button>
      </div>

      {errorMsg && (
        <div className="border border-[#A44835] bg-[#F7E8E4] px-4 py-3 text-xs text-[#7D2614] space-y-1.5">
          <p>{errorMsg}</p>
          {errorMsg.includes('firestore.rules') && (
            <p>
              Publish the updated <code className="font-mono">firestore.rules</code> from the owner account (
              <strong>amarrana8008@gmail.com</strong>) in{' '}
              <a
                href="https://console.firebase.google.com/project/trusty-magnet-513712-t8/firestore"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 font-medium"
              >
                Firebase Console → Firestore Database
              </a>{' '}
              (select <code className="font-mono">ai-studio-f57311a1-48bd-4f9c-b9d4-c68f6c40b7ed</code> → Rules → Publish), then click <strong>Refresh</strong>.
            </p>
          )}
        </div>
      )}

      {statusNote && (
        <div className="flex items-center justify-between gap-3 border border-[#C6D1C6] bg-[#EDF2EC] px-4 py-2.5 text-xs text-[#2D4030]">
          <span>{statusNote}</span>
          <button
            type="button"
            onClick={() => setStatusNote('')}
            aria-label="Dismiss notice"
            className="p-0.5 hover:text-[#232323] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 space-y-1">
          <div className="text-[11px] uppercase tracking-[0.08em] text-[#77736C]">
            {hasDateRange ? 'Entries in range' : 'Total entries'}
          </div>
          <div className="font-serif text-2xl tabular-nums">{stats.total}</div>
        </div>
        <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 space-y-1">
          <div className="text-[11px] uppercase tracking-[0.08em] text-[#77736C]">Countries</div>
          <div className="font-serif text-2xl tabular-nums">{stats.countries}</div>
        </div>
        <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 space-y-1">
          <div className="text-[11px] uppercase tracking-[0.08em] text-[#77736C]">GPS shared</div>
          <div className="font-serif text-2xl tabular-nums">{stats.gpsCount}</div>
        </div>
        <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 space-y-1">
          <div className="text-[11px] uppercase tracking-[0.08em] text-[#77736C]">Admin logins</div>
          <div className="font-serif text-2xl tabular-nums">{stats.adminLogins}</div>
        </div>
      </div>

      {/* Filters: Event Type & Date Range */}
      <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `All (${stats.total})` },
                { id: 'visit', label: 'Visits' },
                { id: 'gps', label: `GPS Shared (${stats.gpsCount})` },
                { id: 'admin_login', label: `Admin Logins (${stats.adminLogins})` },
              ] as { id: LogFilter; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-3 py-1.5 text-xs border cursor-pointer transition-colors whitespace-nowrap ${
                  filter === item.id
                    ? 'bg-[#232323] text-[#F5F1E9] border-[#232323]'
                    : 'bg-[#FFFFFF] text-[#5E584F] border-[#D8D1C6] hover:border-[#232323]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All dates' },
                { id: 'today', label: 'Today' },
                { id: '7d', label: 'Last 7 days' },
                { id: '30d', label: 'Last 30 days' },
              ] as { id: DatePreset; label: string }[]
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyDatePreset(preset.id)}
                className={`px-2.5 py-1.5 text-[11px] border cursor-pointer transition-colors whitespace-nowrap ${
                  datePreset === preset.id
                    ? 'bg-[#EFECE5] text-[#232323] border-[#232323] font-medium'
                    : 'bg-[#FFFFFF] text-[#5E584F] border-[#D8D1C6] hover:border-[#232323]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2.5 border-t border-[#E4E0D8]">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#5E584F] font-medium">
            <Calendar className="w-3.5 h-3.5 text-[#617565]" />
            Date range
          </span>
          <label className="inline-flex items-center gap-1.5 text-xs text-[#5E584F]">
            <span>From</span>
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => handleFromDateChange(e.target.value)}
              aria-label="Filter logs from date"
              className="px-2.5 py-1 border border-[#D8D1C6] bg-[#FFFFFF] text-xs text-[#232323] focus:outline-none focus:border-[#232323]"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-[#5E584F]">
            <span>To</span>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => handleToDateChange(e.target.value)}
              aria-label="Filter logs to date"
              className="px-2.5 py-1 border border-[#D8D1C6] bg-[#FFFFFF] text-xs text-[#232323] focus:outline-none focus:border-[#232323]"
            />
          </label>

          {hasDateRange && (
            <>
              <button
                type="button"
                onClick={() => fetchLogs(true)}
                disabled={refreshing}
                className="px-2.5 py-1 border border-[#B8B3AA] bg-[#FFFFFF] text-[11px] text-[#232323] hover:border-[#232323] cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {refreshing ? 'Loading range...' : 'Query server for range'}
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('all')}
                className="px-2 py-1 text-[11px] text-[#5E584F] hover:text-[#232323] underline underline-offset-2 cursor-pointer whitespace-nowrap"
              >
                Clear dates
              </button>
            </>
          )}
        </div>
      </div>

      {/* Bulk Selection & Multi-Delete Bar */}
      {filteredLogs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[#D8D1C6] bg-[#FAF7F2] px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[#252525] tabular-nums">
              {selectedCount > 0 ? (
                <>
                  <strong>{selectedCount}</strong> of {filteredLogs.length} visible selected
                </>
              ) : (
                <>
                  Showing <strong className="font-medium">{filteredLogs.length}</strong>{' '}
                  {filteredLogs.length === 1 ? 'entry' : 'entries'} · Select rows to delete multiple (Shift+click for range)
                </>
              )}
            </span>
            {filteredLogs.length > 0 && !allFilteredSelected && (
              <button
                type="button"
                onClick={() => {
                  setConfirmBulkDelete(false);
                  setSelectedIds(new Set(filteredLogs.map((r) => r.id)));
                }}
                className="text-[#232323] underline underline-offset-2 hover:text-[#445648] cursor-pointer whitespace-nowrap"
              >
                Select all {filteredLogs.length}
              </button>
            )}
            {selectedCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedIds(new Set());
                  setConfirmBulkDelete(false);
                }}
                className="text-[#5E584F] underline underline-offset-2 hover:text-[#232323] cursor-pointer whitespace-nowrap"
              >
                Clear selection
              </button>
            )}
          </div>

          {selectedCount > 0 && !confirmBulkDelete && (
            <button
              type="button"
              onClick={() => setConfirmBulkDelete(true)}
              disabled={bulkDeleting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#7D2614] text-[#FFFFFF] text-xs hover:bg-[#611C0E] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete selected ({selectedCount})
            </button>
          )}
        </div>
      )}

      {/* Inline Bulk Delete Confirmation */}
      {confirmBulkDelete && selectedCount > 0 && (
        <div
          role="alertdialog"
          aria-label="Confirm deleting selected visitor logs"
          className="flex flex-wrap items-center justify-between gap-3 border border-[#A44835] bg-[#F7E8E4] px-4 py-3 text-xs text-[#7D2614]"
        >
          <span>
            Delete <strong>{selectedCount}</strong> selected visitor{' '}
            {selectedCount === 1 ? 'log' : 'logs'}? This cannot be undone.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBulkDelete}
              disabled={bulkDeleting}
              className="px-3 py-1.5 bg-[#7D2614] text-[#FFFFFF] hover:bg-[#611C0E] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {bulkDeleting ? 'Deleting...' : `Confirm delete (${selectedCount})`}
            </button>
            <button
              type="button"
              onClick={() => setConfirmBulkDelete(false)}
              disabled={bulkDeleting}
              className="px-3 py-1.5 border border-[#C6A299] bg-[#FFFFFF] text-[#5E584F] hover:text-[#232323] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Log Table */}
      <div className="border border-[#D8D1C6] bg-[#FAF7F2] overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#77736C] space-y-2">
            <p>No visitor logs match the current filter and date range.</p>
            {(hasDateRange || filter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  applyDatePreset('all');
                }}
                className="underline underline-offset-2 text-[#232323] cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto touch-scroll">
            <table className="w-full text-xs">
              <thead className="bg-[#EFECE5] text-[#5C574F] text-left border-b border-[#D8D1C6]">
                <tr>
                  <th className="w-10 px-3 py-2.5">
                    <input
                      ref={selectAllCheckboxRef}
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="Select all visible visitor logs"
                      className="w-3.5 h-3.5 accent-[#232323] cursor-pointer align-middle"
                    />
                  </th>
                  <th className="px-3.5 py-2.5 font-medium">Time</th>
                  <th className="px-3.5 py-2.5 font-medium">Event</th>
                  <th className="px-3.5 py-2.5 font-medium">IP Address</th>
                  <th className="px-3.5 py-2.5 font-medium">Location / Country</th>
                  <th className="px-3.5 py-2.5 font-medium">GPS Coordinates</th>
                  <th className="px-3.5 py-2.5 font-medium">Device</th>
                  <th className="px-3.5 py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E0D8] bg-[#FFFFFF]">
                {filteredLogs.map((entry, idx) => {
                  const placeParts = [entry.city, entry.region, entry.country].filter(Boolean);
                  const placeText = placeParts.length > 0 ? placeParts.join(', ') : 'Unknown';
                  const isSelected = selectedIds.has(entry.id);
                  return (
                    <tr
                      key={entry.id}
                      className={`align-top transition-colors ${
                        isSelected ? 'bg-[#F3EFE6]' : 'hover:bg-[#FAF7F2]/60'
                      }`}
                    >
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onClick={(e) => {
                            shiftPressedRef.current = e.shiftKey;
                          }}
                          onChange={() => {
                            const shift = shiftPressedRef.current;
                            shiftPressedRef.current = false;
                            toggleRowSelection(entry.id, idx, shift);
                          }}
                          aria-label={`Select log from ${placeText} at ${formatEntryTime(entry.createdAt)}`}
                          className="w-3.5 h-3.5 accent-[#232323] cursor-pointer mt-0.5"
                        />
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap text-[#252525] tabular-nums">
                        <div>{formatEntryTime(entry.createdAt)}</div>
                        {entry.timezone && (
                          <div className="text-[10.5px] text-[#77736C]">{entry.timezone}</div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 font-medium text-[#252525]">
                          {entry.eventType === 'admin_login' && (
                            <ShieldCheck className="w-3.5 h-3.5 text-[#617565]" />
                          )}
                          <span>{eventLabel(entry)}</span>
                        </div>
                        {entry.authEmail && (
                          <div className="text-[10.5px] text-[#77736C] max-w-[180px] truncate">
                            {entry.authEmail}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap font-mono text-[11px] text-[#33302B]">
                        {entry.ip || 'unknown'}
                      </td>
                      <td className="px-3.5 py-3 text-[#252525]">
                        <div className="font-medium">
                          {placeText}
                          {entry.countryCode ? (
                            <span className="ml-1.5 text-[10px] text-[#77736C] uppercase">
                              ({entry.countryCode})
                            </span>
                          ) : null}
                        </div>
                        {entry.activeSection && (
                          <div className="text-[10.5px] text-[#77736C]">
                            Section: {entry.activeSection}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        {entry.hasGps ? (
                          <a
                            href={buildMapsUrl(entry.gpsLat, entry.gpsLng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            referrerPolicy="no-referrer"
                            className="inline-flex items-center gap-1 text-[#445648] hover:underline tabular-nums"
                          >
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span>
                              {entry.gpsLat.toFixed(4)}, {entry.gpsLng.toFixed(4)}
                            </span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                          </a>
                        ) : (
                          <span className="text-[11px] text-[#77736C] capitalize">
                            {entry.gpsStatus}
                          </span>
                        )}
                        {entry.hasGps && entry.gpsAccuracy > 0 && (
                          <div className="text-[10.5px] text-[#77736C] tabular-nums">
                            ±{Math.round(entry.gpsAccuracy)} m
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap text-[#5E584F]">
                        {summarizeDevice(entry.userAgent)}
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDelete(entry.id)}
                          disabled={deletingId === entry.id || bulkDeleting}
                          aria-label="Delete visitor log"
                          className="p-1.5 text-[#77736C] hover:text-[#7D2614] cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
