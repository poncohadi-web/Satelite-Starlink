export type IncidentStatus = 'OPEN' | 'CLOSED';

export type IncidentType = 'DOWN' | 'PACKETLOSS_QUALITY';

export type RfoCategory =
  | 'Monitoring/Auto-UP'
  | 'Power'
  | 'No Action'
  | 'PIC/Akses Lokasi'
  | 'Perangkat/Config'
  | 'Cuaca/Sinyal';

export interface IncidentRecord {
  id: number;
  ticketNumber: string;
  siteId: string;
  subCode: string;
  siteName: string;
  regional: string;
  incidentType: IncidentType;
  status: IncidentStatus;
  rfoCategory: RfoCategory;
  rfoDetail: string;
  lastOnline: string;
  closedAt?: string;
  mttrHours?: number | null;
  isDuplicateLog: boolean;
}

export interface TicketClosureOverride {
  status: IncidentStatus;
  closedAt: string;
  mttrHours: number | null;
}

export interface BillingSiteRecord {
  no: number;
  cnopCategory: string;
  provider: string;
  regionRaw: string;
  region: string;
  hasRegionWhitespace: boolean;
  siteId: string;
  siteName: string;
  farSiteId: string;
  farSiteName: string;
  farSiteHub: string;
  activationDate?: string;
  dlMbps?: number;
  ulMbps?: number;
  aggMbps?: number;
  satellite?: string;
  service?: string;
  remark?: string;
  orderNumber?: string;
}

export interface CrossReferencedIncident extends IncidentRecord {
  isMatchedInBilling: boolean;
  isRegionFallbackMapped: boolean;
  resolvedCnopRegion: string;
  billingMatches: BillingSiteRecord[];
  primaryBilling: BillingSiteRecord | null;
  hasNameDiscrepancy: boolean;
  hasConflictingTicketStatus: boolean;
  isNoBillingParadox: boolean;
  duplicateGroupCount: number;
}

export interface EnrichedBillingSite extends BillingSiteRecord {
  incidentCount: number;
  openIncidentCount: number;
  uniqueTicketCount: number;
  isDuplicateSiteId: boolean;
  isBlankSiteId: boolean;
  incidents: IncidentRecord[];
}

export interface SiteAuditSummary {
  siteId: string;
  ticketSiteNames: string[];
  billingSiteName: string | null;
  billingRegion: string | null;
  billingProvider: string | null;
  billingHub: string | null;
  ticketRegionals: string[];
  totalLogs: number;
  uniqueTickets: number;
  openLogs: number;
  closedLogs: number;
  duplicateLogs: number;
  isMatched: boolean;
  isRegionFallbackMapped: boolean;
  resolvedCnopRegion: string;
  hasNameDiscrepancy: boolean;
  rfoBreakdown: Record<string, number>;
  incidentTypes: string[];
  incidents: IncidentRecord[];
}

export type NavSection = 'overview' | 'incidents' | 'inventory' | 'upload';

export interface UploadMeta {
  ticketsFile?: string;
  ticketsUpdatedAt?: string;
  ticketsCount?: number;
  billingFile?: string;
  billingUpdatedAt?: string;
  billingCount?: number;
}

export interface IncidentFilterState {
  search: string;
  status: 'ALL' | IncidentStatus;
  rfoCategory: string;
  incidentType: string;
  regional: string;
  cnopRegion: string;
  matchStatus: 'ALL' | 'MATCHED' | 'UNMATCHED';
  duplicateMode: 'ALL' | 'PRIMARY' | 'DUPLICATES';
  siteId: string;
}
