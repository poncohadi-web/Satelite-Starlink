import { useMemo, useState } from 'react';
import { ArrowUpDown, Download, RotateCcw, Search } from 'lucide-react';
import {
  DATASET,
  INCIDENT_TYPES,
  REGIONALS,
  computeInventoryStats,
  exportIncidentsCsv,
} from '../data/analytics';
import type { CrossReferencedIncident, IncidentFilterState } from '../types';

interface IncidentsViewProps {
  filters: IncidentFilterState;
  onUpdateFilters: (next: Partial<IncidentFilterState>) => void;
  onResetFilters: () => void;
  onSelectIncident: (item: CrossReferencedIncident) => void;
}

type SortKey = 'id' | 'ticketNumber' | 'siteId' | 'status' | 'regional' | 'rfoCategory';

export function IncidentsView({
  filters,
  onUpdateFilters,
  onResetFilters,
  onSelectIncident,
}: IncidentsViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>('id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const inventoryStats = useMemo(() => computeInventoryStats(), []);
  const cnopRegionOptions = useMemo(
    () => [...inventoryStats.regions.map((r) => r.region), 'Unmatched'],
    [inventoryStats]
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const filteredRows = useMemo(() => {
    const q = filters.search.trim().toLowerCase();

    const rows = DATASET.enrichedIncidents.filter((row) => {
      if (filters.status !== 'ALL' && row.status !== filters.status) return false;
      if (filters.rfoCategory !== 'ALL' && row.rfoCategory !== filters.rfoCategory) return false;
      if (filters.incidentType !== 'ALL' && row.incidentType !== filters.incidentType) return false;
      if (filters.regional !== 'ALL' && row.regional !== filters.regional) return false;
      if (filters.cnopRegion !== 'ALL') {
        if (row.resolvedCnopRegion !== filters.cnopRegion) return false;
      }
      if (filters.matchStatus === 'MATCHED' && !row.isMatchedInBilling && !row.isRegionFallbackMapped) return false;
      if (filters.matchStatus === 'UNMATCHED' && (row.isMatchedInBilling || row.isRegionFallbackMapped)) return false;
      if (filters.duplicateMode === 'PRIMARY' && row.isDuplicateLog) return false;
      if (filters.duplicateMode === 'DUPLICATES' && !row.isDuplicateLog) return false;
      if (filters.siteId && row.siteId !== filters.siteId) return false;

      if (q) {
        const haystack = [
          row.ticketNumber,
          row.siteId,
          row.subCode,
          row.siteName,
          row.regional,
          row.incidentType,
          row.rfoCategory,
          row.rfoDetail,
          row.primaryBilling?.provider ?? '',
          row.resolvedCnopRegion === 'Unmatched' ? '' : row.resolvedCnopRegion,
          row.primaryBilling?.farSiteHub ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return rows.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'id') return (a.id - b.id) * mul;
      return String(a[sortKey]).localeCompare(String(b[sortKey])) * mul;
    });
  }, [filters, sortKey, sortDir]);

  const hasActiveFilter =
    filters.search !== '' ||
    filters.status !== 'ALL' ||
    filters.rfoCategory !== 'ALL' ||
    filters.incidentType !== 'ALL' ||
    filters.regional !== 'ALL' ||
    filters.cnopRegion !== 'ALL' ||
    filters.matchStatus !== 'ALL' ||
    filters.duplicateMode !== 'ALL' ||
    filters.siteId !== '';

  const openFiltered = filteredRows.filter((r) => r.status === 'OPEN').length;
  const unmatchedFiltered = filteredRows.filter((r) => !r.isMatchedInBilling && !r.isRegionFallbackMapped).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Daftar Tiket Gangguan
          </h1>
          <p className="mt-1 text-sm text-slate-700 tabular-nums">
            Menampilkan {filteredRows.length} dari {DATASET.enrichedIncidents.length} log ·{' '}
            {openFiltered} OPEN · {unmatchedFiltered} belum ada di Master Site
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filter
            </button>
          )}
          <button
            type="button"
            onClick={() => exportIncidentsCsv(filteredRows, 'tiket_starlink_terfilter.csv')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV Terfilter ({filteredRows.length})
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.search}
              onChange={(e) => onUpdateFilters({ search: e.target.value })}
              placeholder="Cari Site ID, Nama Site, nomor INC, RFO, provider, atau hub..."
              className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div
            className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100/80 p-0.5 self-start"
            role="group"
            aria-label="Filter status tiket"
          >
            {(
              [
                ['ALL', 'Semua Status'],
                ['OPEN', 'OPEN (Aktif)'],
                ['CLOSED', 'CLOSED (Selesai)'],
              ] as const
            ).map(([st, label]) => (
              <button
                key={st}
                type="button"
                onClick={() => onUpdateFilters({ status: st })}
                className={`whitespace-nowrap shrink-0 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  filters.status === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <select
            value={filters.regional}
            onChange={(e) => onUpdateFilters({ regional: e.target.value })}
            aria-label="Filter Regional TSEL"
            className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">Semua Regional TSEL</option>
            {REGIONALS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={filters.cnopRegion}
            onChange={(e) => onUpdateFilters({ cnopRegion: e.target.value })}
            aria-label="Filter Region CNOP"
            className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">Semua Region CNOP</option>
            {cnopRegionOptions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={filters.incidentType}
            onChange={(e) => onUpdateFilters({ incidentType: e.target.value })}
            aria-label="Filter Jenis Gangguan"
            className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">Semua Jenis</option>
            {INCIDENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        {filters.siteId && (
          <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-700">
            <span>
              Filter Site ID aktif: <span className="font-mono font-semibold">{filters.siteId}</span>
            </span>
            <button
              type="button"
              onClick={() => onUpdateFilters({ siteId: '' })}
              className="text-blue-700 hover:underline font-medium"
            >
              Hapus filter site
            </button>
          </div>
        )}
      </div>

      {/* Data Table */}
      <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm overflow-hidden">
        <div className="table-scroll overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="px-4 py-2.5 w-14">
                  <button
                    type="button"
                    onClick={() => toggleSort('id')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    ID
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Status
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('ticketNumber')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Nomor Tiket
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('siteId')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Site ID &amp; Nama
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('regional')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Regional / CNOP
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5">Far End Hub</th>
                <th className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('rfoCategory')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Jenis &amp; Penyebab
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 min-w-[210px]">RFO / Update Terakhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <p className="text-sm font-medium text-slate-900">
                      Tidak ada tiket yang cocok dengan filter Anda
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Coba hapus kata kunci pencarian atau ubah filter status, regional, dan penyebab.
                    </p>
                    <button
                      type="button"
                      onClick={onResetFilters}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Filter
                    </button>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => onSelectIncident(row)}
                    className={`cursor-pointer transition-colors hover:bg-slate-50 ${
                      row.hasConflictingTicketStatus ? 'bg-amber-50/40' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                      {row.id}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          row.status === 'OPEN' ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                      <span className="font-medium text-slate-900">{row.ticketNumber}</span>
                      {row.isDuplicateLog && (
                        <span className="ml-1.5 text-[11px] font-sans font-medium text-amber-700">
                          · Dup
                        </span>
                      )}
                      {row.hasConflictingTicketStatus && (
                        <span className="ml-1.5 text-[11px] font-sans font-medium text-amber-800">
                          · Konflik
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-mono font-medium text-slate-900">{row.siteId}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[160px]">
                        {row.siteName}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-mono text-slate-700">{row.regional}</div>
                      <div className="text-[11px]">
                        {row.resolvedCnopRegion !== 'Unmatched' ? (
                          <span className="text-slate-600">{row.resolvedCnopRegion}</span>
                        ) : (
                          <span className="font-medium text-red-700">Belum Tercatat</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-slate-700">
                      {row.primaryBilling?.farSiteHub ?? '—'}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="text-slate-900">{row.rfoCategory}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {row.incidentType}
                        {row.isNoBillingParadox && (
                          <span className="ml-1 font-sans text-amber-700" title="Terdaftar di Master Site">
                            *
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 max-w-[260px]">
                      <div className="truncate">{row.rfoDetail}</div>
                      {row.lastOnline && (
                        <div className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400">
                          Last online: {row.lastOnline}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
