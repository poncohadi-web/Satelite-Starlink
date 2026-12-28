import * as XLSX from 'xlsx';
import type {
  BillingSiteRecord,
  IncidentRecord,
  IncidentStatus,
  IncidentType,
  RfoCategory,
} from '../types';
import { computeMttrHours, formatTimestampLocal } from './analytics';

export type ImportTargetType = 'tickets' | 'billing';
export type ImportMode = 'merge' | 'replace';

export interface ParsedWorkbookInfo {
  fileName: string;
  sheetNames: string[];
  workbook: XLSX.WorkBook;
}

export interface ParsedSheetResult<T> {
  targetType: ImportTargetType;
  detectedType: ImportTargetType;
  sheetName: string;
  headers: string[];
  matchedColumns: Array<{ field: string; header: string }>;
  rows: T[];
  skippedRows: number;
  warnings: string[];
}

function normalizeHeader(h: string): string {
  return String(h ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findHeaderIndex(headers: string[], aliases: string[]): number {
  const normHeaders = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const normAlias = normalizeHeader(alias);
    const exact = normHeaders.indexOf(normAlias);
    if (exact !== -1) return exact;
  }
  for (const alias of aliases) {
    const normAlias = normalizeHeader(alias);
    if (normAlias.length < 4) continue;
    const partial = normHeaders.findIndex(
      (h) => h.length > 0 && h.includes(normAlias)
    );
    if (partial !== -1) return partial;
  }
  return -1;
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return formatTimestampLocal(val);
  }
  return String(val).trim();
}

