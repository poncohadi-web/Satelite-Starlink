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
import { ArrowUpRight, Download, RotateCcw, Search } from 'lucide-react';
import {
  DATASET,
  INCIDENT_TYPES,
  REGIONALS,
  computeFilteredStats,
  computeInventoryStats,
  exportIncidentsCsv,
} from '../data/analytics';
import type { IncidentFilterState } from '../types';

interface OverviewViewProps {
  filters: IncidentFilterState;
  deduplicatedOnly: boolean;
  onUpdateFilters: (partial: Partial<IncidentFilterState>) => void;
  onResetFilters: () => void;
  onToggleDeduplicated: (value: boolean) => void;
  onNavigateIncidents: (partialFilter: Partial<IncidentFilterState>) => void;
  onInspectSite: (siteId: string) => void;
}

export function OverviewView({
  filters,
  deduplicatedOnly,
  onUpdateFilters,
  onResetFilters,
  onToggleDeduplicated,
  onNavigateIncidents,
  onInspectSite,
}: OverviewViewProps) {
  const inventoryStats = useMemo(() => computeInventoryStats(), []);

  const cnopRegionOptions = useMemo(() => {
    const regions = inventoryStats.regions.map((r) => r.region);
    return [...regions, 'Unmatched'];
  }, [inventoryStats]);

  const activeIncidents = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return DATASET.enrichedIncidents.filter((row) => {
      if (deduplicatedOnly && row.isDuplicateLog) return false;
      if (filters.status !== 'ALL' && row.status !== filters.status) return false;
      if (filters.regional !== 'ALL' && row.regional !== filters.regional) return false;
      if (filters.incidentType !== 'ALL' && row.incidentType !== filters.incidentType) return false;
      if (filters.cnopRegion !== 'ALL') {
        if (row.resolvedCnopRegion !== filters.cnopRegion) return false;
      }
      if (q) {
        const hay = [
          row.ticketNumber,
          row.siteId,
          row.siteName,
          row.regional,
          row.rfoCategory,
          row.rfoDetail,
          row.resolvedCnopRegion === 'Unmatched' ? '' : row.resolvedCnopRegion,
          row.primaryBilling?.farSiteHub ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filters, deduplicatedOnly]);

  const stats = useMemo(() => computeFilteredStats(activeIncidents), [activeIncidents]);

  const openCount = activeIncidents.filter((i) => i.status === 'OPEN').length;
  const closedCount = activeIncidents.filter((i) => i.status === 'CLOSED').length;
  const affectedSiteIds = useMemo(
    () => new Set(activeIncidents.map((i) => i.siteId)),
    [activeIncidents]
  );
  const matchedAffectedCount = useMemo(
    () =>
      Array.from(affectedSiteIds).filter((id) => {
        const summary = DATASET.siteSummaries.find((s) => s.siteId === id);
        return Boolean(summary && (summary.isMatched || summary.isRegionFallbackMapped));
      }).length,
    [affectedSiteIds]
  );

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

  const billingRegionsOrdered = useMemo(() => {
    const present = new Set(stats.regionalMatrix.map((m) => m.billingRegion));
    const preferred = ['Puma', 'Sulawesi', 'Kalimantan', 'Balinusra', 'Unmatched'];
    return preferred.filter((r) => present.has(r)).concat(
      Array.from(present).filter((r) => !preferred.includes(r))
    );
  }, [stats.regionalMatrix]);

  const regionalMatrixRows = useMemo(() => {
    return REGIONALS.map((reg) => {
      const cells: Record<string, number> = {};
      let rowTotal = 0;
      for (const m of stats.regionalMatrix) {
        if (m.regional === reg) {
          cells[m.billingRegion] = m.count;
          rowTotal += m.count;
        }
      }
      return { regional: reg, cells, total: rowTotal };
    }).filter((r) => r.total > 0 || filters.regional === 'ALL');
  }, [stats.regionalMatrix, filters.regional]);

  const topRepeatSites = useMemo(() => {
    return DATASET.siteSummaries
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
  }, [activeIncidents]);

  const hasFilter =
    filters.search !== '' ||
    filters.status !== 'ALL' ||
    filters.regional !== 'ALL' ||
    filters.cnopRegion !== 'ALL' ||
    filters.incidentType !== 'ALL';

  return (
    <div className="space-y-6">
      {/* Header & Deduplication Mode */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-600">
            Telkomsat Starlink · Monitoring &amp; Master Site
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-slate-900">
            Dashboard Gangguan &amp; Performa Layanan
          </h1>
          <p className="mt-1 text-sm text-slate-700">
            Rekonsiliasi {DATASET.enrichedIncidents.length} log tiket gangguan dengan{' '}
            {DATASET.enrichedBillingSites.length} Master Site CNOP Satellite.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          {DATASET.reconciliationSummary.duplicateLogRowCount > 0 && (
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/90 p-1"
              role="group"
              aria-label="Mode deduplikasi tiket"
            >
              <button
                type="button"
                onClick={() => onToggleDeduplicated(false)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  !deduplicatedOnly
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua Log ({DATASET.enrichedIncidents.length})
              </button>
              <button
                type="button"
                onClick={() => onToggleDeduplicated(true)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  deduplicatedOnly
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Unik ({DATASET.uniqueTicketCount})
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => exportIncidentsCsv(activeIncidents, 'tiket_starlink_terfilter.csv')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV Terfilter
          </button>
        </div>
      </div>

      {/* Unified Filter Bar */}
      <section className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label
              htmlFor="overview-search"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Cari Site / Tiket
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="overview-search"
                type="search"
                value={filters.search}
                onChange={(e) => onUpdateFilters({ search: e.target.value })}
                placeholder="Site ID, Nama, INC..."
                className="w-full rounded-md border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="overview-status"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Status Tiket
            </label>
            <select
              id="overview-status"
              value={filters.status}
              onChange={(e) =>
                onUpdateFilters({ status: e.target.value as IncidentFilterState['status'] })
              }
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">Semua Status</option>
              <option value="OPEN">OPEN (Aktif)</option>
              <option value="CLOSED">CLOSED (Selesai)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="overview-regional"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Regional TSEL
            </label>
            <select
              id="overview-regional"
              value={filters.regional}
              onChange={(e) => onUpdateFilters({ regional: e.target.value })}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">Semua Regional</option>
              {REGIONALS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="overview-cnop"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Region CNOP (Master)
            </label>
            <select
              id="overview-cnop"
              value={filters.cnopRegion}
              onChange={(e) => onUpdateFilters({ cnopRegion: e.target.value })}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">Semua Region CNOP</option>
              {cnopRegionOptions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="overview-type"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Jenis Gangguan
            </label>
            <select
              id="overview-type"
              value={filters.incidentType}
              onChange={(e) => onUpdateFilters({ incidentType: e.target.value })}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">Semua Jenis</option>
              {INCIDENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasFilter && (
          <div className="mt-3 flex items-center justify-between border-t border-slate-200/80 pt-2.5 text-xs text-slate-600">
            <span className="tabular-nums">
              Menampilkan {activeIncidents.length} dari{' '}
              {deduplicatedOnly ? DATASET.uniqueTicketCount : DATASET.enrichedIncidents.length}{' '}
              log tiket sesuai filter aktif.
            </span>
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:text-blue-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filter
            </button>
          </div>
        )}
      </section>

      {/* 5-Column KPI Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <button
          type="button"
          onClick={() =>
            onNavigateIncidents({
              ...filters,
              duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
            })
          }
          className="group rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4 text-left transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Tiket</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-700" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {activeIncidents.length}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            Dari {DATASET.enrichedIncidents.length} log ({DATASET.uniqueTicketCount} unik)
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigateIncidents({
              ...filters,
              status: 'OPEN',
              duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
            })
          }
          className="group rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4 text-left transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tiket OPEN</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-700" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-red-700">
            {openCount}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {DATASET.conflictingTickets.length > 0
              ? `Sedang ditangani · ${DATASET.conflictingTickets.length} konflik`
              : 'Sedang ditangani · 0 konflik'}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigateIncidents({
              ...filters,
              status: 'CLOSED',
              duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
            })
          }
          className="group rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4 text-left transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tiket CLOSED</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-700" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {closedCount}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Sudah selesai</p>
        </button>

        <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4">
          <div className="text-xs font-medium text-slate-500">Rata-Rata MTTR</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-400">
            —
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Sumber CSV belum memuat timestamp
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateIncidents({})}
          className="col-span-2 lg:col-span-1 group rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4 text-left transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Site Terdampak</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-700" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {affectedSiteIds.size}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {matchedAffectedCount} cocok · {affectedSiteIds.size - matchedAffectedCount} belum di Master
          </p>
        </button>
      </section>

      {/* 3-Column Charts Grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Chart 1: Tiket per Regional TSEL */}
        <div className="flex flex-col rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Tiket per Regional TSEL
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Klik batang untuk memfilter regional
              </p>
            </div>
          </div>
          <div className="mt-4 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.regionalBreakdown}
                margin={{ top: 8, right: 8, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="regional"
                  tick={{ fontSize: 10, fill: '#334155' }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="open"
                  name="OPEN"
                  stackId="a"
                  fill="#dc2626"
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const reg = (entry?.payload as { regional?: string } | undefined)?.regional;
                    if (reg) onUpdateFilters({ regional: reg });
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
                    if (reg) onUpdateFilters({ regional: reg });
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Klasifikasi Penyebab */}
        <div className="flex flex-col rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-5">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Klasifikasi Penyebab
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Kategori RFO (klik untuk buka daftar tiket)
            </p>
          </div>
          <div className="mt-4 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.rfoBreakdown}
                layout="vertical"
                margin={{ top: 4, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={112}
                  tick={{ fontSize: 10, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                  }}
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
                        ...filters,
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
                  fill="#1e293b"
                  radius={[0, 3, 3, 0]}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const cat = (entry?.payload as { category?: string } | undefined)?.category;
                    if (cat) {
                      onNavigateIncidents({
                        ...filters,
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
        <div className="flex flex-col rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-5">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Top 8 Site Repeat Incident
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Klik batang untuk detail site &amp; Master Data
            </p>
          </div>
          <div className="mt-4 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={top8SiteChart}
                layout="vertical"
                margin={{ top: 4, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="siteId"
                  width={60}
                  tick={{ fontSize: 10, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                  }}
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

      {/* Regional Cross-Reference Matrix */}
      <section className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Matriks Silang Regional TSEL vs Region CNOP (Master Site)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Pemetaan tiket gangguan dari regional operasional ke region penagihan satelit CNOP
          </p>
        </div>
        <div className="table-scroll overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="px-5 py-2.5">Regional TSEL</th>
                {billingRegionsOrdered.map((br) => (
                  <th key={br} className="px-3 py-2.5 text-right whitespace-nowrap">
                    {br}
                  </th>
                ))}
                <th className="px-5 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {regionalMatrixRows.map((row) => (
                <tr key={row.regional} className="transition-colors hover:bg-slate-50/70">
                  <td className="px-5 py-2.5 font-mono font-medium text-slate-900">
                    {row.regional}
                  </td>
                  {billingRegionsOrdered.map((br) => {
                    const val = row.cells[br] ?? 0;
                    return (
                      <td
                        key={br}
                        className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                          val === 0
                            ? 'text-slate-300'
                            : br === 'Unmatched'
                            ? 'font-semibold text-red-700 bg-red-50/60'
                            : 'text-slate-900 font-medium'
                        }`}
                      >
                        {val === 0 ? '—' : val}
                      </td>
                    );
                  })}
                  <td className="px-5 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {row.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Top Repeat Sites Detail Table */}
      <section className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Ringkasan Site dengan Gangguan Berulang
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Klik baris untuk melihat kecocokan Master Site dan riwayat tiket lengkap
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onNavigateIncidents({
                ...filters,
                duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
              })
            }
            className="text-xs font-medium text-blue-700 hover:text-blue-900 self-start sm:self-auto"
          >
            Lihat semua tiket ({activeIncidents.length})
          </button>
        </div>

        <div className="table-scroll overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="px-5 py-2.5">Site ID</th>
                <th className="px-4 py-2.5">Nama Site</th>
                <th className="px-4 py-2.5">Region CNOP · Far End Hub</th>
                <th className="px-4 py-2.5">Regional TSEL</th>
                <th className="px-4 py-2.5 text-right">Log Tiket</th>
                <th className="px-4 py-2.5 text-right">OPEN</th>
                <th className="px-5 py-2.5">Status Master Site</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topRepeatSites.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                    Tidak ada site yang cocok dengan filter aktif.
                  </td>
                </tr>
              ) : (
                topRepeatSites.map((s) => (
                  <tr
                    key={s.siteId}
                    onClick={() => onInspectSite(s.siteId)}
                    className="cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <td className="px-5 py-2.5 font-mono font-medium text-slate-900">
                      {s.siteId}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800">
                      {s.ticketSiteNames.join(' / ')}
                      {s.hasNameDiscrepancy && (
                        <span className="ml-1.5 text-[11px] text-amber-700">(beda nama)</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {s.isMatched
                        ? `${s.billingRegion} · ${s.billingHub}`
                        : s.isRegionFallbackMapped
                        ? s.resolvedCnopRegion
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">
                      {s.ticketRegionals.join(', ')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {s.displayLogs}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                        s.displayOpen > 0 ? 'font-semibold text-red-700' : 'text-slate-400'
                      }`}
                    >
                      {s.displayOpen}
                    </td>
                    <td className="px-5 py-2.5">
                      {s.isMatched ? (
                        <span className="font-medium text-emerald-700">
                          Terdaftar · {s.billingProvider}
                        </span>
                      ) : s.isRegionFallbackMapped ? (
                        <span className="font-medium text-emerald-700">
                          {s.resolvedCnopRegion}
                        </span>
                      ) : (
                        <span className="font-medium text-red-700">Belum Tercatat</span>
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
