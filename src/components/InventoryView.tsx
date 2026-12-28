import { useMemo, useState } from 'react';
import { ArrowUpDown, Download, RotateCcw, Search } from 'lucide-react';
import { computeInventoryStats, exportInventoryCsv, type DatasetBundle } from '../data/analytics';
import { BILLING_SUMMARY_ROW } from '../data/rawData';
import type { EnrichedBillingSite } from '../types';

interface InventoryViewProps {
  dataset: DatasetBundle;
  onSelectBilling: (item: EnrichedBillingSite) => void;
}

type SortKey =
  | 'no'
  | 'siteId'
  | 'siteName'
  | 'provider'
  | 'region'
  | 'farSiteHub'
  | 'activationDate'
  | 'dlMbps'
  | 'ulMbps'
  | 'aggMbps'
  | 'remark'
  | 'incidentCount';

export function InventoryView({ dataset, onSelectBilling }: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [provider, setProvider] = useState('ALL');
  const [region, setRegion] = useState('ALL');
  const [hub, setHub] = useState('ALL');
  const [activityFilter, setActivityFilter] = useState<'ALL' | 'INCIDENTS' | 'CLEAN' | 'HYGIENE'>('ALL');
  const [includeSummaryRow, setIncludeSummaryRow] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('no');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const inventoryStats = useMemo(() => computeInventoryStats(dataset), [dataset]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'incidentCount' ? 'desc' : 'asc');
    }
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();

    const rows = dataset.enrichedBillingSites.filter((row) => {
      if (provider !== 'ALL' && row.provider !== provider) return false;
      if (region !== 'ALL' && row.region !== region) return false;
      if (hub !== 'ALL' && row.farSiteHub !== hub) return false;
      if (activityFilter === 'INCIDENTS' && row.incidentCount === 0) return false;
      if (activityFilter === 'CLEAN' && row.incidentCount > 0) return false;
      if (
        activityFilter === 'HYGIENE' &&
        !row.isBlankSiteId &&
        !row.isDuplicateSiteId &&
        !row.hasRegionWhitespace
      ) {
        return false;
      }

      if (q) {
        const hay = [
          row.no,
          row.siteId,
          row.siteName,
          row.provider,
          row.region,
          row.regionRaw,
          row.farSiteId,
          row.farSiteHub,
          row.activationDate ?? '',
          row.satellite ?? '',
          row.service ?? '',
          row.remark ?? '',
          row.orderNumber ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return rows.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (
        sortKey === 'no' ||
        sortKey === 'incidentCount' ||
        sortKey === 'dlMbps' ||
        sortKey === 'ulMbps' ||
        sortKey === 'aggMbps'
      ) {
        const av = a[sortKey] ?? -1;
        const bv = b[sortKey] ?? -1;
        return (av - bv) * mul;
      }
      return String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? '')) * mul;
    });
  }, [search, provider, region, hub, activityFilter, sortKey, sortDir, dataset]);

  const resetFilters = () => {
    setSearch('');
    setProvider('ALL');
    setRegion('ALL');
    setHub('ALL');
    setActivityFilter('ALL');
  };

  const hasFilter =
    search !== '' ||
    provider !== 'ALL' ||
    region !== 'ALL' ||
    hub !== 'ALL' ||
    activityFilter !== 'ALL';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Master Data Site CNOP
          </h1>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300 tabular-nums">
            Menampilkan {filteredRows.length} dari {dataset.enrichedBillingSites.length} Master Site ·{' '}
            {dataset.uniqueBillingSiteIdCount} Site ID unik · {dataset.matchedSites.length} site memiliki riwayat tiket
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filter
            </button>
          )}
          <button
            type="button"
            onClick={() => exportInventoryCsv(filteredRows, 'master_site_cnop_terfilter.csv')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV ({filteredRows.length})
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4 space-y-3 dark:border-slate-700/80 dark:bg-slate-900/85">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari Site ID, nama site, hub, remark, atau No. Surat Order..."
              className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-500"
            />
          </div>

          <div
            className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100/80 p-0.5 self-start dark:border-slate-700 dark:bg-slate-800/80"
            role="group"
            aria-label="Filter aktivitas site"
          >
            {(
              [
                ['ALL', 'Semua Site'],
                ['INCIDENTS', 'Ada Tiket'],
                ['CLEAN', 'Tanpa Tiket'],
                ['HYGIENE', 'Anomali Data'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setActivityFilter(val)}
                className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  activityFilter === val
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            aria-label="Filter Provider"
            className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-sky-500"
          >
            <option value="ALL">Semua Provider</option>
            {inventoryStats.providers.map((p) => (
              <option key={p.provider} value={p.provider}>
                {p.provider} ({p.sites})
              </option>
            ))}
          </select>

          <select
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            aria-label="Filter Region CNOP"
            className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-sky-500"
          >
            <option value="ALL">Semua Region CNOP</option>
            {inventoryStats.regions.map((r) => (
              <option key={r.region} value={r.region}>
                {r.region} ({r.sites})
              </option>
            ))}
          </select>

          <select
            value={hub}
            onChange={(e) => setHub(e.target.value)}
            aria-label="Filter Far End Hub"
            className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-sky-500"
          >
            <option value="ALL">Semua Far End Hub</option>
            {inventoryStats.hubs.map((h) => (
              <option key={h.hub} value={h.hub}>
                {h.hub} ({h.sites})
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeSummaryRow}
              onChange={(e) => setIncludeSummaryRow(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-800"
            />
            Tampilkan baris #0 (&ldquo;All&rdquo;)
          </label>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm overflow-hidden dark:border-slate-700/80 dark:bg-slate-900/85">
        <div className="table-scroll overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                <th className="px-4 py-2.5 w-14">
                  <button
                    type="button"
                    onClick={() => toggleSort('no')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    No
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('provider')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Provider
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('region')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Region CNOP
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('siteId')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Site ID
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('siteName')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Nama Site
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('farSiteHub')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Far End Hub
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('activationDate')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Aktivasi Date
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('dlMbps')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    DL (Mbps)
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('ulMbps')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    UL (Mbps)
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('aggMbps')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Agg (Mbps)
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">Satelit</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Service</th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('remark')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Remark
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">No. Surat Order</th>
                <th className="px-4 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('incidentCount')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Riwayat Tiket
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 whitespace-nowrap">Kondisi Saat Ini</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {includeSummaryRow && (
                <tr className="bg-slate-50/90 text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                  <td className="px-4 py-2.5 font-mono tabular-nums">{BILLING_SUMMARY_ROW.no}</td>
                  <td className="px-3 py-2.5">{BILLING_SUMMARY_ROW.provider}</td>
                  <td className="px-3 py-2.5">{BILLING_SUMMARY_ROW.region}</td>
                  <td className="px-3 py-2.5 font-mono">{BILLING_SUMMARY_ROW.siteId}</td>
                  <td className="px-3 py-2.5">{BILLING_SUMMARY_ROW.siteName}</td>
                  <td className="px-3 py-2.5">{BILLING_SUMMARY_ROW.farSiteHub}</td>
                  <td className="px-3 py-2.5 text-center font-mono">—</td>
                  <td className="px-3 py-2.5 text-right font-mono">—</td>
                  <td className="px-3 py-2.5 text-right font-mono">—</td>
                  <td className="px-3 py-2.5 text-right font-mono">—</td>
                  <td className="px-3 py-2.5">—</td>
                  <td className="px-3 py-2.5">—</td>
                  <td className="px-3 py-2.5">—</td>
                  <td className="px-3 py-2.5">—</td>
                  <td className="px-4 py-2.5 text-right font-mono">—</td>
                  <td className="px-4 py-2.5 text-[11px] whitespace-nowrap">Baris ringkasan dikecualikan</td>
                </tr>
              )}
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={16} className="px-6 py-12 text-center">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Tidak ada Master Site yang cocok dengan filter
                    </p>
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Filter
                    </button>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const notes: string[] = [];
                  if (row.isBlankSiteId) notes.push('Site ID kosong');
                  if (row.isDuplicateSiteId) notes.push('Site ID duplikat');
                  if (row.hasRegionWhitespace) notes.push('Spasi dirapikan');
                  const isPendingActivation = row.remark === 'New Link' && !row.activationDate;

                  return (
                    <tr
                      key={row.no}
                      onClick={() => onSelectBilling(row)}
                      className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                        row.isBlankSiteId || isPendingActivation
                          ? 'bg-amber-50/50 dark:bg-amber-950/30'
                          : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {row.no}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {row.provider}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {row.region}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-medium whitespace-nowrap text-slate-900 dark:text-slate-100">
                        {row.siteId || <span className="text-amber-700 dark:text-amber-400">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {row.siteName}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {row.farSiteHub}
                        {row.farSiteId ? (
                          <span className="ml-1 font-mono text-[11px] text-slate-400 dark:text-slate-500">
                            {row.farSiteId}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {row.activationDate ? (
                          row.activationDate
                        ) : isPendingActivation ? (
                          <span className="text-amber-700 dark:text-amber-400 font-sans text-[11px] font-medium">
                            Belum Aktivasi
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {row.dlMbps ?? <span className="text-slate-400 dark:text-slate-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {row.ulMbps ?? <span className="text-slate-400 dark:text-slate-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums whitespace-nowrap text-slate-900 dark:text-slate-100">
                        {row.aggMbps ?? <span className="font-normal text-slate-400 dark:text-slate-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {row.satellite || <span className="text-slate-400 dark:text-slate-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {row.service || <span className="text-slate-400 dark:text-slate-500">—</span>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {row.remark ? (
                          <span className="font-medium text-blue-700 dark:text-sky-400">{row.remark}</span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap text-slate-600 dark:text-slate-400">
                        {row.orderNumber || <span className="text-slate-400 dark:text-slate-500">—</span>}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                          row.incidentCount > 0 ? 'font-semibold text-blue-700 dark:text-sky-400' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {row.incidentCount > 0 ? `${row.incidentCount} log` : '0'}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {row.openIncidentCount > 0 ? (
                          <span className="font-semibold text-red-700 dark:text-red-400">
                            Gangguan ({row.openIncidentCount} OPEN)
                          </span>
                        ) : isPendingActivation ? (
                          <span className="text-[11px] font-medium text-amber-800 dark:text-amber-400">
                            Menunggu Aktivasi
                          </span>
                        ) : notes.length > 0 ? (
                          <span className="text-[11px] text-amber-800 dark:text-amber-400">
                            {notes.join(' · ')}
                          </span>
                        ) : row.incidentCount > 0 ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">Pulih / Normal</span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">Normal</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