function cellToTimestamp(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return formatTimestampLocal(val);
  }
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed) {
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${parsed.y}-${pad(parsed.m)}-${pad(parsed.d)} ${pad(parsed.H)}:${pad(
        parsed.M
      )}:${pad(Math.floor(parsed.S))}`;
    }
  }
  return String(val).trim();
}

function cellToNumberOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 100) / 100 : null;
  }
  const cleaned = String(val)
    .replace(/jam/gi, '')
    .replace(/,/g, '.')
    .trim();
  if (!cleaned || cleaned === '-') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : null;
}

function normalizeIncidentType(raw: string): IncidentType {
  const upper = raw.toUpperCase();
  if (upper.includes('PACKETLOSS') || upper.includes('PACKET') || upper.includes('QUALITY')) {
    return 'PACKETLOSS_QUALITY';
  }
  return 'DOWN';
}

function normalizeStatus(raw: string): IncidentStatus {
  const upper = raw.toUpperCase().trim();
  if (upper.includes('OPEN') || upper.includes('AKTIF') || upper.includes('ACTIVE')) {
    return 'OPEN';
  }
  return 'CLOSED';
}

const VALID_RFO: RfoCategory[] = [
  'Monitoring/Auto-UP',
  'Power',
  'No Action',
  'PIC/Akses Lokasi',
  'Perangkat/Config',
  'Cuaca/Sinyal',
];

function normalizeRfoCategory(raw: string, detail: string): RfoCategory {
  const trimmed = raw.trim();
  const exact = VALID_RFO.find((c) => c.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact;

  const hay = `${trimmed} ${detail}`.toLowerCase();
  if (hay.includes('power') || hay.includes('listrik') || hay.includes('padam') || hay.includes('pln')) {
    return 'Power';
  }
  if (hay.includes('cuaca') || hay.includes('hujan') || hay.includes('sinyal') || hay.includes('signal')) {
    return 'Cuaca/Sinyal';
  }
  if (hay.includes('reboot') || hay.includes('replace') || hay.includes('modul') || hay.includes('perangkat') || hay.includes('config') || hay.includes('zte')) {
    return 'Perangkat/Config';
  }
  if (hay.includes('pic') || hay.includes('visit') || hay.includes('akses') || hay.includes('zona') || hay.includes('hubungi')) {
    return 'PIC/Akses Lokasi';
  }
  if (hay.includes('no action') || hay.includes('belum ada')) {
    return 'No Action';
  }
  return 'Monitoring/Auto-UP';
}

export async function readSpreadsheetFile(file: File): Promise<ParsedWorkbookInfo> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  return {
    fileName: file.name,
    sheetNames: workbook.SheetNames,
    workbook,
  };
}

export function getSheetRawTable(workbook: XLSX.WorkBook, sheetName: string): {
  headers: string[];
  body: unknown[][];
} {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return { headers: [], body: [] };
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  if (matrix.length === 0) return { headers: [], body: [] };
  const headerIdx = matrix.findIndex((row) =>
    row.some((cell) => String(cell ?? '').trim() !== '')
  );
  if (headerIdx === -1) return { headers: [], body: [] };
  const headers = matrix[headerIdx].map((h) => String(h ?? '').trim());
  const body = matrix.slice(headerIdx + 1);
  return { headers, body };
}

export function detectSheetTargetType(headers: string[]): ImportTargetType {
  const ticketScore = [
    findHeaderIndex(headers, ['ticket number', 'nomor tiket', 'no tiket', 'inc', 'tiket']),
    findHeaderIndex(headers, ['status', 'status tiket']),
    findHeaderIndex(headers, ['rfo', 'rfo detail', 'rfo category', 'penyebab', 'update terakhir']),
    findHeaderIndex(headers, ['waktu close', 'mttr', 'durasi mttr', 'incident type', 'jenis gangguan']),
  ].filter((i) => i !== -1).length;

  const billingScore = [
    findHeaderIndex(headers, ['provider', 'mitra']),
    findHeaderIndex(headers, ['far site hub', 'far end hub', 'hub', 'far site']),
    findHeaderIndex(headers, ['cnop category', 'kategori cnop', 'region cnop']),
  ].filter((i) => i !== -1).length;

  return billingScore > ticketScore ? 'billing' : 'tickets';
}

export function parseTicketsSheet(
  workbook: XLSX.WorkBook,
  sheetName: string
): ParsedSheetResult<IncidentRecord> {
  const { headers, body } = getSheetRawTable(workbook, sheetName);
  const detectedType = detectSheetTargetType(headers);
  const warnings: string[] = [];

  const idxId = findHeaderIndex(headers, ['id', 'no']);
  const idxTicket = findHeaderIndex(headers, ['ticket number', 'nomor tiket', 'no tiket', 'ticket', 'tiket', 'inc']);
  const idxSiteId = findHeaderIndex(headers, ['site id', 'siteid', 'id site']);
  const idxSubCode = findHeaderIndex(headers, ['sub code', 'subcode', 'kode sub']);
  const idxSiteName = findHeaderIndex(headers, ['ticket site name', 'nama site', 'site name', 'nama']);
  const idxRegional = findHeaderIndex(headers, ['ticket regional', 'regional tsel', 'regional', 'reg']);
  const idxType = findHeaderIndex(headers, ['incident type', 'jenis gangguan', 'jenis', 'type']);
  const idxStatus = findHeaderIndex(headers, ['status', 'status tiket']);
  const idxRfoCat = findHeaderIndex(headers, ['rfo category', 'klasifikasi penyebab', 'kategori rfo', 'penyebab']);
  const idxRfoDetail = findHeaderIndex(headers, ['rfo detail', 'update terakhir', 'rfo update', 'rfo', 'detail', 'keterangan']);
  const idxLastOnline = findHeaderIndex(headers, ['last online', 'waktu mulai', 'start time', 'waktu gangguan']);
  const idxClosedAt = findHeaderIndex(headers, ['waktu close', 'close time', 'closed at', 'tgl close', 'waktu tutup']);
  const idxMttr = findHeaderIndex(headers, ['durasi mttr', 'mttr jam', 'mttr hours', 'mttr']);

  const matchedColumns: Array<{ field: string; header: string }> = [];
  const track = (field: string, idx: number) => {
    if (idx !== -1) matchedColumns.push({ field, header: headers[idx] });
  };
  track('Nomor Tiket', idxTicket);
  track('Site ID', idxSiteId);
  track('Nama Site', idxSiteName);
  track('Regional TSEL', idxRegional);
  track('Jenis Gangguan', idxType);
  track('Status', idxStatus);
  track('Klasifikasi RFO', idxRfoCat);
  track('RFO / Update', idxRfoDetail);
  track('Last Online', idxLastOnline);
  track('Waktu Close (Tgl & Jam)', idxClosedAt);
  track('Durasi MTTR (Jam)', idxMttr);

  if (idxTicket === -1) {
    warnings.push('Kolom Nomor Tiket tidak ditemukan. Pastikan header seperti "Ticket Number" atau "Nomor Tiket" tersedia.');
  }
  if (idxSiteId === -1) {
    warnings.push('Kolom Site ID tidak ditemukan. Pastikan header "Site ID" tersedia.');
  }

  const rows: IncidentRecord[] = [];
  let skippedRows = 0;

  body.forEach((rawRow, i) => {
    const ticketNumber = idxTicket !== -1 ? cellToString(rawRow[idxTicket]) : '';
    const siteId = idxSiteId !== -1 ? cellToString(rawRow[idxSiteId]).toUpperCase() : '';
    if (!ticketNumber && !siteId) {
      skippedRows += 1;
      return;
    }

    const parsedId = idxId !== -1 ? Number(cellToString(rawRow[idxId])) : NaN;
    const status = idxStatus !== -1 ? normalizeStatus(cellToString(rawRow[idxStatus])) : 'CLOSED';
    const rfoDetail = idxRfoDetail !== -1 ? cellToString(rawRow[idxRfoDetail]) : '';
    const rfoCatRaw = idxRfoCat !== -1 ? cellToString(rawRow[idxRfoCat]) : '';
    const lastOnline = idxLastOnline !== -1 ? cellToTimestamp(rawRow[idxLastOnline]) : '';
    const closedAt = idxClosedAt !== -1 ? cellToTimestamp(rawRow[idxClosedAt]) : '';
    let mttrHours = idxMttr !== -1 ? cellToNumberOrNull(rawRow[idxMttr]) : null;
    if (mttrHours === null && lastOnline && closedAt) {
      mttrHours = computeMttrHours(lastOnline, closedAt);
    }

    rows.push({
      id: Number.isFinite(parsedId) && parsedId > 0 ? Math.floor(parsedId) : i + 1,
      ticketNumber: ticketNumber || `TICKET-${i + 1}`,
      siteId,
      subCode: idxSubCode !== -1 ? cellToString(rawRow[idxSubCode]) : '',
      siteName: idxSiteName !== -1 ? cellToString(rawRow[idxSiteName]) : '',
      regional: idxRegional !== -1 ? cellToString(rawRow[idxRegional]).toUpperCase() : '',
      incidentType: idxType !== -1 ? normalizeIncidentType(cellToString(rawRow[idxType])) : 'DOWN',
      status,
      rfoCategory: normalizeRfoCategory(rfoCatRaw, rfoDetail),
      rfoDetail,
      lastOnline,
      closedAt: closedAt || undefined,
      mttrHours,
      isDuplicateLog: false,
    });
  });

  if (rows.length > 0 && idxType !== -1) {
    warnings.push('Jenis gangguan otomatis diseragamkan menjadi DOWN atau PACKETLOSS_QUALITY.');
  }

  return {
    targetType: 'tickets',
    detectedType,
    sheetName,
    headers,
    matchedColumns,
    rows,
    skippedRows,
    warnings,
  };
}

export function parseBillingSheet(
  workbook: XLSX.WorkBook,
  sheetName: string
): ParsedSheetResult<BillingSiteRecord> {
  const { headers, body } = getSheetRawTable(workbook, sheetName);
  const detectedType = detectSheetTargetType(headers);
  const warnings: string[] = [];

  const idxNo = findHeaderIndex(headers, ['no', 'nomor', 'id']);
  const idxCategory = findHeaderIndex(headers, ['cnop category', 'kategori cnop', 'kategori', 'category']);
  const idxProvider = findHeaderIndex(headers, ['provider', 'mitra', 'vendor']);
  const idxRegion = findHeaderIndex(headers, ['region cnop', 'billing region', 'region', 'regional']);
  const idxSiteId = findHeaderIndex(headers, ['site id', 'siteid', 'id site']);
  const idxSiteName = findHeaderIndex(headers, ['site name', 'nama site', 'nama']);
  const idxFarSiteId = findHeaderIndex(headers, ['far site id', 'far id']);
  const idxFarSiteName = findHeaderIndex(headers, ['far site name', 'far name']);
  const idxHub = findHeaderIndex(headers, ['far end hub', 'far site hub', 'controller', 'hub', 'gateway']);
  const idxActivation = findHeaderIndex(headers, ['aktivasi date', 'tanggal aktivasi', 'activation date', 'aktivasi']);
  const idxDl = findHeaderIndex(headers, ['dl mbps', 'dl/mbps', 'dl/ mbps', 'download', 'dl']);
  const idxUl = findHeaderIndex(headers, ['ul mbps', 'ul/mbps', 'ul/ mbps', 'upload', 'ul']);
  const idxAgg = findHeaderIndex(headers, ['agg mbps', 'agg (mbps)', 'agg', 'total bandwidth']);
  const idxSatellite = findHeaderIndex(headers, ['satelit', 'satellite']);
  const idxService = findHeaderIndex(headers, ['service', 'layanan']);
  const idxRemark = findHeaderIndex(headers, ['remark', 'keterangan', 'catatan']);
  const idxOrder = findHeaderIndex(headers, ['no surat order', 'surat order', 'order number', 'no order']);

  const matchedColumns: Array<{ field: string; header: string }> = [];
  const track = (field: string, idx: number) => {
    if (idx !== -1) matchedColumns.push({ field, header: headers[idx] });
  };
  track('No', idxNo);
  track('Provider', idxProvider);
  track('Region CNOP', idxRegion);
  track('Site ID', idxSiteId);
  track('Nama Site', idxSiteName);
  track('Far End Hub', idxHub);
  track('Aktivasi Date', idxActivation);
  track('DL (Mbps)', idxDl);
  track('UL (Mbps)', idxUl);
  track('Agg (Mbps)', idxAgg);
  track('Satelit', idxSatellite);
  track('Service', idxService);
  track('Remark', idxRemark);
  track('No. Surat Order', idxOrder);

  if (idxSiteId === -1 && idxSiteName === -1) {
    warnings.push('Kolom Site ID maupun Nama Site tidak ditemukan.');
  }

  const rows: BillingSiteRecord[] = [];
  let skippedRows = 0;

  body.forEach((rawRow, i) => {
    const siteId = idxSiteId !== -1 ? cellToString(rawRow[idxSiteId]).toUpperCase() : '';
    const siteName = idxSiteName !== -1 ? cellToString(rawRow[idxSiteName]) : '';
    if (!siteId && !siteName) {
      skippedRows += 1;
      return;
    }

    const regionRaw = idxRegion !== -1 ? String(rawRow[idxRegion] ?? '') : '';
    const region = regionRaw.trim();
    const parsedNo = idxNo !== -1 ? Number(cellToString(rawRow[idxNo])) : NaN;
    const farSiteHub = idxHub !== -1 ? cellToString(rawRow[idxHub]) : '';
    const farSiteName = idxFarSiteName !== -1 ? cellToString(rawRow[idxFarSiteName]) : farSiteHub;
    const dlMbps = idxDl !== -1 ? cellToNumberOrNull(rawRow[idxDl]) : null;
    const ulMbps = idxUl !== -1 ? cellToNumberOrNull(rawRow[idxUl]) : null;
    const aggMbps = idxAgg !== -1 ? cellToNumberOrNull(rawRow[idxAgg]) : null;

    rows.push({
      no: Number.isFinite(parsedNo) && parsedNo > 0 ? Math.floor(parsedNo) : i + 1,
      cnopCategory: idxCategory !== -1 ? cellToString(rawRow[idxCategory]) || 'Satellite' : 'Satellite',
      provider: idxProvider !== -1 ? cellToString(rawRow[idxProvider]) : '',
      regionRaw,
      region,
      hasRegionWhitespace: regionRaw !== region,
      siteId,
      siteName,
      farSiteId: idxFarSiteId !== -1 ? cellToString(rawRow[idxFarSiteId]) : '',
      farSiteName,
      farSiteHub,
      ...(idxActivation !== -1 ? { activationDate: cellToString(rawRow[idxActivation]) } : {}),
      ...(dlMbps !== null ? { dlMbps } : {}),
      ...(ulMbps !== null ? { ulMbps } : {}),
      ...(aggMbps !== null ? { aggMbps } : {}),
      ...(idxSatellite !== -1 ? { satellite: cellToString(rawRow[idxSatellite]) } : {}),
      ...(idxService !== -1 ? { service: cellToString(rawRow[idxService]) } : {}),
      ...(idxRemark !== -1 ? { remark: cellToString(rawRow[idxRemark]) } : {}),
      ...(idxOrder !== -1 ? { orderNumber: cellToString(rawRow[idxOrder]) } : {}),
    });
  });

  return {
    targetType: 'billing',
    detectedType,
    sheetName,
    headers,
    matchedColumns,
    rows,
    skippedRows,
    warnings,
  };
}

export function downloadTicketsTemplateXlsx(incidents: IncidentRecord[]) {
  const data = incidents.map((r) => ({
    ID: r.id,
    'Nomor Tiket': r.ticketNumber,
    'Site ID': r.siteId,
    'Sub Code': r.subCode,
    'Nama Site': r.siteName,
    'Regional TSEL': r.regional,
    'Jenis Gangguan': r.incidentType,
    Status: r.status,
    'Klasifikasi Penyebab': r.rfoCategory,
    'RFO / Update Terakhir': r.rfoDetail,
    'Last Online': r.lastOnline,
    'Waktu Close (Tgl & Jam)': r.closedAt ?? '',
    'Durasi MTTR (Jam)': r.mttrHours ?? '',
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data Tiket');
  XLSX.writeFile(wb, 'template_tiket_starlink.xlsx');
}

export function downloadBillingTemplateXlsx(sites: BillingSiteRecord[]) {
  const data = sites.map((s) => ({
    No: s.no,
    'CNOP Category': s.cnopCategory,
    Provider: s.provider,
    'Region CNOP': s.region,
    'Site ID': s.siteId,
    'Nama Site': s.siteName,
    'Far Site ID': s.farSiteId,
    'Far Site Name': s.farSiteName,
    'Far End Hub': s.farSiteHub,
    'Aktivasi Date': s.activationDate ?? '',
    'DL (Mbps)': s.dlMbps ?? '',
    'UL (Mbps)': s.ulMbps ?? '',
    'Agg (Mbps)': s.aggMbps ?? '',
    Satelit: s.satellite ?? '',
    Service: s.service ?? '',
    Remark: s.remark ?? '',
    'No. Surat Order': s.orderNumber ?? '',
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Master Site');
  XLSX.writeFile(wb, 'template_master_site_starlink.xlsx');
}
