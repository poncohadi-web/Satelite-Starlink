import { BILLING_SITES, INCIDENT_RECORDS } from './rawData';
import type {
  BillingSiteRecord,
  CrossReferencedIncident,
  EnrichedBillingSite,
  IncidentRecord,
  SiteAuditSummary,
  TicketClosureOverride,
} from '../types';

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function formatTimestampLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function parseLocalTimestamp(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function computeMttrHours(lastOnline: string, closedAt: string): number | null {
  const start = parseLocalTimestamp(lastOnline);
  const end = parseLocalTimestamp(closedAt);
  if (!start || !end) return null;
  const diffHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
  if (diffHours < 0) return null;
  return Math.round(diffHours * 100) / 100;
}

export function buildCrossReferenceData(
  overrides: Record<number, TicketClosureOverride> = {},
  customIncidents?: IncidentRecord[] | null,
  customBillingSites?: BillingSiteRecord[] | null
) {
  const sourceIncidents = customIncidents ?? INCIDENT_RECORDS;
  const sourceBillingSites = customBillingSites ?? BILLING_SITES;

  const mergedIncidents: IncidentRecord[] = sourceIncidents.map((inc) => {
    const ov = overrides[inc.id];
    if (!ov) return inc;
    return {
      ...inc,
      status: ov.status,
      closedAt: ov.closedAt,
      mttrHours: ov.mttrHours,
    };
  });

  // Index billing sites by Site ID
  const billingBySiteId = new Map<string, BillingSiteRecord[]>();
  const siteIdCounts = new Map<string, number>();

  for (const site of sourceBillingSites) {
    if (site.siteId) {
      siteIdCounts.set(site.siteId, (siteIdCounts.get(site.siteId) ?? 0) + 1);
      const list = billingBySiteId.get(site.siteId) ?? [];
      list.push(site);
      billingBySiteId.set(site.siteId, list);
    }
  }

  // Index incidents by ticketNumber and by siteId
  const incidentsByTicket = new Map<string, IncidentRecord[]>();
  const incidentsBySite = new Map<string, IncidentRecord[]>();

  for (const inc of mergedIncidents) {
    const tList = incidentsByTicket.get(inc.ticketNumber) ?? [];
    tList.push(inc);
    incidentsByTicket.set(inc.ticketNumber, tList);

    const sList = incidentsBySite.get(inc.siteId) ?? [];
    sList.push(inc);
    incidentsBySite.set(inc.siteId, sList);
  }

  // Detect conflicting ticket statuses (same ticketNumber has both OPEN and CLOSED)
  const conflictingTickets = new Set<string>();
  for (const [ticketNumber, rows] of incidentsByTicket.entries()) {
    const statuses = new Set(rows.map((r) => r.status));
    if (statuses.size > 1) {
      conflictingTickets.add(ticketNumber);
    }
  }

  const enrichedIncidents: CrossReferencedIncident[] = mergedIncidents.map((inc) => {
    const billingMatches = billingBySiteId.get(inc.siteId) ?? [];
    const primaryBilling = billingMatches[0] ?? null;
    const isMatchedInBilling = billingMatches.length > 0;
    const isRegionFallbackMapped = !isMatchedInBilling && inc.regional === 'REGTSEL11';
    const resolvedCnopRegion = primaryBilling?.region ?? (isRegionFallbackMapped ? 'Puma' : 'Unmatched');
    const hasNameDiscrepancy = Boolean(
      primaryBilling &&
        normalizeName(inc.siteName) !== normalizeName(primaryBilling.siteName)
    );
    const ticketGroup = incidentsByTicket.get(inc.ticketNumber) ?? [];

    return {
      ...inc,
      isMatchedInBilling,
      isRegionFallbackMapped,
      resolvedCnopRegion,
      billingMatches,
      primaryBilling,
      hasNameDiscrepancy,
      hasConflictingTicketStatus: conflictingTickets.has(inc.ticketNumber),
      isNoBillingParadox: false,
      duplicateGroupCount: ticketGroup.length,
    };
  });

  const enrichedBillingSites: EnrichedBillingSite[] = sourceBillingSites.map((site) => {
    const isBlankSiteId = site.siteId === '';
    const isDuplicateSiteId = !isBlankSiteId && (siteIdCounts.get(site.siteId) ?? 0) > 1;
    const siteIncidents = isBlankSiteId ? [] : incidentsBySite.get(site.siteId) ?? [];
    const uniqueTickets = new Set(siteIncidents.map((i) => i.ticketNumber));
    const openCount = siteIncidents.filter((i) => i.status === 'OPEN').length;

    return {
      ...site,
      incidentCount: siteIncidents.length,
      openIncidentCount: openCount,
      uniqueTicketCount: uniqueTickets.size,
      isDuplicateSiteId,
      isBlankSiteId,
      incidents: siteIncidents,
    };
  });

  // Unique ticket site summaries
  const siteSummaries: SiteAuditSummary[] = [];
  for (const [siteId, rows] of incidentsBySite.entries()) {
    const billingMatches = billingBySiteId.get(siteId) ?? [];
    const primaryBilling = billingMatches[0] ?? null;
    const ticketSiteNames = Array.from(new Set(rows.map((r) => r.siteName))).sort();
    const ticketRegionals = Array.from(new Set(rows.map((r) => r.regional))).sort();
    const uniqueTickets = new Set(rows.map((r) => r.ticketNumber)).size;
    const openLogs = rows.filter((r) => r.status === 'OPEN').length;
    const closedLogs = rows.filter((r) => r.status === 'CLOSED').length;
    const duplicateLogs = rows.filter((r) => r.isDuplicateLog).length;

    const rfoBreakdown: Record<string, number> = {};
    for (const r of rows) {
      rfoBreakdown[r.rfoCategory] = (rfoBreakdown[r.rfoCategory] ?? 0) + 1;
    }

    const hasNameDiscrepancy = Boolean(
      primaryBilling &&
        ticketSiteNames.some(
          (tn) => normalizeName(tn) !== normalizeName(primaryBilling.siteName)
        )
    );

    const isMatched = billingMatches.length > 0;
    const isRegionFallbackMapped = !isMatched && ticketRegionals.includes('REGTSEL11');
    const resolvedCnopRegion = primaryBilling?.region ?? (isRegionFallbackMapped ? 'Puma' : 'Unmatched');

    siteSummaries.push({
      siteId,
      ticketSiteNames,
      billingSiteName: primaryBilling?.siteName ?? null,
      billingRegion: primaryBilling?.region ?? null,
      billingProvider: primaryBilling?.provider ?? null,
      billingHub: primaryBilling?.farSiteHub ?? null,
      ticketRegionals,
      totalLogs: rows.length,
      uniqueTickets,
      openLogs,
      closedLogs,
      duplicateLogs,
      isMatched,
      isRegionFallbackMapped,
      resolvedCnopRegion,
      hasNameDiscrepancy,
      rfoBreakdown,
      incidentTypes: Array.from(new Set(rows.map((r) => r.incidentType))).sort(),
      incidents: rows,
    });
  }

  siteSummaries.sort((a, b) => b.totalLogs - a.totalLogs || b.openLogs - a.openLogs || a.siteId.localeCompare(b.siteId));

  // Duplicate ticket groups
  const duplicateTicketGroups = Array.from(incidentsByTicket.entries())
    .filter(([, rows]) => rows.length > 1)
    .map(([ticketNumber, rows]) => {
      const hasStatusConflict = new Set(rows.map((r) => r.status)).size > 1;
      return {
        ticketNumber,
        siteId: rows[0].siteId,
        siteName: rows[0].siteName,
        regional: rows[0].regional,
        hasStatusConflict,
        rows: [...rows].sort((a, b) => Number(a.isDuplicateLog) - Number(b.isDuplicateLog) || a.id - b.id),
      };
    })
    .sort((a, b) => Number(b.hasStatusConflict) - Number(a.hasStatusConflict) || b.rows.length - a.rows.length);

  // Duplicate inventory Site IDs
  const duplicateBillingGroups = Array.from(billingBySiteId.entries())
    .filter(([, rows]) => rows.length > 1)
    .map(([siteId, rows]) => ({ siteId, rows }));

  const blankSiteIdRows = enrichedBillingSites.filter((s) => s.isBlankSiteId);
  const whitespaceRegionRows = enrichedBillingSites.filter((s) => s.hasRegionWhitespace);
  const fallbackMappedSites = siteSummaries.filter((s) => s.isRegionFallbackMapped);
  const unmatchedSites = siteSummaries.filter((s) => !s.isMatched && !s.isRegionFallbackMapped);
  const matchedSites = siteSummaries.filter((s) => s.isMatched || s.isRegionFallbackMapped);
  const nameDiscrepancies = siteSummaries.filter((s) => s.hasNameDiscrepancy);
  const noBillingParadoxLogs = enrichedIncidents.filter((i) => i.isNoBillingParadox);

  // Clean JSON payload for export / copy
  const cleanJsonPayload = {
    summary: {
      totalIncidentLogs: enrichedIncidents.length,
      uniqueTicketNumbers: incidentsByTicket.size,
      duplicateLogRows: enrichedIncidents.filter((i) => i.isDuplicateLog).length,
      openLogs: enrichedIncidents.filter((i) => i.status === 'OPEN').length,
      closedLogs: enrichedIncidents.filter((i) => i.status === 'CLOSED').length,
      conflictingTicketNumbers: Array.from(conflictingTickets),
      uniqueTicketSiteIds: siteSummaries.length,
      matchedSiteIds: matchedSites.length,
      unmatchedSiteIds: unmatchedSites.length,
      unmatchedIncidentLogs: enrichedIncidents.filter((i) => !i.isMatchedInBilling && !i.isRegionFallbackMapped).length,
      totalBillingRows: enrichedBillingSites.length,
      uniqueBillingSiteIds: billingBySiteId.size,
      blankBillingSiteIdRows: blankSiteIdRows.length,
      duplicateBillingSiteIds: duplicateBillingGroups.map((g) => g.siteId),
      trimmedRegionWhitespaceRows: whitespaceRegionRows.map((r) => r.no),
    },
    unmatchedSites: unmatchedSites.map((s) => ({
      siteId: s.siteId,
      siteNames: s.ticketSiteNames,
      ticketRegionals: s.ticketRegionals,
      logCount: s.totalLogs,
      incidentTypes: s.incidentTypes,
    })),
    incidents: enrichedIncidents.map((i) => ({
      id: i.id,
      ticket_number: i.ticketNumber,
      site_id: i.siteId,
      sub_code: i.subCode || null,
      site_name: i.siteName,
      regional: i.regional,
      incident_type: i.incidentType,
      status: i.status,
      rfo_category: i.rfoCategory,
      rfo_detail: i.rfoDetail,
      last_online: i.lastOnline || null,
      is_duplicate_log: i.isDuplicateLog,
      billing_matched: i.isMatchedInBilling || i.isRegionFallbackMapped,
      billing_provider: i.primaryBilling?.provider ?? null,
      billing_region: i.resolvedCnopRegion === 'Unmatched' ? null : i.resolvedCnopRegion,
      billing_far_site_hub: i.primaryBilling?.farSiteHub ?? null,
    })),
    billingSites: enrichedBillingSites.map((b) => ({
      no: b.no,
      cnop_category: b.cnopCategory,
      provider: b.provider,
      region: b.region,
      site_id: b.siteId || null,
      site_name: b.siteName,
      far_site_id: b.farSiteId || null,
      far_site_name: b.farSiteName || null,
      far_site_hub: b.farSiteHub,
      activation_date: b.activationDate || null,
      dl_mbps: b.dlMbps ?? null,
      ul_mbps: b.ulMbps ?? null,
      agg_mbps: b.aggMbps ?? null,
      satellite: b.satellite || null,
      service: b.service || null,
      remark: b.remark || null,
      order_number: b.orderNumber || null,
      incident_log_count: b.incidentCount,
      open_incident_count: b.openIncidentCount,
    })),
  };

  const duplicateLogRowCount = enrichedIncidents.filter((i) => i.isDuplicateLog).length;
  const matchedIncidentLogCount = enrichedIncidents.filter((i) => i.isMatchedInBilling || i.isRegionFallbackMapped).length;
  const unmatchedIncidentLogCount = enrichedIncidents.filter((i) => !i.isMatchedInBilling && !i.isRegionFallbackMapped).length;
  const openLogCount = enrichedIncidents.filter((i) => i.status === 'OPEN').length;
  const closedLogCount = enrichedIncidents.filter((i) => i.status === 'CLOSED').length;
  const primaryOnlyOpenCount = enrichedIncidents.filter((i) => !i.isDuplicateLog && i.status === 'OPEN').length;
  const primaryOnlyClosedCount = enrichedIncidents.filter((i) => !i.isDuplicateLog && i.status === 'CLOSED').length;

  let latestWinsOpenCount = 0;
  let latestWinsClosedCount = 0;
  for (const [, rows] of incidentsByTicket.entries()) {
    const sorted = [...rows].sort((a, b) => a.id - b.id);
    if (sorted[sorted.length - 1].status === 'OPEN') latestWinsOpenCount += 1;
    else latestWinsClosedCount += 1;
  }

  const maritimeUnmatchedCount = unmatchedSites.filter((s) => s.siteId.startsWith('MYA')).length;
  const otherUnmatchedSites = unmatchedSites.filter((s) => !s.siteId.startsWith('MYA')).map((s) => s.siteId);
  const inventoryHygieneTotal =
    blankSiteIdRows.length + duplicateBillingGroups.length + whitespaceRegionRows.length;
  const totalFindings =
    unmatchedSites.length +
    duplicateTicketGroups.length +
    noBillingParadoxLogs.length +
    nameDiscrepancies.length +
    inventoryHygieneTotal;
  const noBillingSiteIds = Array.from(new Set(noBillingParadoxLogs.map((l) => l.siteId)));

  const reconciliationSummary = {
    totalLogs: enrichedIncidents.length,
    uniqueTickets: incidentsByTicket.size,
    duplicateLogRowCount,
    openLogCount,
    closedLogCount,
    primaryOnlyOpenCount,
    primaryOnlyClosedCount,
    latestWinsOpenCount,
    latestWinsClosedCount,
    matchedSiteCount: matchedSites.length,
    matchedIncidentLogCount,
    unmatchedSiteCount: unmatchedSites.length,
    unmatchedIncidentLogCount,
    maritimeUnmatchedCount,
    otherUnmatchedSites,
    totalTicketSiteCount: siteSummaries.length,
    totalBillingRows: enrichedBillingSites.length,
    uniqueBillingSiteIds: billingBySiteId.size,
    duplicateBillingExtraRows: enrichedBillingSites.filter((s) => !s.isBlankSiteId).length - billingBySiteId.size,
    inventoryHygieneTotal,
    noBillingSiteIds,
    totalFindings,
  };

  return {
    enrichedIncidents,
    enrichedBillingSites,
    siteSummaries,
    duplicateTicketGroups,
    duplicateBillingGroups,
    blankSiteIdRows,
    whitespaceRegionRows,
    unmatchedSites,
    matchedSites,
    nameDiscrepancies,
    noBillingParadoxLogs,
    conflictingTickets: Array.from(conflictingTickets),
    billingBySiteId,
    incidentsByTicket,
    fallbackMappedSites,
    uniqueTicketCount: incidentsByTicket.size,
    uniqueBillingSiteIdCount: billingBySiteId.size,
    reconciliationSummary,
    cleanJsonPayload,
  };
}

export type DatasetBundle = ReturnType<typeof buildCrossReferenceData>;

export const DATASET = buildCrossReferenceData();

export function computeFilteredStats(rows: CrossReferencedIncident[]) {
  const rfoMap = new Map<string, { category: string; total: number; open: number; closed: number }>();
  const typeMap = new Map<string, { type: string; total: number; open: number; closed: number }>();
  const regMap = new Map<string, { regional: string; total: number; open: number; closed: number; unmatched: number }>();
  const matrixMap = new Map<string, { regional: string; billingRegion: string; count: number; sites: Set<string> }>();

  for (const r of rows) {
    // RFO
    const rfo = rfoMap.get(r.rfoCategory) ?? { category: r.rfoCategory, total: 0, open: 0, closed: 0 };
    rfo.total += 1;
    if (r.status === 'OPEN') rfo.open += 1;
    else rfo.closed += 1;
    rfoMap.set(r.rfoCategory, rfo);

    // Type
    const t = typeMap.get(r.incidentType) ?? { type: r.incidentType, total: 0, open: 0, closed: 0 };
    t.total += 1;
    if (r.status === 'OPEN') t.open += 1;
    else t.closed += 1;
    typeMap.set(r.incidentType, t);

    // Regional
    const reg = regMap.get(r.regional) ?? { regional: r.regional, total: 0, open: 0, closed: 0, unmatched: 0 };
    reg.total += 1;
    if (r.status === 'OPEN') reg.open += 1;
    else reg.closed += 1;
    if (!r.isMatchedInBilling && !r.isRegionFallbackMapped) reg.unmatched += 1;
    regMap.set(r.regional, reg);

    // Cross regional matrix
    const billingReg = r.resolvedCnopRegion;
    const key = `${r.regional}__${billingReg}`;
    const cell = matrixMap.get(key) ?? { regional: r.regional, billingRegion: billingReg, count: 0, sites: new Set<string>() };
    cell.count += 1;
    cell.sites.add(r.siteId);
    matrixMap.set(key, cell);
  }

  return {
    rfoBreakdown: Array.from(rfoMap.values()).sort((a, b) => b.total - a.total),
    typeBreakdown: Array.from(typeMap.values()).sort((a, b) => b.total - a.total),
    regionalBreakdown: Array.from(regMap.values()).sort((a, b) => {
      const na = a.regional.match(/(\d+)$/);
      const nb = b.regional.match(/(\d+)$/);
      const diff =
        (na ? Number(na[1]) : Number.MAX_SAFE_INTEGER) -
        (nb ? Number(nb[1]) : Number.MAX_SAFE_INTEGER);
      return diff || a.regional.localeCompare(b.regional);
    }),
    regionalMatrix: Array.from(matrixMap.values())
      .map((m) => ({
        regional: m.regional,
        billingRegion: m.billingRegion,
        count: m.count,
        uniqueSites: m.sites.size,
      }))
      .sort((a, b) => a.regional.localeCompare(b.regional) || b.count - a.count),
  };
}

export function computeInventoryStats(dataset: DatasetBundle = DATASET) {
  const providerMap = new Map<string, { provider: string; sites: number; incidentSites: number; totalLogs: number }>();
  const regionMap = new Map<string, { region: string; sites: number; incidentSites: number; totalLogs: number }>();
  const hubMap = new Map<string, { hub: string; sites: number; incidentSites: number; totalLogs: number }>();

  const seenProviderSite = new Set<string>();
  const seenRegionSite = new Set<string>();
  const seenHubSite = new Set<string>();

  for (const s of dataset.enrichedBillingSites) {
    // Provider
    const p = providerMap.get(s.provider) ?? { provider: s.provider, sites: 0, incidentSites: 0, totalLogs: 0 };
    p.sites += 1;
    const pKey = `${s.provider}__${s.siteId}`;
    if (s.incidentCount > 0 && s.siteId && !seenProviderSite.has(pKey)) {
      p.incidentSites += 1;
      p.totalLogs += s.incidentCount;
      seenProviderSite.add(pKey);
    }
    providerMap.set(s.provider, p);

    // Region
    const rg = regionMap.get(s.region) ?? { region: s.region, sites: 0, incidentSites: 0, totalLogs: 0 };
    rg.sites += 1;
    const rgKey = `${s.region}__${s.siteId}`;
    if (s.incidentCount > 0 && s.siteId && !seenRegionSite.has(rgKey)) {
      rg.incidentSites += 1;
      rg.totalLogs += s.incidentCount;
      seenRegionSite.add(rgKey);
    }
    regionMap.set(s.region, rg);

    // Hub
    const h = hubMap.get(s.farSiteHub) ?? { hub: s.farSiteHub, sites: 0, incidentSites: 0, totalLogs: 0 };
    h.sites += 1;
    const hKey = `${s.farSiteHub}__${s.siteId}`;
    if (s.incidentCount > 0 && s.siteId && !seenHubSite.has(hKey)) {
      h.incidentSites += 1;
      h.totalLogs += s.incidentCount;
      seenHubSite.add(hKey);
    }
    hubMap.set(s.farSiteHub, h);
  }

  return {
    providers: Array.from(providerMap.values()).sort((a, b) => b.sites - a.sites),
    regions: Array.from(regionMap.values()).sort((a, b) => b.sites - a.sites),
    hubs: Array.from(hubMap.values()).sort((a, b) => b.sites - a.sites),
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const csvContent = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportIncidentsCsv(rows: CrossReferencedIncident[], filename = 'cnop_incidents_crossref.csv') {
  const headers = [
    'ID',
    'Ticket Number',
    'Site ID',
    'Sub Code',
    'Ticket Site Name',
    'Ticket Regional',
    'Incident Type',
    'Status',
    'RFO Category',
    'RFO Detail',
    'Last Online',
    'Waktu Close (Tgl & Jam)',
    'Durasi MTTR (Jam)',
    'Is Duplicate Log',
    'Billing Matched',
    'Billing Row No',
    'Billing Site Name',
    'Billing Provider',
    'Billing Region',
    'Far Site Hub',
    'Name Discrepancy',
    'Status Conflict',
  ];
  const data = rows.map((r) => [
    r.id,
    r.ticketNumber,
    r.siteId,
    r.subCode,
    r.siteName,
    r.regional,
    r.incidentType,
    r.status,
    r.rfoCategory,
    r.rfoDetail,
    r.lastOnline,
    r.closedAt ?? '',
    r.mttrHours !== null && r.mttrHours !== undefined ? r.mttrHours : '',
    r.isDuplicateLog ? 'TRUE' : 'FALSE',
    r.isMatchedInBilling || r.isRegionFallbackMapped ? 'YES' : 'NO',
    r.primaryBilling?.no ?? '',
    r.primaryBilling?.siteName ?? '',
    r.primaryBilling?.provider ?? '',
    r.resolvedCnopRegion === 'Unmatched' ? '' : r.resolvedCnopRegion,
    r.primaryBilling?.farSiteHub ?? '',
    r.hasNameDiscrepancy ? 'YES' : 'NO',
    r.hasConflictingTicketStatus ? 'YES' : 'NO',
  ]);
  downloadCsv(filename, headers, data);
}

export function exportInventoryCsv(rows: EnrichedBillingSite[], filename = 'cnop_billing_inventory_enriched.csv') {
  const headers = [
    'No',
    'CNOP Category',
    'Provider',
    'Region',
    'Site ID',
    'Site Name',
    'Far Site ID',
    'Far Site Hub',
    'Aktivasi Date',
    'DL (Mbps)',
    'UL (Mbps)',
    'Agg (Mbps)',
    'Satelit',
    'Service',
    'Remark',
    'No. Surat Order',
    'Incident Log Count',
    'Unique Tickets',
    'Open Incidents',
    'Duplicate Site ID',
    'Blank Site ID',
    'Region Whitespace Fixed',
  ];
  const data = rows.map((r) => [
    r.no,
    r.cnopCategory,
    r.provider,
    r.region,
    r.siteId,
    r.siteName,
    r.farSiteId,
    r.farSiteHub,
    r.activationDate ?? '',
    r.dlMbps ?? '',
    r.ulMbps ?? '',
    r.aggMbps ?? '',
    r.satellite ?? '',
    r.service ?? '',
    r.remark ?? '',
    r.orderNumber ?? '',
    r.incidentCount,
    r.uniqueTicketCount,
    r.openIncidentCount,
    r.isDuplicateSiteId ? 'YES' : 'NO',
    r.isBlankSiteId ? 'YES' : 'NO',
    r.hasRegionWhitespace ? 'YES' : 'NO',
  ]);
  downloadCsv(filename, headers, data);
}

export function exportAuditCsv() {
  const headers = ['Finding Type', 'Severity', 'Site ID', 'Ticket / Row Ref', 'Observed Value', 'Notes'];
  const rows: unknown[][] = [];

  for (const u of DATASET.unmatchedSites) {
    rows.push([
      'Unmatched Incident Site',
      'High',
      u.siteId,
      u.incidents.map((i) => i.ticketNumber).join('; '),
      u.ticketSiteNames.join(' / '),
      `${u.totalLogs} incident log(s) missing from CNOP billing inventory.`,
    ]);
  }

  for (const grp of DATASET.duplicateTicketGroups) {
    rows.push([
      grp.hasStatusConflict ? 'Conflicting Duplicate Ticket' : 'Duplicate Ticket Log',
      grp.hasStatusConflict ? 'High' : 'Medium',
      grp.siteId,
      grp.ticketNumber,
      grp.rows.map((r) => `#${r.id}:${r.status}`).join(' | '),
      grp.hasStatusConflict
        ? 'Same ticket number holds both OPEN and CLOSED entries.'
        : `${grp.rows.length} rows recorded for the same ticket number.`,
    ]);
  }

  for (const nb of DATASET.noBillingParadoxLogs) {
    rows.push([
      'NOBILLING_DOWN vs Inventory Match',
      'Medium',
      nb.siteId,
      `${nb.ticketNumber} (Log #${nb.id})`,
      `Billing Row #${nb.primaryBilling?.no}`,
      'Tagged NOBILLING_DOWN in tickets but present in CNOP billing inventory.',
    ]);
  }

  for (const d of DATASET.nameDiscrepancies) {
    rows.push([
      'Site Name Discrepancy',
      'Low',
      d.siteId,
      d.ticketSiteNames.join(' / '),
      d.billingSiteName ?? '',
      'Ticket site name differs from CNOP billing site name.',
    ]);
  }

  for (const b of DATASET.blankSiteIdRows) {
    rows.push([
      'Blank Billing Site ID',
      'Medium',
      '',
      `Inventory Row #${b.no}`,
      b.siteName,
      `Missing Site ID (${b.provider} · ${b.region}).`,
    ]);
  }

  for (const g of DATASET.duplicateBillingGroups) {
    rows.push([
      'Duplicate Billing Site ID',
      'Medium',
      g.siteId,
      g.rows.map((r) => `Row #${r.no}`).join(', '),
      g.rows.map((r) => r.provider).join(' / '),
      'Same Site ID appears multiple times in CNOP billing inventory.',
    ]);
  }

  for (const w of DATASET.whitespaceRegionRows) {
    rows.push([
      'Region Whitespace Hygiene',
      'Low',
      w.siteId,
      `Inventory Row #${w.no}`,
      `"${w.regionRaw}" -> "${w.region}"`,
      'Trailing whitespace normalized during cross-reference.',
    ]);
  }

  downloadCsv('cnop_reconciliation_audit.csv', headers, rows);
}

export const RFO_CATEGORIES = [
  'Monitoring/Auto-UP',
  'Power',
  'No Action',
  'PIC/Akses Lokasi',
  'Perangkat/Config',
  'Cuaca/Sinyal',
];

export const INCIDENT_TYPES = ['DOWN', 'PACKETLOSS_QUALITY'];

export const REGIONALS = ['REGTSEL7', 'REGTSEL8', 'REGTSEL9', 'REGTSEL11'];
