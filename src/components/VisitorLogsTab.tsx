import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Globe, MapPin, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { formatTimestamp } from '../lib/memorialService';
import { deleteVisitorLog, loadVisitorLogs } from '../lib/visitorLogService';
import type { VisitorLogEntry } from '../types/memorial';

type LogFilter = 'all' | 'visit' | 'gps' | 'admin_login';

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
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchLogs = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');
    try {
      const rows = await loadVisitorLogs(200);
      setLogs(rows);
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
  }, []);

  useEffect(() => {
    fetchLogs(false);
  }, [fetchLogs]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setErrorMsg('');
    try {
      await deleteVisitorLog(id);
      setLogs((prev) => prev.filter((row) => row.id !== id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete log entry.');
    } finally {
      setDeletingId(null);
    }
  };

  const stats = useMemo(() => {
    const countries = new Set<string>();
    let gpsCount = 0;
    let adminLogins = 0;
    for (const row of logs) {
      const c = (row.country || '').trim();
      if (c && c !== 'Unknown' && c !== 'Local / Private Network') {
        countries.add(c);
      }
      if (row.hasGps) gpsCount += 1;
      if (row.eventType === 'admin_login') adminLogins += 1;
    }
    return {
      total: logs.length,
      countries: countries.size,
      gpsCount,
      adminLogins,
    };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    if (filter === 'all') return logs;
    if (filter === 'gps') return logs.filter((r) => r.hasGps);
    if (filter === 'admin_login') return logs.filter((r) => r.eventType === 'admin_login');
    return logs.filter((r) => r.eventType === 'visit');
  }, [logs, filter]);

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
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#B8B3AA] bg-[#FFFFFF] text-xs hover:border-[#232323] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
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

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 space-y-1">
          <div className="text-[11px] uppercase tracking-[0.08em] text-[#77736C]">Total entries</div>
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

      {/* Filters */}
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
            className={`px-3 py-1.5 text-xs border cursor-pointer transition-colors ${
              filter === item.id
                ? 'bg-[#232323] text-[#F5F1E9] border-[#232323]'
                : 'bg-[#FFFFFF] text-[#5E584F] border-[#D8D1C6] hover:border-[#232323]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Log Table */}
      <div className="border border-[#D8D1C6] bg-[#FAF7F2] overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#77736C]">
            No visitor logs recorded under this filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto touch-scroll">
            <table className="w-full text-xs">
              <thead className="bg-[#EFECE5] text-[#5C574F] text-left border-b border-[#D8D1C6]">
                <tr>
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
                {filteredLogs.map((entry) => {
                  const placeParts = [entry.city, entry.region, entry.country].filter(Boolean);
                  const placeText = placeParts.length > 0 ? placeParts.join(', ') : 'Unknown';
                  return (
                    <tr key={entry.id} className="align-top hover:bg-[#FAF7F2]/60">
                      <td className="px-3.5 py-3 whitespace-nowrap text-[#252525] tabular-nums">
                        <div>{formatTimestamp(entry.createdAt)}</div>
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
                          disabled={deletingId === entry.id}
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
