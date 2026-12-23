import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Download } from 'lucide-react';
import {
  computeFilteredStats,
  exportIncidentsCsv,
  type DatasetBundle,
} from '../data/analytics';
import type { IncidentFilterState } from '../types';

interface OverviewViewProps {
  dataset: DatasetBundle;
  deduplicatedOnly: boolean;
  isDark: boolean;
  onToggleDeduplicated: (value: boolean) => void;
  onNavigateIncidents: (partialFilter: Partial<IncidentFilterState>) => void;
  onInspectSite: (siteId: string) => void;
}

export function OverviewView({
  dataset,
  deduplicatedOnly,
  isDark,
  onToggleDeduplicated,
  onNavigateIncidents,
  onInspectSite,
}: OverviewViewProps) {
  const chartGridColor = isDark ? '#334155' : '#e2e8f0';
  const chartTickColor = isDark ? '#cbd5e1' : '#334155';
  const chartMutedTickColor = isDark ? '#94a3b8' : '#64748b';
  const chartCursorFill = isDark ? 'rgba(30, 41, 59, 0.55)' : '#f8fafc';
  const chartTooltipStyle = isDark
    ? {
        borderRadius: 6,
        border: '1px solid #475569',
        backgroundColor: '#0f172a',
        color: '#f1f5f9',
        fontSize: 12,
      }
    : {
        borderRadius: 6,
        border: '1px solid #cbd5e1',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        fontSize: 12,
      };
  const activeIncidents = useMemo(
    () =>
      deduplicatedOnly
        ? dataset.enrichedIncidents.filter((row) => !row.isDuplicateLog)
        : dataset.enrichedIncidents,
    [deduplicatedOnly, dataset]
  );

  const stats = useMemo(() => computeFilteredStats(activeIncidents), [activeIncidents]);

  // Overall live database KPIs (always reflect all OPEN & CLOSED tickets in database)
  const summaryTotals = useMemo(() => {
    const all = dataset.enrichedIncidents;
    const open = all.filter((i) => i.status === 'OPEN').length;
    const closed = all.filter((i) => i.status === 'CLOSED').length;
    const total = open + closed;
    const mttrSamples = all
      .filter((i) => i.status === 'CLOSED')
      .map((i) => i.mttrHours)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0);
    const avgMttrHours =
      mttrSamples.length > 0
        ? Math.round((mttrSamples.reduce((acc, v) => acc + v, 0) / mttrSamples.length) * 100) / 100
        : null;
    return {
      total,
      open,
      closed,
      mttrCount: mttrSamples.length,
      avgMttrHours,
    };
  }, [dataset]);

  // Top 8 repeat incident sites within current filtered rows
  const top8SiteChart = useMemo(() => {
    const counts = new Map<string, { siteId: string; siteName: string; total: number; open: number; closed: number }>();
    for (const r of activeIncidents) {
      const existing = counts.get(r.siteId) ?? {
        siteId: r.siteId,
        siteName: r.siteName,
        total: 0,
        open: 0,
        closed: 0,
      };
      existing.total += 1;
      if (r.status === 'OPEN') existing.open += 1;
      else existing.closed += 1;
      counts.set(r.siteId, existing);
    }
    return Array.from(counts.values())
      .sort((a, b) => b.total - a.total || b.open - a.open || a.siteId.localeCompare(b.siteId))
      .slice(0, 8);
  }, [activeIncidents]);

  const topRepeatSites = useMemo(() => {
    return dataset.siteSummaries
      .map((s) => {
        const logs = activeIncidents.filter((i) => i.siteId === s.siteId);
        return {
          ...s,
          displayLogs: logs.length,
          displayOpen: logs.filter((i) => i.status === 'OPEN').length,
        };
      })
      .filter((s) => s.displayLogs > 0)
      .sort((a, b) => b.displayLogs - a.displayLogs || b.displayOpen - a.displayOpen)
      .slice(0, 10);
  }, [activeIncidents, dataset]);

  return (
    <div className="space-y-6">
      {/* Header & Deduplication Mode */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Telkomsat Starlink · Monitoring &amp; Master Site
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Dashboard Gangguan &amp; Performa Layanan
          </h1>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
            Rekonsiliasi {dataset.enrichedIncidents.length} log tiket gangguan dengan{' '}
            {dataset.enrichedBillingSites.length} Master Site CNOP Satellite.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          {dataset.reconciliationSummary.duplicateLogRowCount > 0 && (
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800/90 p-1"
              role="group"
              aria-label="Mode deduplikasi tiket"
            >
              <button
                type="button"
                onClick={() => onToggleDeduplicated(false)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  !deduplicatedOnly
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Semua Log ({dataset.enrichedIncidents.length})
              </button>
              <button
                type="button"
                onClick={() => onToggleDeduplicated(true)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  deduplicatedOnly
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Unik ({dataset.uniqueTicketCount})
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => exportIncidentsCsv(activeIncidents, 'tiket_starlink.csv')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() =>
            onNavigateIncidents({
              status: 'ALL',
              duplicateMode: 'ALL',
            })
          }
          className="group relative flex flex-col items-center justify-center rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm px-4 py-5 text-center transition-colors hover:border-slate-300 dark:hover:border-slate-600 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <ArrowUpRight className="absolute right-3 top-3 h-3.5 w-3.5 text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-200" />
          <div className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
            TOTAL TIKET
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summaryTotals.total}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigateIncidents({
              status: 'OPEN',
              duplicateMode: 'ALL',
            })
          }
          className="group relative flex flex-col items-center justify-center rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm px-4 py-5 text-center transition-colors hover:border-slate-300 dark:hover:border-slate-600 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <ArrowUpRight className="absolute right-3 top-3 h-3.5 w-3.5 text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-200" />
          <div className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
            OPEN
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-red-700 dark:text-red-400">
            {summaryTotals.open}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigateIncidents({
              status: 'CLOSED',
              duplicateMode: 'ALL',
            })
          }
          className="group relative flex flex-col items-center justify-center rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm px-4 py-5 text-center transition-colors hover:border-slate-300 dark:hover:border-slate-600 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <ArrowUpRight className="absolute right-3 top-3 h-3.5 w-3.5 text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-slate-200" />
          <div className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
            CLOSED
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {summaryTotals.closed}
          </div>
        </button>

        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm px-4 py-5 text-center">
          <div className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
            AVERAGE MTTR CLOSED
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              summaryTotals.avgMttrHours !== null
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {summaryTotals.avgMttrHours !== null
              ? `${summaryTotals.avgMttrHours.toFixed(2).replace('.', ',')} Jam`
              : '—'}
          </div>
        </div>
      </section>

      {/* 3-Column Charts Grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Chart 1: Tiket per Regional TSEL */}
        <div className="flex flex-col rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Tiket per Regional TSEL
              </h2>
            </div>
          </div>
          <div className="mt-4 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.regionalBreakdown}
                margin={{ top: 8, right: 8, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridColor} />
                <XAxis
                  dataKey="regional"
                  tick={{ fontSize: 10, fill: chartTickColor }}
                  axisLine={{ stroke: chartGridColor }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: chartMutedTickColor }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: chartCursorFill }}
                  contentStyle={chartTooltipStyle}
                />
                <Bar
                  dataKey="open"
                  name="OPEN"
                  stackId="a"
                  fill="#dc2626"
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const reg = (entry?.payload as { regional?: string } | undefined)?.regional;
                    if (reg) onNavigateIncidents({ regional: reg });
                  }}
                />
                <Bar
                  dataKey="closed"
                  name="CLOSED"
                  stackId="a"
                  fill="#2563eb"
                  radius={[3, 3, 0, 0]}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const reg = (entry?.payload as { regional?: string } | undefined)?.regional;
                    if (reg) onNavigateIncidents({ regional: reg });
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Klasifikasi Penyebab */}
        <div className="flex flex-col rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm p-5">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Klasifikasi Penyebab
            </h2>
          </div>
          <div className="mt-4 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.rfoBreakdown}
                layout="vertical"
                margin={{ top: 4, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={chartGridColor} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: chartMutedTickColor }}
                  axisLine={{ stroke: chartGridColor }}
                  tickLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={112}
                  tick={{ fontSize: 10, fill: chartTickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: chartCursorFill }}
                  contentStyle={chartTooltipStyle}
                />
                <Bar
                  dataKey="open"
                  name="OPEN"
                  stackId="a"
                  fill="#dc2626"
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const cat = (entry?.payload as { category?: string } | undefined)?.category;
                    if (cat) {
                      onNavigateIncidents({
                        rfoCategory: cat,
                        duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
                      });
                    }
                  }}
                />
                <Bar
                  dataKey="closed"
                  name="CLOSED"
                  stackId="a"
                  fill={isDark ? '#60a5fa' : '#1e293b'}
                  radius={[0, 3, 3, 0]}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const cat = (entry?.payload as { category?: string } | undefined)?.category;
                    if (cat) {
                      onNavigateIncidents({
                        rfoCategory: cat,
                        duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
                      });
                    }
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: Top 8 Site Repeat Incident */}
        <div className="flex flex-col rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm p-5">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Top 8 Site Repeat Incident
            </h2>
          </div>
          <div className="mt-4 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={top8SiteChart}
                layout="vertical"
                margin={{ top: 4, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={chartGridColor} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: chartMutedTickColor }}
                  axisLine={{ stroke: chartGridColor }}
                  tickLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="siteId"
                  width={60}
                  tick={{ fontSize: 10, fill: chartTickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: chartCursorFill }}
                  contentStyle={chartTooltipStyle}
                />
                <Bar
                  dataKey="open"
                  name="OPEN"
                  stackId="a"
                  fill="#dc2626"
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const id = (entry?.payload as { siteId?: string } | undefined)?.siteId;
                    if (id) onInspectSite(id);
                  }}
                />
                <Bar
                  dataKey="closed"
                  name="CLOSED"
                  stackId="a"
                  fill="#0f766e"
                  radius={[0, 3, 3, 0]}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const id = (entry?.payload as { siteId?: string } | undefined)?.siteId;
                    if (id) onInspectSite(id);
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Top Repeat Sites Detail Table */}
      <section className="rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-slate-200 dark:border-slate-700/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Ringkasan Site dengan Gangguan Berulang
            </h2>
          </div>
          <button
            type="button"
            onClick={() =>
              onNavigateIncidents({
                duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
              })
            }
            className="text-xs font-medium text-blue-700 dark:text-sky-400 hover:text-blue-900 dark:hover:text-sky-300 self-start sm:self-auto"
          >
            Lihat semua tiket ({activeIncidents.length})
          </button>
        </div>

        <div className="table-scroll overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/70 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <th className="px-5 py-2.5">Site ID</th>
                <th className="px-4 py-2.5">Nama Site</th>
                <th className="px-4 py-2.5">Region CNOP · Far End Hub</th>
                <th className="px-4 py-2.5">Regional TSEL</th>
                <th className="px-4 py-2.5 text-right">Log Tiket</th>
                <th className="px-4 py-2.5 text-right">OPEN</th>
                <th className="px-5 py-2.5">Status Master Site</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {topRepeatSites.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-slate-500 dark:text-slate-400">
                    Tidak ada site yang cocok dengan filter aktif.
                  </td>
                </tr>
              ) : (
                topRepeatSites.map((s) => (
                  <tr
                    key={s.siteId}
                    onClick={() => onInspectSite(s.siteId)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <td className="px-5 py-2.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                      {s.siteId}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">
                      {s.ticketSiteNames.join(' / ')}
                      {s.hasNameDiscrepancy && (
                        <span className="ml-1.5 text-[11px] text-amber-700 dark:text-amber-400">(beda nama)</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {s.isMatched
                        ? `${s.billingRegion} · ${s.billingHub}`
                        : s.isRegionFallbackMapped
                        ? s.resolvedCnopRegion
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                      {s.ticketRegionals.join(', ')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {s.displayLogs}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                        s.displayOpen > 0 ? 'font-semibold text-red-700 dark:text-red-400' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {s.displayOpen}
                    </td>
                    <td className="px-5 py-2.5">
                      {s.isMatched ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          Terdaftar · {s.billingProvider}
                        </span>
                      ) : s.isRegionFallbackMapped ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          {s.resolvedCnopRegion}
                        </span>
                      ) : (
                        <span className="font-medium text-red-700 dark:text-red-400">Belum Tercatat</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
