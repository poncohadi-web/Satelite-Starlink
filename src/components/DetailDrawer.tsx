import { useEffect, useState } from 'react';
import { X, AlertTriangle, CheckCircle2, ArrowRight, Check, RotateCcw } from 'lucide-react';
import { computeMttrHours, type DatasetBundle } from '../data/analytics';
import type { CrossReferencedIncident, EnrichedBillingSite } from '../types';

export type DrawerSelection =
  | { kind: 'incident'; item: CrossReferencedIncident }
  | { kind: 'site'; siteId: string }
  | { kind: 'billing'; item: EnrichedBillingSite }
  | null;

interface DetailDrawerProps {
  dataset: DatasetBundle;
  selection: DrawerSelection;
  overrideIds: Set<number>;
  onClose: () => void;
  onSelectSiteInIncidents: (siteId: string) => void;
  onSelectIncident: (item: CrossReferencedIncident) => void;
  onCloseTicket: (id: number) => void;
  onReopenTicket: (id: number) => void;
  onUpdateTicketMeta: (id: number, closedAt: string, mttrHours: number | null) => void;
}

export function DetailDrawer({
  dataset,
  selection,
  overrideIds,
  onClose,
  onSelectSiteInIncidents,
  onSelectIncident,
  onCloseTicket,
  onReopenTicket,
  onUpdateTicketMeta,
}: DetailDrawerProps) {
  const [editClosedAt, setEditClosedAt] = useState('');
  const [editMttr, setEditMttr] = useState('');

  useEffect(() => {
    if (selection?.kind === 'incident') {
      const fresh = dataset.enrichedIncidents.find((i) => i.id === selection.item.id) ?? selection.item;
      setEditClosedAt(fresh.closedAt ?? '');
      setEditMttr(
        fresh.mttrHours !== null && fresh.mttrHours !== undefined
          ? String(fresh.mttrHours)
          : ''
      );
    }
  }, [selection, dataset]);

  if (!selection) return null;

  let title = '';
  let subtitle = '';
  let siteId = '';

  const activeIncident =
    selection.kind === 'incident'
      ? dataset.enrichedIncidents.find((i) => i.id === selection.item.id) ?? selection.item
      : null;

  if (selection.kind === 'incident' && activeIncident) {
    title = activeIncident.ticketNumber;
    subtitle = `Log #${activeIncident.id} · ${activeIncident.siteId} · ${activeIncident.siteName}`;
    siteId = activeIncident.siteId;
  } else if (selection.kind === 'site') {
    const summary = dataset.siteSummaries.find((s) => s.siteId === selection.siteId);
    title = selection.siteId;
    subtitle = summary
      ? `${summary.billingSiteName ?? summary.ticketSiteNames.join(' / ')} · ${summary.totalLogs} log tiket`
      : 'Detail Rekonsiliasi Site';
    siteId = selection.siteId;
  } else if (selection.kind === 'billing') {
    title = selection.item.siteId || `Baris #${selection.item.no}`;
    subtitle = `${selection.item.siteName} · Master Site #${selection.item.no}`;
    siteId = selection.item.siteId;
  }

  const billingMatches = siteId ? dataset.billingBySiteId.get(siteId) ?? [] : [];
  const siteIncidents = siteId
    ? dataset.enrichedIncidents.filter((i) => i.siteId === siteId)
    : [];

  const ticketHistory =
    activeIncident
      ? dataset.enrichedIncidents.filter(
          (i) => i.ticketNumber === activeIncident.ticketNumber
        )
      : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px] dark:bg-slate-950/65"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Detail rekonsiliasi site dan tiket"
    >
      <div
        className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5 dark:border-slate-700">
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {title}
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400 font-mono">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Tutup panel detail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {activeIncident && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Detail Log Tiket</h3>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-medium ${
                      activeIncident.status === 'OPEN'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {activeIncident.status}
                    {activeIncident.isDuplicateLog ? ' · Log Duplikat' : ' · Log Utama'}
                  </span>
                  {activeIncident.status === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => onCloseTicket(activeIncident.id)}
                      className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700"
                    >
                      <Check className="h-3 w-3" />
                      CLOSED
                    </button>
                  )}
                  {overrideIds.has(activeIncident.id) && (
                    <button
                      type="button"
                      onClick={() => onReopenTicket(activeIncident.id)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Buka Kembali
                    </button>
                  )}
                </div>
              </div>

              {(activeIncident.hasConflictingTicketStatus ||
                (!activeIncident.isMatchedInBilling && !activeIncident.isRegionFallbackMapped) ||
                activeIncident.isNoBillingParadox ||
                activeIncident.hasNameDiscrepancy) && (
                <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 space-y-1.5 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                    Catatan rekonsiliasi terdeteksi
                  </div>
                  {activeIncident.hasConflictingTicketStatus && (
                    <p>
                      Konflik status tiket: {activeIncident.ticketNumber} memiliki entri OPEN dan CLOSED sekaligus.
                    </p>
                  )}
                  {!activeIncident.isMatchedInBilling && !activeIncident.isRegionFallbackMapped && (
                    <p>
                      Site ID <span className="font-mono">{activeIncident.siteId}</span> tidak ditemukan pada Master Data Site ({dataset.reconciliationSummary.totalBillingRows} baris).
                    </p>
                  )}
                  {activeIncident.isNoBillingParadox && (
                    <p>
                      Jenis gangguan <span className="font-mono">NOBILLING_DOWN</span>, namun Site ID terdaftar di Master Site (Baris #{activeIncident.primaryBilling?.no}).
                    </p>
                  )}
                  {activeIncident.hasNameDiscrepancy && (
                    <p>
                      Nama site berbeda: Tiket tertulis &ldquo;{activeIncident.siteName}&rdquo;, Master Site tertulis &ldquo;{activeIncident.primaryBilling?.siteName}&rdquo;.
                    </p>
                  )}
                </div>
              )}

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 dark:border-slate-800 pt-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Site ID</dt>
                  <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">{activeIncident.siteId}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Sub Code</dt>
                  <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                    {activeIncident.subCode || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Regional TSEL</dt>
                  <dd className="mt-0.5 text-slate-900 dark:text-slate-100">{activeIncident.regional}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Jenis Gangguan</dt>
                  <dd className="mt-0.5 font-mono text-xs text-slate-900 dark:text-slate-100">
                    {activeIncident.incidentType}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Klasifikasi Penyebab (RFO)</dt>
                  <dd className="mt-0.5 text-slate-900 dark:text-slate-100">{activeIncident.rfoCategory}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Waktu Open (Tgl &amp; Jam)</dt>
                  <dd className="mt-0.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                    {activeIncident.lastOnline || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Waktu Close (Tgl &amp; Jam)</dt>
                  <dd className="mt-0.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                    {activeIncident.closedAt || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Durasi MTTR (Jam)</dt>
                  <dd className="mt-0.5 font-mono text-xs tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                    {activeIncident.mttrHours !== null && activeIncident.mttrHours !== undefined
                      ? `${activeIncident.mttrHours.toFixed(2).replace('.', ',')} Jam`
                      : '—'}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">RFO / Update Terakhir</dt>
                  <dd className="mt-1 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    {activeIncident.rfoDetail || '—'}
                  </dd>
                </div>
              </dl>

              {activeIncident.status === 'CLOSED' && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2.5 text-xs dark:border-emerald-800/70 dark:bg-emerald-950/35">
                  <div className="font-semibold text-emerald-900 dark:text-emerald-300">
                    Isi / Sesuaikan Waktu Close &amp; Durasi MTTR (Jam)
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-medium text-emerald-900 dark:text-emerald-200 mb-1">
                        Waktu Close (YYYY-MM-DD HH:mm:ss)
                      </label>
                      <input
                        type="text"
                        value={editClosedAt}
                        onChange={(e) => {
                          setEditClosedAt(e.target.value);
                          const auto = computeMttrHours(activeIncident.lastOnline, e.target.value);
                          if (auto !== null) setEditMttr(String(auto));
                        }}
                        placeholder="2026-12-22 23:30:00"
                        className="w-full rounded border border-emerald-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-emerald-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-emerald-900 dark:text-emerald-200 mb-1">
                        Durasi MTTR (Jam)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editMttr}
                        onChange={(e) => setEditMttr(e.target.value)}
                        placeholder={activeIncident.lastOnline ? 'Otomatis' : 'Contoh: 4.5'}
                        className="w-full rounded border border-emerald-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-emerald-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-emerald-400"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = editMttr.trim() === '' ? null : Number(editMttr);
                        onUpdateTicketMeta(
                          activeIncident.id,
                          editClosedAt.trim(),
                          parsed !== null && !Number.isNaN(parsed) && parsed >= 0
                            ? Math.round(parsed * 100) / 100
                            : null
                        );
                      }}
                      className="rounded bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                    >
                      Simpan Perubahan
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {selection.kind === 'incident' && ticketHistory.length > 1 && (
            <section className="space-y-3 border-t border-slate-200 dark:border-slate-700 pt-5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Riwayat Grup Tiket ({ticketHistory.length} entri untuk {selection.item.ticketNumber})
              </h3>
              <div className="divide-y divide-slate-100 rounded-md border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                {ticketHistory.map((row) => {
                  const isCurrent = row.id === selection.item.id;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => onSelectIncident(row)}
                      className={`flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors ${
                        isCurrent
                          ? 'bg-slate-50 dark:bg-slate-800/80'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-mono text-slate-900 dark:text-slate-100">
                          Log #{row.id} · {row.isDuplicateLog ? 'Duplikat' : 'Utama'} ·{' '}
                          <span
                            className={
                              row.status === 'OPEN'
                                ? 'text-red-700 dark:text-red-400 font-semibold'
                                : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            }
                          >
                            {row.status}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">{row.rfoCategory} — {row.rfoDetail}</p>
                      </div>
                      {isCurrent && (
                        <span className="shrink-0 text-[11px] font-medium text-blue-700 dark:text-sky-400">Aktif</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="space-y-3 border-t border-slate-200 dark:border-slate-700 pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Kecocokan Master Site CNOP</h3>
              {billingMatches.length > 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Terdaftar ({billingMatches.length})
                </span>
              ) : siteId && dataset.siteSummaries.find((s) => s.siteId === siteId)?.isRegionFallbackMapped ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Region: {dataset.siteSummaries.find((s) => s.siteId === siteId)?.resolvedCnopRegion}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {siteId ? 'Belum Tercatat' : 'Site ID Kosong'}
                </span>
              )}
            </div>

            {selection.kind === 'billing' && billingMatches.length === 0 ? (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Baris Master</dt>
                  <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">#{selection.item.no}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Provider</dt>
                  <dd className="mt-0.5 text-slate-900 dark:text-slate-100">{selection.item.provider}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Region CNOP</dt>
                  <dd className="mt-0.5 text-slate-900 dark:text-slate-100">{selection.item.region}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Far End Hub</dt>
                  <dd className="mt-0.5 text-slate-900 dark:text-slate-100">{selection.item.farSiteHub}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Nama Site</dt>
                  <dd className="mt-0.5 text-slate-900 dark:text-slate-100">{selection.item.siteName}</dd>
                </div>
                <div className="col-span-2 rounded-md border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                  Site ID kosong pada file Master CNOP sehingga tidak dapat dihubungkan otomatis dengan log tiket.
                </div>
              </dl>
            ) : billingMatches.length > 0 ? (
              <div className="space-y-3">
                {billingMatches.map((b) => (
                  <dl
                    key={b.no}
                    className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-md border border-slate-200 bg-slate-50/50 p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Baris Master</dt>
                      <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">#{b.no}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Kategori CNOP</dt>
                      <dd className="mt-0.5 text-slate-900 dark:text-slate-100">{b.cnopCategory}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Nama Site Master</dt>
                      <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{b.siteName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Provider</dt>
                      <dd className="mt-0.5 text-slate-900 dark:text-slate-100">{b.provider}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Region CNOP</dt>
                      <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                        {b.region}
                        {b.hasRegionWhitespace && (
                          <span className="ml-1 text-amber-700 dark:text-amber-400">(spasi dirapikan)</span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Far End Hub</dt>
                      <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                        {b.farSiteHub}
                        {b.farSiteId ? ` (${b.farSiteId})` : ''}
                      </dd>
                    </div>
                    {(b.activationDate !== undefined || b.remark) && (
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">Aktivasi Date</dt>
                        <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                          {b.activationDate || (
                            <span className="font-sans text-amber-700 dark:text-amber-400">Belum Aktivasi</span>
                          )}
                        </dd>
                      </div>
                    )}
                    {(b.dlMbps !== undefined || b.ulMbps !== undefined || b.aggMbps !== undefined) && (
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">Bandwidth (DL / UL / Agg)</dt>
                        <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                          {b.dlMbps ?? '—'} / {b.ulMbps ?? '—'} / {b.aggMbps ?? '—'} Mbps
                        </dd>
                      </div>
                    )}
                    {(b.satellite || b.service) && (
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">Satelit · Service</dt>
                        <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                          {[b.satellite, b.service].filter(Boolean).join(' · ')}
                        </dd>
                      </div>
                    )}
                    {b.remark && (
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">Remark</dt>
                        <dd className="mt-0.5 font-medium text-blue-700 dark:text-sky-400">{b.remark}</dd>
                      </div>
                    )}
                    {b.orderNumber && (
                      <div className="col-span-2">
                        <dt className="text-slate-500 dark:text-slate-400">No. Surat Order</dt>
                        <dd className="mt-0.5 font-mono text-[11px] text-slate-900 dark:text-slate-100">
                          {b.orderNumber}
                        </dd>
                      </div>
                    )}
                  </dl>
                ))}
              </div>
            ) : siteId && dataset.siteSummaries.find((s) => s.siteId === siteId)?.isRegionFallbackMapped ? (
              <p className="rounded-md border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs leading-relaxed text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/35 dark:text-emerald-200">
                Site ID <span className="font-mono font-semibold">{siteId}</span> ({dataset.siteSummaries.find((s) => s.siteId === siteId)?.ticketRegionals.join(', ')}) telah dipetakan ke Region CNOP <span className="font-semibold">{dataset.siteSummaries.find((s) => s.siteId === siteId)?.resolvedCnopRegion}</span>. Baris detail provider/hub belum ada pada file Master Data CNOP ({dataset.reconciliationSummary.totalBillingRows} baris).
              </p>
            ) : (
              <p className="rounded-md border border-red-200 bg-red-50/60 p-3.5 text-xs leading-relaxed text-red-900 dark:border-red-800/70 dark:bg-red-950/35 dark:text-red-200">
                Tidak ada data dengan Site ID <span className="font-mono font-semibold">{siteId}</span> pada Master Data CNOP. Site ini perlu rekonsiliasi inventaris terpisah.
              </p>
            )}
          </section>

          {siteId && siteIncidents.length > 0 && (
            <section className="space-y-3 border-t border-slate-200 dark:border-slate-700 pt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Semua Log Tiket untuk {siteId} ({siteIncidents.length})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onSelectSiteInIncidents(siteId);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 dark:text-sky-400 dark:hover:text-sky-300"
                >
                  Filter di Daftar Tiket
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              <div className="divide-y divide-slate-100 rounded-md border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                {siteIncidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => onSelectIncident(inc)}
                    className="flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 font-mono text-slate-900 dark:text-slate-100">
                        <span>{inc.ticketNumber}</span>
                        <span className="text-slate-400 dark:text-slate-500">·</span>
                        <span>Log #{inc.id}</span>
                        {inc.isDuplicateLog && (
                          <>
                            <span className="text-slate-400 dark:text-slate-500">·</span>
                            <span className="text-amber-700 dark:text-amber-400">Dup</span>
                          </>
                        )}
                      </div>
                      <p className="truncate text-slate-600 dark:text-slate-400">
                        {inc.incidentType} · {inc.rfoCategory}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-medium ${
                        inc.status === 'OPEN'
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {inc.status}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
