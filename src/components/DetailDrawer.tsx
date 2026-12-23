import { X, AlertTriangle, CheckCircle2, ArrowRight } from 'lucide-react';
import { DATASET } from '../data/analytics';
import type { CrossReferencedIncident, EnrichedBillingSite } from '../types';

export type DrawerSelection =
  | { kind: 'incident'; item: CrossReferencedIncident }
  | { kind: 'site'; siteId: string }
  | { kind: 'billing'; item: EnrichedBillingSite }
  | null;

interface DetailDrawerProps {
  selection: DrawerSelection;
  onClose: () => void;
  onSelectSiteInIncidents: (siteId: string) => void;
  onSelectIncident: (item: CrossReferencedIncident) => void;
}

export function DetailDrawer({
  selection,
  onClose,
  onSelectSiteInIncidents,
  onSelectIncident,
}: DetailDrawerProps) {
  if (!selection) return null;

  let title = '';
  let subtitle = '';
  let siteId = '';

  if (selection.kind === 'incident') {
    title = selection.item.ticketNumber;
    subtitle = `Log #${selection.item.id} · ${selection.item.siteId} · ${selection.item.siteName}`;
    siteId = selection.item.siteId;
  } else if (selection.kind === 'site') {
    const summary = DATASET.siteSummaries.find((s) => s.siteId === selection.siteId);
    title = selection.siteId;
    subtitle = summary
      ? `${summary.billingSiteName ?? summary.ticketSiteNames.join(' / ')} · ${summary.totalLogs} log tiket`
      : 'Detail Rekonsiliasi Site';
    siteId = selection.siteId;
  } else {
    title = selection.item.siteId || `Baris #${selection.item.no}`;
    subtitle = `${selection.item.siteName} · Master Site #${selection.item.no}`;
    siteId = selection.item.siteId;
  }

  const billingMatches = siteId ? DATASET.billingBySiteId.get(siteId) ?? [] : [];
  const siteIncidents = siteId
    ? DATASET.enrichedIncidents.filter((i) => i.siteId === siteId)
    : [];

  const ticketHistory =
    selection.kind === 'incident'
      ? DATASET.enrichedIncidents.filter(
          (i) => i.ticketNumber === selection.item.ticketNumber
        )
      : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Detail rekonsiliasi site dan tiket"
    >
      <div
        className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-semibold tracking-tight text-slate-900">
              {title}
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500 font-mono">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
            aria-label="Tutup panel detail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {selection.kind === 'incident' && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">Detail Log Tiket</h3>
                <span
                  className={`text-xs font-medium ${
                    selection.item.status === 'OPEN' ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {selection.item.status}
                  {selection.item.isDuplicateLog ? ' · Log Duplikat' : ' · Log Utama'}
                </span>
              </div>

              {(selection.item.hasConflictingTicketStatus ||
                (!selection.item.isMatchedInBilling && !selection.item.isRegionFallbackMapped) ||
                selection.item.isNoBillingParadox ||
                selection.item.hasNameDiscrepancy) && (
                <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                    Catatan rekonsiliasi terdeteksi
                  </div>
                  {selection.item.hasConflictingTicketStatus && (
                    <p>
                      Konflik status tiket: {selection.item.ticketNumber} memiliki entri OPEN dan CLOSED sekaligus.
                    </p>
                  )}
                  {!selection.item.isMatchedInBilling && !selection.item.isRegionFallbackMapped && (
                    <p>
                      Site ID <span className="font-mono">{selection.item.siteId}</span> tidak ditemukan pada Master Data Site ({DATASET.reconciliationSummary.totalBillingRows} baris).
                    </p>
                  )}
                  {selection.item.isNoBillingParadox && (
                    <p>
                      Jenis gangguan <span className="font-mono">NOBILLING_DOWN</span>, namun Site ID terdaftar di Master Site (Baris #{selection.item.primaryBilling?.no}).
                    </p>
                  )}
                  {selection.item.hasNameDiscrepancy && (
                    <p>
                      Nama site berbeda: Tiket tertulis &ldquo;{selection.item.siteName}&rdquo;, Master Site tertulis &ldquo;{selection.item.primaryBilling?.siteName}&rdquo;.
                    </p>
                  )}
                </div>
              )}

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 pt-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Site ID</dt>
                  <dd className="mt-0.5 font-mono text-slate-900">{selection.item.siteId}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Sub Code</dt>
                  <dd className="mt-0.5 font-mono text-slate-900">
                    {selection.item.subCode || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Regional TSEL</dt>
                  <dd className="mt-0.5 text-slate-900">{selection.item.regional}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Jenis Gangguan</dt>
                  <dd className="mt-0.5 font-mono text-xs text-slate-900">
                    {selection.item.incidentType}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Klasifikasi Penyebab (RFO)</dt>
                  <dd className="mt-0.5 text-slate-900">{selection.item.rfoCategory}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Last Online</dt>
                  <dd className="mt-0.5 font-mono text-xs tabular-nums text-slate-900">
                    {selection.item.lastOnline || '—'}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-slate-500">RFO / Update Terakhir</dt>
                  <dd className="mt-1 text-sm leading-relaxed text-slate-800">
                    {selection.item.rfoDetail || '—'}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {selection.kind === 'incident' && ticketHistory.length > 1 && (
            <section className="space-y-3 border-t border-slate-200 pt-5">
              <h3 className="text-xs font-semibold text-slate-900">
                Riwayat Grup Tiket ({ticketHistory.length} entri untuk {selection.item.ticketNumber})
              </h3>
              <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                {ticketHistory.map((row) => {
                  const isCurrent = row.id === selection.item.id;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => onSelectIncident(row)}
                      className={`flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors ${
                        isCurrent ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-mono text-slate-900">
                          Log #{row.id} · {row.isDuplicateLog ? 'Duplikat' : 'Utama'} ·{' '}
                          <span
                            className={
                              row.status === 'OPEN' ? 'text-red-700 font-semibold' : 'text-emerald-700 font-semibold'
                            }
                          >
                            {row.status}
                          </span>
                        </div>
                        <p className="text-slate-600">{row.rfoCategory} — {row.rfoDetail}</p>
                      </div>
                      {isCurrent && (
                        <span className="shrink-0 text-[11px] font-medium text-blue-700">Aktif</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="space-y-3 border-t border-slate-200 pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">Kecocokan Master Site CNOP</h3>
              {billingMatches.length > 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Terdaftar ({billingMatches.length})
                </span>
              ) : siteId && DATASET.siteSummaries.find((s) => s.siteId === siteId)?.isRegionFallbackMapped ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Region: {DATASET.siteSummaries.find((s) => s.siteId === siteId)?.resolvedCnopRegion}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {siteId ? 'Belum Tercatat' : 'Site ID Kosong'}
                </span>
              )}
            </div>

            {selection.kind === 'billing' && billingMatches.length === 0 ? (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Baris Master</dt>
                  <dd className="mt-0.5 font-mono text-slate-900">#{selection.item.no}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Provider</dt>
                  <dd className="mt-0.5 text-slate-900">{selection.item.provider}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Region CNOP</dt>
                  <dd className="mt-0.5 text-slate-900">{selection.item.region}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Far End Hub</dt>
                  <dd className="mt-0.5 text-slate-900">{selection.item.farSiteHub}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-slate-500">Nama Site</dt>
                  <dd className="mt-0.5 text-slate-900">{selection.item.siteName}</dd>
                </div>
                <div className="col-span-2 rounded-md border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-900">
                  Site ID kosong pada file Master CNOP sehingga tidak dapat dihubungkan otomatis dengan log tiket.
                </div>
              </dl>
            ) : billingMatches.length > 0 ? (
              <div className="space-y-3">
                {billingMatches.map((b) => (
                  <dl
                    key={b.no}
                    className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-md border border-slate-200 bg-slate-50/50 p-3.5 text-xs"
                  >
                    <div>
                      <dt className="text-slate-500">Baris Master</dt>
                      <dd className="mt-0.5 font-mono text-slate-900">#{b.no}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Kategori CNOP</dt>
                      <dd className="mt-0.5 text-slate-900">{b.cnopCategory}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Nama Site Master</dt>
                      <dd className="mt-0.5 font-medium text-slate-900">{b.siteName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Provider</dt>
                      <dd className="mt-0.5 text-slate-900">{b.provider}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Region CNOP</dt>
                      <dd className="mt-0.5 text-slate-900">
                        {b.region}
                        {b.hasRegionWhitespace && (
                          <span className="ml-1 text-amber-700">(spasi dirapikan)</span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Far End Hub</dt>
                      <dd className="mt-0.5 text-slate-900">
                        {b.farSiteHub}
                        {b.farSiteId ? ` (${b.farSiteId})` : ''}
                      </dd>
                    </div>
                  </dl>
                ))}
              </div>
            ) : siteId && DATASET.siteSummaries.find((s) => s.siteId === siteId)?.isRegionFallbackMapped ? (
              <p className="rounded-md border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs leading-relaxed text-emerald-900">
                Site ID <span className="font-mono font-semibold">{siteId}</span> ({DATASET.siteSummaries.find((s) => s.siteId === siteId)?.ticketRegionals.join(', ')}) telah dipetakan ke Region CNOP <span className="font-semibold">{DATASET.siteSummaries.find((s) => s.siteId === siteId)?.resolvedCnopRegion}</span>. Baris detail provider/hub belum ada pada file Master Data CNOP ({DATASET.reconciliationSummary.totalBillingRows} baris).
              </p>
            ) : (
              <p className="rounded-md border border-red-200 bg-red-50/60 p-3.5 text-xs leading-relaxed text-red-900">
                Tidak ada data dengan Site ID <span className="font-mono font-semibold">{siteId}</span> pada Master Data CNOP. Site ini perlu rekonsiliasi inventaris terpisah.
              </p>
            )}
          </section>

          {siteId && siteIncidents.length > 0 && (
            <section className="space-y-3 border-t border-slate-200 pt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900">
                  Semua Log Tiket untuk {siteId} ({siteIncidents.length})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onSelectSiteInIncidents(siteId);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                >
                  Filter di Daftar Tiket
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                {siteIncidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => onSelectIncident(inc)}
                    className="flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 font-mono text-slate-900">
                        <span>{inc.ticketNumber}</span>
                        <span className="text-slate-400">·</span>
                        <span>Log #{inc.id}</span>
                        {inc.isDuplicateLog && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="text-amber-700">Dup</span>
                          </>
                        )}
                      </div>
                      <p className="truncate text-slate-600">
                        {inc.incidentType} · {inc.rfoCategory}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-medium ${
                        inc.status === 'OPEN' ? 'text-red-700' : 'text-emerald-700'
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
