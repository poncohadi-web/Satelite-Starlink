import { useState } from 'react';
import { Check, Copy, Download, AlertTriangle } from 'lucide-react';
import { DATASET, exportAuditCsv } from '../data/analytics';
import type { CrossReferencedIncident, EnrichedBillingSite } from '../types';

interface ReconciliationViewProps {
  onInspectSite: (siteId: string) => void;
  onInspectIncident: (item: CrossReferencedIncident) => void;
  onInspectBilling: (item: EnrichedBillingSite) => void;
}

export function ReconciliationView({
  onInspectSite,
  onInspectIncident,
  onInspectBilling,
}: ReconciliationViewProps) {
  const [copiedJson, setCopiedJson] = useState(false);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(DATASET.cleanJsonPayload, null, 2)
      );
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2200);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Reconciliation &amp; Audit Findings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verified exceptions, unmatched site IDs, duplicate ticket conflicts, and inventory hygiene issues.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {copiedJson ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                Copied JSON
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-500" />
                Copy Clean JSON
              </>
            )}
          </button>
          <button
            type="button"
            onClick={exportAuditCsv}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <Download className="h-3.5 w-3.5" />
            Download Audit CSV
          </button>
        </div>
      </div>

      {/* Executive Summary Metrics */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4">
          <div className="text-xs text-slate-500">Unmatched Sites</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-red-700">
            {DATASET.unmatchedSites.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">6 incident logs</div>
        </div>
        <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4">
          <div className="text-xs text-slate-500">Status Conflicts</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-700">
            {DATASET.conflictingTickets.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">INC54882182</div>
        </div>
        <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4">
          <div className="text-xs text-slate-500">NOBILLING Paradox</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {DATASET.noBillingParadoxLogs.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">MXW105 logs</div>
        </div>
        <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4">
          <div className="text-xs text-slate-500">Name Discrepancies</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {DATASET.nameDiscrepancies.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Incl. MXJ037 typo</div>
        </div>
        <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500">Inventory Hygiene</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {DATASET.blankSiteIdRows.length +
              DATASET.duplicateBillingGroups.length +
              DATASET.whitespaceRegionRows.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">4 blank · 2 dup · 2 space</div>
        </div>
      </section>

      {/* 1. Unmatched Incident Sites */}
      <section className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            1. Unmatched Incident Sites ({DATASET.unmatchedSites.length} sites · 6 logs)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Site IDs appearing in incident logs with no matching row in CNOP satellite billing inventory. Four are Pelni maritime vessels (MYA*); one is an island site (MYK010).
          </p>
        </div>
        <div className="table-scroll overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="px-5 py-2.5">Site ID</th>
                <th className="px-4 py-2.5">Site Name</th>
                <th className="px-4 py-2.5">Regional</th>
                <th className="px-4 py-2.5">Incident Types</th>
                <th className="px-4 py-2.5">Tickets</th>
                <th className="px-5 py-2.5 text-right">Logs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {DATASET.unmatchedSites.map((s) => (
                <tr
                  key={s.siteId}
                  onClick={() => onInspectSite(s.siteId)}
                  className="cursor-pointer transition-colors hover:bg-slate-50"
                >
                  <td className="px-5 py-2.5 font-mono font-semibold text-red-700">
                    {s.siteId}
                  </td>
                  <td className="px-4 py-2.5 text-slate-900">{s.ticketSiteNames.join(' / ')}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">
                    {s.ticketRegionals.join(', ')}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">
                    {s.incidentTypes.join(', ')}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">
                    {s.incidents.map((i) => i.ticketNumber).join(', ')}
                  </td>
                  <td className="px-5 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {s.totalLogs}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Duplicate Ticket Groups */}
      <section className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            2. Duplicate Ticket Logs ({DATASET.duplicateTicketGroups.length} ticket groups · 5 duplicate rows)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            INC54882182 (MXW096 LUANG) holds conflicting OPEN and CLOSED statuses across its three entries and requires manual ticket reconciliation.
          </p>
        </div>
        <div className="divide-y divide-slate-200">
          {DATASET.duplicateTicketGroups.map((grp) => (
            <div key={grp.ticketNumber} className="p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-slate-900">
                    {grp.ticketNumber}
                  </span>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => onInspectSite(grp.siteId)}
                    className="font-mono text-blue-700 hover:underline"
                  >
                    {grp.siteId}
                  </button>
                  <span className="text-slate-700">{grp.siteName}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-500">{grp.regional}</span>
                </div>
                {grp.hasStatusConflict ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    Status Conflict (OPEN + CLOSED)
                  </span>
                ) : (
                  <span className="text-xs text-slate-500">
                    Consistent status ({grp.rows[0].status})
                  </span>
                )}
              </div>

              <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                {grp.rows.map((r) => {
                  const enriched = DATASET.enrichedIncidents.find((i) => i.id === r.id)!;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onInspectIncident(enriched)}
                      className="flex w-full flex-col gap-1 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-slate-500">#{r.id}</span>
                        <span
                          className={
                            r.status === 'OPEN'
                              ? 'font-semibold text-red-700'
                              : 'font-semibold text-emerald-700'
                          }
                        >
                          {r.status}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className={r.isDuplicateLog ? 'text-amber-700 font-medium' : 'text-slate-600'}>
                          {r.isDuplicateLog ? 'Duplicate' : 'Primary'}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-medium text-slate-800">{r.rfoCategory}</span>
                      </div>
                      <span className="text-slate-600 sm:text-right">{r.rfoDetail}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. NOBILLING_DOWN Paradox & Name Discrepancies */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              3. NOBILLING_DOWN vs Billing Match ({DATASET.noBillingParadoxLogs.length} logs)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              MXW105 (SAMUYA) carries NOBILLING_DOWN incidents yet IS billed in CNOP inventory row #121 (Telkomsat · Sulawesi · Buaran).
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {DATASET.noBillingParadoxLogs.map((log) => (
              <button
                key={log.id}
                type="button"
                onClick={() => onInspectIncident(log)}
                className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left text-xs transition-colors hover:bg-slate-50"
              >
                <div>
                  <div className="font-mono font-medium text-slate-900">
                    {log.ticketNumber} · Log #{log.id}
                    {log.isDuplicateLog && <span className="ml-1.5 text-amber-700">(Dup)</span>}
                  </div>
                  <div className="mt-0.5 text-slate-600">
                    {log.siteId} {log.siteName} · {log.rfoCategory}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-emerald-700">
                  Row #{log.primaryBilling?.no}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              4. Site Name Discrepancies ({DATASET.nameDiscrepancies.length} sites)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Matched by Site ID where ticket site name differs from CNOP billing label (notably MXJ037 spelling difference).
            </p>
          </div>
          <div className="table-scroll overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                  <th className="px-5 py-2.5">Site ID</th>
                  <th className="px-4 py-2.5">Ticket Name</th>
                  <th className="px-5 py-2.5">Billing Name</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {DATASET.nameDiscrepancies.map((d) => (
                  <tr
                    key={d.siteId}
                    onClick={() => onInspectSite(d.siteId)}
                    className="cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <td className="px-5 py-2.5 font-mono font-medium text-slate-900">
                      {d.siteId}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {d.ticketSiteNames.join(' / ')}
                    </td>
                    <td className="px-5 py-2.5 font-medium text-slate-900">
                      {d.billingSiteName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* 5. CNOP Inventory Hygiene */}
      <section className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            5. CNOP Billing Inventory Hygiene
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Structural anomalies cleaned or flagged from the 158 satellite inventory records (summary row 0 excluded).
          </p>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {/* Blank Site IDs */}
          <div className="p-5 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900">
              Blank Site IDs ({DATASET.blankSiteIdRows.length} rows)
            </h3>
            <div className="space-y-2">
              {DATASET.blankSiteIdRows.map((b) => (
                <button
                  key={b.no}
                  type="button"
                  onClick={() => onInspectBilling(b)}
                  className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-900">{b.siteName}</div>
                    <div className="text-[11px] text-slate-500">
                      {b.region} · {b.farSiteHub}
                    </div>
                  </div>
                  <span className="font-mono text-slate-500 shrink-0">#{b.no}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Duplicate Inventory Site IDs */}
          <div className="p-5 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900">
              Duplicate Site IDs ({DATASET.duplicateBillingGroups.length} IDs)
            </h3>
            <div className="space-y-2">
              {DATASET.duplicateBillingGroups.map((g) => (
                <div
                  key={g.siteId}
                  className="rounded-md border border-slate-200 p-3 text-xs space-y-1.5"
                >
                  <div className="font-mono font-semibold text-slate-900">{g.siteId}</div>
                  {g.rows.map((r) => {
                    const enriched = DATASET.enrichedBillingSites.find((b) => b.no === r.no)!;
                    return (
                      <button
                        key={r.no}
                        type="button"
                        onClick={() => onInspectBilling(enriched)}
                        className="flex w-full items-center justify-between text-left text-slate-600 hover:text-blue-700"
                      >
                        <span>
                          #{r.no} · {r.provider} · {r.farSiteHub}
                        </span>
                        <span className="font-mono text-[11px]">{r.siteName}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Whitespace Region Hygiene */}
          <div className="p-5 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900">
              Normalized Whitespace ({DATASET.whitespaceRegionRows.length} rows)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Trailing space detected and trimmed on Region values so Kalimantan aggregates cleanly to 20 sites instead of splitting 18 + 2.
            </p>
            <div className="space-y-2">
              {DATASET.whitespaceRegionRows.map((w) => (
                <button
                  key={w.no}
                  type="button"
                  onClick={() => onInspectBilling(w)}
                  className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50"
                >
                  <div>
                    <div className="font-mono font-medium text-slate-900">
                      #{w.no} · {w.siteId}
                    </div>
                    <div className="text-[11px] text-slate-600">{w.siteName}</div>
                  </div>
                  <span className="font-mono text-[11px] text-amber-800 shrink-0">
                    &ldquo;{w.regionRaw}&rdquo;
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
