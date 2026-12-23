import { Fragment, useMemo, useState } from 'react';
import { ArrowUpDown, Check, Download, RotateCcw, Search } from 'lucide-react';
import {
  INCIDENT_TYPES,
  REGIONALS,
  computeInventoryStats,
  exportIncidentsCsv,
  type DatasetBundle,
} from '../data/analytics';
import type { CrossReferencedIncident, IncidentFilterState } from '../types';

interface IncidentsViewProps {
  dataset: DatasetBundle;
  filters: IncidentFilterState;
  onUpdateFilters: (next: Partial<IncidentFilterState>) => void;
  onResetFilters: () => void;
  onSelectIncident: (item: CrossReferencedIncident) => void;
  onCloseTicket: (id: number) => void;
}

type SortKey =
  | 'id'
  | 'ticketNumber'
  | 'siteId'
  | 'status'
  | 'regional'
  | 'rfoCategory'
  | 'closedAt'
  | 'mttrHours';

export function IncidentsView({
  dataset,
  filters,
  onUpdateFilters,
  onResetFilters,
  onSelectIncident,
  onCloseTicket,
}: IncidentsViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>('status');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const inventoryStats = useMemo(() => computeInventoryStats(dataset), [dataset]);
  const cnopRegionOptions = useMemo(
    () => [...inventoryStats.regions.map((r) => r.region), 'Unmatched'],
    [inventoryStats]
  );

  const statusSequenceMap = useMemo(() => {
    const map = new Map<number, number>();
    const openRows = dataset.enrichedIncidents
      .filter((r) => r.status === 'OPEN')
      .sort((a, b) => a.id - b.id);
    const closedRows = dataset.enrichedIncidents
      .filter((r) => r.status === 'CLOSED')
      .sort((a, b) => a.id - b.id);
    openRows.forEach((r, idx) => map.set(r.id, idx + 1));
    closedRows.forEach((r, idx) => map.set(r.id, idx + 1));
    return map;
  }, [dataset]);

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

    const rows = dataset.enrichedIncidents.filter((row) => {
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
      if (sortKey === 'status') {
        const ra = a.status === 'OPEN' ? 0 : 1;
        const rb = b.status === 'OPEN' ? 0 : 1;
        if (ra !== rb) return (ra - rb) * mul;
        return a.id - b.id;
      }
      if (sortKey === 'id') {
        const sa = statusSequenceMap.get(a.id) ?? a.id;
        const sb = statusSequenceMap.get(b.id) ?? b.id;
        return (sa - sb) * mul || (a.id - b.id) * mul;
      }
      if (sortKey === 'mttrHours') {
        const av = typeof a.mttrHours === 'number' ? a.mttrHours : -1;
        const bv = typeof b.mttrHours === 'number' ? b.mttrHours : -1;
        return (av - bv) * mul;
      }
      if (sortKey === 'closedAt') {
        return String(a.closedAt ?? '').localeCompare(String(b.closedAt ?? '')) * mul;
      }
      return String(a[sortKey]).localeCompare(String(b[sortKey])) * mul;
    });
  }, [filters, sortKey, sortDir, dataset, statusSequenceMap]);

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

  const baseFilteredRows = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return dataset.enrichedIncidents.filter((row) => {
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
  }, [filters, dataset]);

  const openTotalCount = baseFilteredRows.filter((r) => r.status === 'OPEN').length;
  const closedTotalCount = baseFilteredRows.filter((r) => r.status === 'CLOSED').length;
  const openFiltered = filteredRows.filter((r) => r.status === 'OPEN').length;
  const closedFiltered = filteredRows.filter((r) => r.status === 'CLOSED').length;
  const closedMttrSamples = filteredRows
    .filter((r) => r.status === 'CLOSED')
    .map((r) => r.mttrHours)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  const avgClosedMttr =
    closedMttrSamples.length > 0
      ? Math.round(
          (closedMttrSamples.reduce((acc, v) => acc + v, 0) / closedMttrSamples.length) * 100
        ) / 100
      : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Daftar Tiket Gangguan
          </h1>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300 tabular-nums">
            Menampilkan {filteredRows.length} dari {dataset.enrichedIncidents.length} log ·{' '}
            <span className="font-semibold text-red-700 dark:text-red-400">{openFiltered} OPEN</span> ·{' '}
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">{closedFiltered} CLOSED</span>
            {avgClosedMttr !== null && (
              <>
                {' · '}
                <span className="font-semibold text-amber-700 dark:text-amber-400">
                  Avg MTTR: {avgClosedMttr.toFixed(2).replace('.', ',')} Jam ({closedMttrSamples.length})
                </span>
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700"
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
      <div className="rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.search}
              onChange={(e) => onUpdateFilters({ search: e.target.value })}
              placeholder="Cari Site ID, Nama Site, nomor INC, RFO, provider, atau hub..."
              className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 py-2 pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div
            className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 self-start"
            role="group"
            aria-label="Filter status tiket"
          >
            {(
              [
                ['OPEN', `OPEN (${openTotalCount})`],
                ['CLOSED', `CLOSED (${closedTotalCount})`],
              ] as const
            ).map(([st, label]) => (
              <button
                key={st}
                type="button"
                onClick={() =>
                  onUpdateFilters({ status: filters.status === st ? 'ALL' : st })
                }
                aria-pressed={filters.status === st}
                title={
                  filters.status === st
                    ? 'Klik lagi untuk menampilkan semua tiket'
                    : `Tampilkan hanya tiket ${st}`
                }
                className={`whitespace-nowrap shrink-0 rounded px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                  filters.status === st
                    ? st === 'OPEN'
                      ? 'bg-red-50 dark:bg-red-950/80 text-red-700 dark:text-red-300 shadow-xs'
                      : 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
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
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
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
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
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
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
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
          <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-2.5 text-xs text-slate-700 dark:text-slate-300">
            <span>
              Filter Site ID aktif: <span className="font-mono font-semibold">{filters.siteId}</span>
            </span>
            <button
              type="button"
              onClick={() => onUpdateFilters({ siteId: '' })}
              className="text-blue-700 dark:text-sky-400 hover:underline font-medium"
            >
              Hapus filter site
            </button>
          </div>
        )}
      </div>

      {/* Data Table */}
      <div className="rounded-lg border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm overflow-hidden">
        <div className="table-scroll overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/70 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <th className="px-3 py-2.5 w-12">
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
                <th className="px-4 py-2.5 min-w-[200px]">RFO / Update Terakhir</th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('closedAt')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Waktu Close (Tgl &amp; Jam)
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('mttrHours')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Durasi MTTR (Jam)
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 w-24 text-center whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-6 py-12 text-center">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Tidak ada tiket yang cocok dengan filter Anda
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Coba hapus kata kunci pencarian atau ubah filter status, regional, dan penyebab.
                    </p>
                    <button
                      type="button"
                      onClick={onResetFilters}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-sky-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-sky-500"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Filter
                    </button>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => {
                  const prevStatus = idx > 0 ? filteredRows[idx - 1].status : null;
                  const showGroupHeader =
                    sortKey === 'status' &&
                    filters.status === 'ALL' &&
                    row.status !== prevStatus;
                  const groupCount =
                    row.status === 'OPEN' ? openFiltered : closedFiltered;
                  return (
                  <Fragment key={row.id}>
                    {showGroupHeader && (
                      <tr
                        className={
                          row.status === 'OPEN'
                            ? 'bg-red-50/75 dark:bg-red-950/50 border-y border-red-100 dark:border-red-900/60'
                            : 'bg-emerald-50/75 dark:bg-emerald-950/50 border-y border-emerald-100 dark:border-emerald-900/60'
                        }
                      >
                        <td
                          colSpan={11}
                          className={`px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider ${
                            row.status === 'OPEN' ? 'text-red-800 dark:text-red-300' : 'text-emerald-800 dark:text-emerald-300'
                          }`}
                        >
                          Kelompok Status: {row.status} ({groupCount} tiket)
                        </td>
                      </tr>
                    )}
                  <tr
                    onClick={() => onSelectIncident(row)}
                    className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                      row.hasConflictingTicketStatus ? 'bg-amber-50/40 dark:bg-amber-950/25' : ''
                    }`}
                  >
                    <td className="px-3 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {statusSequenceMap.get(row.id) ?? row.id}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          row.status === 'OPEN' ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                      <span className="font-medium text-slate-900 dark:text-slate-100">{row.ticketNumber}</span>
                      {row.isDuplicateLog && (
                        <span className="ml-1.5 text-[11px] font-sans font-medium text-amber-700 dark:text-amber-400">
                          · Dup
                        </span>
                      )}
                      {row.hasConflictingTicketStatus && (
                        <span className="ml-1.5 text-[11px] font-sans font-medium text-amber-800 dark:text-amber-300">
                          · Konflik
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-mono font-medium text-slate-900 dark:text-slate-100">{row.siteId}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                        {row.siteName}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-mono text-slate-700 dark:text-slate-200">{row.regional}</div>
                      <div className="text-[11px]">
                        {row.resolvedCnopRegion !== 'Unmatched' ? (
                          <span className="text-slate-600 dark:text-slate-400">{row.resolvedCnopRegion}</span>
                        ) : (
                          <span className="font-medium text-red-700 dark:text-red-400">Belum Tercatat</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {row.primaryBilling?.farSiteHub ?? '—'}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="text-slate-900 dark:text-slate-100">{row.rfoCategory}</div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {row.incidentType}
                        {row.isNoBillingParadox && (
                          <span className="ml-1 font-sans text-amber-700 dark:text-amber-400" title="Terdaftar di Master Site">
                            *
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 max-w-[240px]">
                      <div className="truncate">{row.rfoDetail}</div>
                      {row.lastOnline && (
                        <div className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                          Waktu Open: {row.lastOnline}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {row.closedAt || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-[11px] tabular-nums whitespace-nowrap">
                      {row.mttrHours !== null && row.mttrHours !== undefined ? (
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {row.mttrHours.toFixed(2).replace('.', ',')}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>
                    <td
                      className="px-4 py-2.5 text-center whitespace-nowrap"
                      onClick={(e) => {
                        if (row.status === 'OPEN') e.stopPropagation();
                      }}
                    >
                      {row.status === 'OPEN' ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCloseTicket(row.id);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-600"
                          title="Tutup tiket ini dan isi otomatis Waktu Close & MTTR"
                        >
                          <Check className="h-3 w-3" />
                          CLOSED
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                  </Fragment>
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
