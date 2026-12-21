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
import { ArrowUpRight } from 'lucide-react';
import {
  DATASET,
  computeFilteredStats,
  computeInventoryStats,
} from '../data/analytics';
import type { IncidentFilterState } from '../types';

interface OverviewViewProps {
  deduplicatedOnly: boolean;
  onToggleDeduplicated: (value: boolean) => void;
  onNavigateIncidents: (partialFilter: Partial<IncidentFilterState>) => void;
  onInspectSite: (siteId: string) => void;
  onNavigateReconciliation: () => void;
}

export function OverviewView({
  deduplicatedOnly,
  onToggleDeduplicated,
  onNavigateIncidents,
  onInspectSite,
  onNavigateReconciliation,
}: OverviewViewProps) {
  const activeIncidents = useMemo(
    () =>
      deduplicatedOnly
        ? DATASET.enrichedIncidents.filter((i) => !i.isDuplicateLog)
        : DATASET.enrichedIncidents,
    [deduplicatedOnly]
  );

  const stats = useMemo(() => computeFilteredStats(activeIncidents), [activeIncidents]);
  const inventoryStats = useMemo(() => computeInventoryStats(), []);

  const openCount = activeIncidents.filter((i) => i.status === 'OPEN').length;
  const closedCount = activeIncidents.filter((i) => i.status === 'CLOSED').length;
  const unmatchedLogsCount = activeIncidents.filter((i) => !i.isMatchedInBilling).length;

  const billingRegionsOrdered = useMemo(() => {
    const present = new Set(stats.regionalMatrix.map((m) => m.billingRegion));
    const preferred = ['Puma', 'Sulawesi', 'Kalimantan', 'Balinusra', 'Unmatched'];
    return preferred.filter((r) => present.has(r)).concat(
      Array.from(present).filter((r) => !preferred.includes(r))
    );
  }, [stats.regionalMatrix]);

  const regionalMatrixRows = useMemo(() => {
    const regionals = ['REGTSEL11', 'REGTSEL9', 'REGTSEL8', 'REGTSEL7'];
    return regionals.map((reg) => {
      const cells: Record<string, number> = {};
      let rowTotal = 0;
      for (const m of stats.regionalMatrix) {
        if (m.regional === reg) {
          cells[m.billingRegion] = m.count;
          rowTotal += m.count;
        }
      }
      return { regional: reg, cells, total: rowTotal };
    });
  }, [stats.regionalMatrix]);

  const topRepeatSites = useMemo(() => {
    return DATASET.siteSummaries
      .map((s) => {
        const logs = deduplicatedOnly
          ? s.incidents.filter((i) => !i.isDuplicateLog)
          : s.incidents;
        return {
          ...s,
          displayLogs: logs.length,
          displayOpen: logs.filter((i) => i.status === 'OPEN').length,
        };
      })
      .sort((a, b) => b.displayLogs - a.displayLogs || b.displayOpen - a.displayOpen)
      .slice(0, 10);
  }, [deduplicatedOnly]);

  const hubChartData = useMemo(() => inventoryStats.hubs.slice(0, 7), [inventoryStats]);

  return (
    <div className="space-y-6">
      {/* Toolbar Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Executive Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cross-reference of {DATASET.enrichedIncidents.length} satellite incident logs against{' '}
            {DATASET.enrichedBillingSites.length} CNOP billing inventory records.
          </p>
        </div>

        <div
          className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-1 self-start sm:self-auto"
          role="group"
          aria-label="Incident deduplication mode"
        >
          <button
            type="button"
            onClick={() => onToggleDeduplicated(false)}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              !deduplicatedOnly
                ? 'bg-white/90 backdrop-blur-sm text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Logs ({DATASET.enrichedIncidents.length})
          </button>
          <button
            type="button"
            onClick={() => onToggleDeduplicated(true)}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              deduplicatedOnly
                ? 'bg-white/90 backdrop-blur-sm text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Primary Only ({DATASET.uniqueTicketCount})
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() =>
            onNavigateIncidents({
              status: 'ALL',
              duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
            })
          }
          className="group rounded-lg border border-slate-200 bg-white/90 backdrop-blur-sm p-5 text-left transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{deduplicatedOnly ? 'Unique Tickets' : 'Total Incident Logs'}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-colors group-hover:text-slate-700" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
            {activeIncidents.length}
          </div>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {deduplicatedOnly
              ? `${DATASET.enrichedIncidents.length - DATASET.uniqueTicketCount} duplicate logs hidden`
              : `${DATASET.uniqueTicketCount} unique tickets · 5 duplicate logs`}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigateIncidents({
              status: 'OPEN',
              duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
            })
          }
          className="group rounded-lg border border-slate-200 bg-white/90 backdrop-blur-sm p-5 text-left transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Open Incidents</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-colors group-hover:text-slate-700" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums tracking-tight text-red-700">
            {openCount}
          </div>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {closedCount} closed · {DATASET.conflictingTickets.length} conflicting status
          </p>
        </button>

        <button
          type="button"
          onClick={onNavigateReconciliation}
          className="group rounded-lg border border-slate-200 bg-white/90 backdrop-blur-sm p-5 text-left transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Ticket Site Match Rate</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition-colors group-hover:text-slate-700" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
            {DATASET.matchedSites.length}
            <span className="text-lg font-normal text-slate-400">
              /{DATASET.siteSummaries.length}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-amber-800 tabular-nums">
            {DATASET.unmatchedSites.length} unmatched sites ({unmatchedLogsCount} logs)
          </p>
        </button>

        <div className="rounded-lg border border-slate-200 bg-white/90 backdrop-blur-sm p-5">
          <div className="text-xs font-medium text-slate-500">CNOP Satellite Fleet</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
            {DATASET.enrichedBillingSites.length}
          </div>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {DATASET.uniqueBillingSiteIdCount} unique IDs · {DATASET.blankSiteIdRows.length} blank ·{' '}
            {DATASET.duplicateBillingGroups.length} duplicated
          </p>
        </div>
      </section>

      {/* Primary Charts Row */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* RFO Category Chart */}
        <div className="flex flex-col rounded-lg border border-slate-200 bg-white/90 backdrop-blur-sm p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                RFO Category Breakdown
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Click any category bar to inspect matching incidents
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-red-600" />
                Open
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-slate-800" />
                Closed
              </span>
            </div>
          </div>

          <div className="mt-4 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.rfoBreakdown}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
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
                  width={126}
                  tick={{ fontSize: 11, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                    boxShadow: '0 2px 8px rgba(15,23,42,0.08)',
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="open"
                  name="Open"
                  stackId="a"
                  fill="#dc2626"
                  radius={[0, 0, 0, 0]}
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
                  name="Closed"
                  stackId="a"
                  fill="#1e293b"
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

        {/* Incident Type Chart */}
        <div className="flex flex-col rounded-lg border border-slate-200 bg-white/90 backdrop-blur-sm p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Incident Type Distribution
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Click any bar to filter by incident severity or type
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-red-600" />
                Open
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" />
                Closed
              </span>
            </div>
          </div>

          <div className="mt-4 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.typeBreakdown}
                margin={{ top: 8, right: 16, left: 0, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="type"
                  tick={{ fontSize: 10, fill: '#334155' }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={44}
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
                    boxShadow: '0 2px 8px rgba(15,23,42,0.08)',
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="open"
                  name="Open"
                  stackId="a"
                  fill="#dc2626"
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const incType = (entry?.payload as { type?: string } | undefined)?.type;
                    if (incType) {
                      onNavigateIncidents({
                        incidentType: incType,
                        duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
                      });
                    }
                  }}
                />
                <Bar
                  dataKey="closed"
                  name="Closed"
                  stackId="a"
                  fill="#2563eb"
                  radius={[3, 3, 0, 0]}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    const incType = (entry?.payload as { type?: string } | undefined)?.type;
                    if (incType) {
                      onNavigateIncidents({
                        incidentType: incType,
                        duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
                      });
                    }
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Secondary Row: Regional Matrix + Far Site Hub / Provider */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Cross-Regional Mapping Matrix */}
        <div className="lg:col-span-7 flex flex-col rounded-lg border border-slate-200 bg-white/90 backdrop-blur-sm">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Regional Cross-Reference Matrix
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Ticket regional assignment (REGTSEL*) mapped to CNOP billing region
            </p>
          </div>
          <div className="table-scroll overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                  <th className="px-4 py-2.5">Ticket Regional</th>
                  {billingRegionsOrdered.map((br) => (
                    <th key={br} className="px-3 py-2.5 text-right whitespace-nowrap">
                      {br}
                    </th>
                  ))}
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {regionalMatrixRows.map((row) => (
                  <tr
                    key={row.regional}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-2.5 font-mono font-medium text-slate-900">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateIncidents({
                            regional: row.regional,
                            duplicateMode: deduplicatedOnly ? 'PRIMARY' : 'ALL',
                          })
                        }
                        className="hover:text-blue-700 hover:underline"
                      >
                        {row.regional}
                      </button>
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
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
            Notice that REGTSEL11 tickets span Puma, Sulawesi, Balinusra, Kalimantan, and 5 unmatched logs (MYA010, MYA011, MYA012, MYK010).
          </div>
        </div>

        {/* Provider & Far Site Hub Summary */}
        <div className="lg:col-span-5 flex flex-col rounded-lg border border-slate-200 bg-white/90 backdrop-blur-sm">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              CNOP Far Site Hubs &amp; Providers
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Inventory sites vs sites with incident activity
            </p>
          </div>
          <div className="px-5 pt-4 pb-2 h-44 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hubChartData} margin={{ top: 4, right: 8, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="hub"
                  tick={{ fontSize: 10, fill: '#334155' }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748b' }}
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
                <Bar dataKey="sites" name="Inventory Sites" fill="#94a3b8" radius={[3, 3, 0, 0]} />
                <Bar
                  dataKey="incidentSites"
                  name="Sites w/ Incidents"
                  fill="#2563eb"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="border-t border-slate-100 px-5 py-3">
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
              {inventoryStats.providers.map((p) => (
                <div key={p.provider} className="flex items-center justify-between py-0.5">
                  <span className="text-slate-700">{p.provider}</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {p.sites}{' '}
                    <span className="text-slate-400">
                      ({p.incidentSites} inc.)
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Top Repeat-Incident Sites */}
      <section className="rounded-lg border border-slate-200 bg-white/90 backdrop-blur-sm">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Top Repeat-Incident Sites
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Click a row to inspect matched CNOP billing record and ticket history
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateIncidents({ status: 'ALL', duplicateMode: 'ALL' })}
            className="text-xs font-medium text-blue-700 hover:text-blue-900 self-start sm:self-auto"
          >
            View all {DATASET.enrichedIncidents.length} logs
          </button>
        </div>

        <div className="table-scroll overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="px-5 py-2.5">Site ID</th>
                <th className="px-4 py-2.5">Site Name</th>
                <th className="px-4 py-2.5">Billing Region · Hub</th>
                <th className="px-4 py-2.5">Ticket Regional</th>
                <th className="px-4 py-2.5 text-right">Logs</th>
                <th className="px-4 py-2.5 text-right">Unique Tickets</th>
                <th className="px-4 py-2.5 text-right">Open</th>
                <th className="px-5 py-2.5">Billing Match</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topRepeatSites.map((s) => (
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
                      <span className="ml-1.5 text-[11px] text-amber-700">(diff)</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">
                    {s.isMatched ? `${s.billingRegion} · ${s.billingHub}` : '—'}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">
                    {s.ticketRegionals.join(', ')}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {s.displayLogs}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {s.uniqueTickets}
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
                      <span className="text-emerald-700 font-medium">
                        Matched · {s.billingProvider}
                      </span>
                    ) : (
                      <span className="text-red-700 font-medium">Unmatched</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
