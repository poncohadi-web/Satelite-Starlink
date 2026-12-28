import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  Moon,
  RotateCcw,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import {
  buildCrossReferenceData,
  computeMttrHours,
  exportIncidentsCsv,
  formatTimestampLocal,
} from './data/analytics';
import { OverviewView } from './components/OverviewView';
import { IncidentsView } from './components/IncidentsView';
import { InventoryView } from './components/InventoryView';
import { UploadExcelView } from './components/UploadExcelView';
import { DetailDrawer, type DrawerSelection } from './components/DetailDrawer';
import type {
  BillingSiteRecord,
  IncidentFilterState,
  IncidentRecord,
  NavSection,
  TicketClosureOverride,
  UploadMeta,
} from './types';
import type { ImportMode } from './data/excelImport';

const STORAGE_KEY = 'starlink_ticket_closures_v1';
const CUSTOM_INCIDENTS_KEY = 'starlink_custom_incidents_v1';
const CUSTOM_BILLING_KEY = 'starlink_custom_billing_v1';
const UPLOAD_META_KEY = 'starlink_upload_meta_v1';
const THEME_STORAGE_KEY = 'starlink_theme_v1';

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadTicketOverrides(): Record<number, TicketClosureOverride> {
  const parsed = loadJsonStorage<unknown>(STORAGE_KEY, {});
  return parsed && typeof parsed === 'object'
    ? (parsed as Record<number, TicketClosureOverride>)
    : {};
}

const DEFAULT_FILTERS: IncidentFilterState = {
  search: '',
  status: 'ALL',
  rfoCategory: 'ALL',
  incidentType: 'ALL',
  regional: 'ALL',
  cnopRegion: 'ALL',
  matchStatus: 'ALL',
  duplicateMode: 'ALL',
  siteId: '',
};

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Ringkasan Layanan',
  incidents: 'Daftar Tiket Gangguan',
  inventory: 'Master Data Site',
  upload: 'Upload Data Excel',
};

interface CloseToast {
  id: number;
  ticketNumber: string;
  closedAt: string;
  mttrHours: number | null;
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [deduplicatedOnly, setDeduplicatedOnly] = useState(false);
  const [incidentFilters, setIncidentFilters] = useState<IncidentFilterState>(DEFAULT_FILTERS);
  const [drawerSelection, setDrawerSelection] = useState<DrawerSelection>(null);
  const [ticketOverrides, setTicketOverrides] = useState<Record<number, TicketClosureOverride>>(
    loadTicketOverrides
  );
  const [customIncidents, setCustomIncidents] = useState<IncidentRecord[] | null>(() => {
    const loaded = loadJsonStorage<IncidentRecord[] | null>(CUSTOM_INCIDENTS_KEY, null);
    return Array.isArray(loaded) ? loaded : null;
  });
  const [customBillingSites, setCustomBillingSites] = useState<BillingSiteRecord[] | null>(() => {
    const loaded = loadJsonStorage<BillingSiteRecord[] | null>(CUSTOM_BILLING_KEY, null);
    return Array.isArray(loaded) ? loaded : null;
  });
  const [uploadMeta, setUploadMeta] = useState<UploadMeta>(() =>
    loadJsonStorage<UploadMeta>(UPLOAD_META_KEY, {})
  );
  const [closeToast, setCloseToast] = useState<CloseToast | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  const dataset = useMemo(
    () => buildCrossReferenceData(ticketOverrides, customIncidents, customBillingSites),
    [ticketOverrides, customIncidents, customBillingSites]
  );

  const hasCustomData = Boolean(customIncidents || customBillingSites || Object.keys(ticketOverrides).length > 0);

  const overrideIds = useMemo(
    () => new Set(Object.keys(ticketOverrides).map(Number)),
    [ticketOverrides]
  );

  const navItems: Array<{
    id: NavSection;
    label: string;
    count?: number;
    icon: typeof LayoutDashboard;
  }> = useMemo(
    () => [
      { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
      {
        id: 'incidents',
        label: 'Daftar Tiket',
        count: dataset.enrichedIncidents.length,
        icon: FileSpreadsheet,
      },
      {
        id: 'inventory',
        label: 'Master Site',
        count: dataset.enrichedBillingSites.length,
        icon: Database,
      },
      {
        id: 'upload',
        label: 'Upload Excel',
        icon: Upload,
      },
    ],
    [dataset]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ticketOverrides));
    } catch {
      // ignore storage errors
    }
  }, [ticketOverrides]);

  useEffect(() => {
    try {
      if (customIncidents) {
        window.localStorage.setItem(CUSTOM_INCIDENTS_KEY, JSON.stringify(customIncidents));
      } else {
        window.localStorage.removeItem(CUSTOM_INCIDENTS_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [customIncidents]);

  useEffect(() => {
    try {
      if (customBillingSites) {
        window.localStorage.setItem(CUSTOM_BILLING_KEY, JSON.stringify(customBillingSites));
      } else {
        window.localStorage.removeItem(CUSTOM_BILLING_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [customBillingSites]);

  useEffect(() => {
    try {
      window.localStorage.setItem(UPLOAD_META_KEY, JSON.stringify(uploadMeta));
    } catch {
      // ignore storage errors
    }
  }, [uploadMeta]);

  const handleImportTickets = (
    incoming: IncidentRecord[],
    mode: ImportMode,
    fileName: string
  ) => {
    const nowLabel = formatTimestampLocal(new Date());
    if (mode === 'replace') {
      const normalized = incoming.map((row, idx) => ({ ...row, id: idx + 1 }));
      setCustomIncidents(normalized);
      setTicketOverrides({});
      setUploadMeta((prev) => ({
        ...prev,
        ticketsFile: fileName,
        ticketsUpdatedAt: nowLabel,
        ticketsCount: normalized.length,
      }));
      return;
    }

    // Merge / upsert by ticketNumber
    const current: IncidentRecord[] = dataset.enrichedIncidents.map((r) => ({
      id: r.id,
      ticketNumber: r.ticketNumber,
      siteId: r.siteId,
      subCode: r.subCode,
      siteName: r.siteName,
      regional: r.regional,
      incidentType: r.incidentType,
      status: r.status,
      rfoCategory: r.rfoCategory,
      rfoDetail: r.rfoDetail,
      lastOnline: r.lastOnline,
      closedAt: r.closedAt,
      mttrHours: r.mttrHours,
      isDuplicateLog: false,
    }));

    const byTicket = new Map<string, number>();
    current.forEach((r, idx) => byTicket.set(r.ticketNumber.toUpperCase(), idx));
    let nextId = current.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    const clearedIds = new Set<number>();

    for (const row of incoming) {
      const key = row.ticketNumber.toUpperCase();
      const existingIdx = byTicket.get(key);
      if (existingIdx !== undefined) {
        const existingId = current[existingIdx].id;
        current[existingIdx] = { ...row, id: existingId };
        clearedIds.add(existingId);
      } else {
        const newRow = { ...row, id: nextId++ };
        current.push(newRow);
        byTicket.set(key, current.length - 1);
      }
    }

    setCustomIncidents(current);
    if (clearedIds.size > 0) {
      setTicketOverrides((prev) => {
        const next = { ...prev };
        for (const id of clearedIds) delete next[id];
        return next;
      });
    }
    setUploadMeta((prev) => ({
      ...prev,
      ticketsFile: fileName,
      ticketsUpdatedAt: nowLabel,
      ticketsCount: current.length,
    }));
  };

  const handleImportBilling = (
    incoming: BillingSiteRecord[],
    mode: ImportMode,
    fileName: string
  ) => {
    const nowLabel = formatTimestampLocal(new Date());
    if (mode === 'replace') {
      const normalized = incoming.map((row, idx) => ({ ...row, no: idx + 1 }));
      setCustomBillingSites(normalized);
      setUploadMeta((prev) => ({
        ...prev,
        billingFile: fileName,
        billingUpdatedAt: nowLabel,
        billingCount: normalized.length,
      }));
      return;
    }

    const current: BillingSiteRecord[] = dataset.enrichedBillingSites.map((s) => ({
      no: s.no,
      cnopCategory: s.cnopCategory,
      provider: s.provider,
      regionRaw: s.regionRaw,
      region: s.region,
      hasRegionWhitespace: s.hasRegionWhitespace,
      siteId: s.siteId,
      siteName: s.siteName,
      farSiteId: s.farSiteId,
      farSiteName: s.farSiteName,
      farSiteHub: s.farSiteHub,
      activationDate: s.activationDate,
      dlMbps: s.dlMbps,
      ulMbps: s.ulMbps,
      aggMbps: s.aggMbps,
      satellite: s.satellite,
      service: s.service,
      remark: s.remark,
      orderNumber: s.orderNumber,
    }));
    const bySite = new Map<string, number>();
    current.forEach((s, idx) => {
      if (s.siteId) bySite.set(s.siteId.toUpperCase(), idx);
    });
    let nextNo = current.reduce((m, s) => Math.max(m, s.no), 0) + 1;

    for (const row of incoming) {
      const key = row.siteId.toUpperCase();
      const existingIdx = key ? bySite.get(key) : undefined;
      if (existingIdx !== undefined) {
        current[existingIdx] = { ...row, no: current[existingIdx].no };
      } else {
        const newRow = { ...row, no: nextNo++ };
        current.push(newRow);
        if (key) bySite.set(key, current.length - 1);
      }
    }

    setCustomBillingSites(current);
    setUploadMeta((prev) => ({
      ...prev,
      billingFile: fileName,
      billingUpdatedAt: nowLabel,
      billingCount: current.length,
    }));
  };

  const handleResetDatabase = () => {
    setCustomIncidents(null);
    setCustomBillingSites(null);
    setTicketOverrides({});
    setUploadMeta({});
    setIncidentFilters(DEFAULT_FILTERS);
    setDrawerSelection(null);
  };

  useEffect(() => {
    if (!closeToast) return;
    const timer = window.setTimeout(() => setCloseToast(null), 6500);
    return () => window.clearTimeout(timer);
  }, [closeToast]);

  const handleCloseTicket = (id: number) => {
    const ticket = dataset.enrichedIncidents.find((i) => i.id === id);
    if (!ticket || ticket.status === 'CLOSED') return;
    const closedAt = formatTimestampLocal(new Date());
    const mttrHours = computeMttrHours(ticket.lastOnline, closedAt);
    setTicketOverrides((prev) => ({
      ...prev,
      [id]: { status: 'CLOSED', closedAt, mttrHours },
    }));
    setCloseToast({
      id,
      ticketNumber: ticket.ticketNumber,
      closedAt,
      mttrHours,
    });
  };

  const handleReopenTicket = (id: number) => {
    setTicketOverrides((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (closeToast?.id === id) setCloseToast(null);
  };

  const handleUpdateTicketMeta = (
    id: number,
    closedAt: string,
    mttrHours: number | null
  ) => {
    setTicketOverrides((prev) => ({
      ...prev,
      [id]: { status: 'CLOSED', closedAt, mttrHours },
    }));
  };

  const handleUpdateFilters = (partial: Partial<IncidentFilterState>) => {
    setIncidentFilters((prev) => ({ ...prev, ...partial }));
  };

  const handleNavigateIncidents = (partial: Partial<IncidentFilterState>) => {
    setIncidentFilters({ ...DEFAULT_FILTERS, ...partial });
    setActiveSection('incidents');
    setMobileMenuOpen(false);
  };

  const handleSelectNav = (section: NavSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
  };

  return (
    <div className="relative min-h-screen bg-slate-900 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Offscreen SVG filter for crisp white contour outline on transparent logo */}
      <svg className="pointer-events-none fixed h-0 w-0 overflow-hidden" aria-hidden="true">
        <defs>
          <filter
            id="logo-white-outline"
            x="-10%"
            y="-20%"
            width="120%"
            height="140%"
            colorInterpolationFilters="sRGB"
          >
            <feMorphology in="SourceAlpha" result="DILATED" operator="dilate" radius="1.4" />
            <feFlood floodColor="#ffffff" floodOpacity="1" result="WHITE" />
            <feComposite in="WHITE" in2="DILATED" operator="in" result="OUTLINE" />
            <feMerge>
              <feMergeNode in="OUTLINE" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
      </svg>

      {/* Full-bleed Starlink satellite background */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-gradient-to-b from-slate-900 via-sky-950 to-slate-100 dark:to-slate-950"
        aria-hidden="true"
      >
        <img
          src="/src/assets/images/starlink_satellite_backdrop_1797829297211.jpg"
          alt=""
          className="h-full w-full object-cover object-center opacity-90 dark:opacity-55"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-50/70 via-slate-50/72 to-slate-50/84 dark:from-slate-950/76 dark:via-slate-950/82 dark:to-slate-950/92" />
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 lg:z-20 border-r border-slate-700/60 bg-slate-900/90 text-slate-100 backdrop-blur-md">
        <div className="flex h-[76px] items-center px-5 border-b border-slate-700/60">
          <button
            type="button"
            onClick={() => handleSelectNav('overview')}
            className="flex items-center gap-2.5 text-left"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 64 64"
              width="36"
              height="36"
              className="shrink-0"
              aria-hidden="true"
            >
              <rect width="64" height="64" rx="16" fill="#E11D48" />
              <g transform="rotate(-45 32 32)">
                <rect x="27" y="24" width="10" height="16" rx="2" fill="#FFFFFF" />
                <rect x="6" y="26" width="18" height="12" rx="2" fill="#FDA4AF" />
                <rect x="40" y="26" width="18" height="12" rx="2" fill="#FDA4AF" />
                <line x1="15" y1="26" x2="15" y2="38" stroke="#E11D48" strokeWidth="1.5" />
                <line x1="49" y1="26" x2="49" y2="38" stroke="#E11D48" strokeWidth="1.5" />
                <circle cx="32" cy="44" r="2.5" fill="#FDE047" />
              </g>
            </svg>
            <span className="font-display text-sm font-bold leading-tight tracking-tight text-white whitespace-nowrap">
              Telkomsat Starlink
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isActive ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-700/60 px-5 py-4 text-xs text-slate-400 space-y-1 tabular-nums">
          <div className="font-medium text-slate-200">Ringkasan Data</div>
          <div>
            {dataset.reconciliationSummary.totalLogs} log tiket ·{' '}
            {dataset.reconciliationSummary.uniqueTickets} unik
          </div>
          <div className="flex items-center gap-2 font-medium">
            <span className="text-red-300">
              {dataset.reconciliationSummary.openLogCount} OPEN
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-emerald-300">
              {dataset.reconciliationSummary.closedLogCount} CLOSED
            </span>
          </div>
          <div>
            {dataset.reconciliationSummary.totalBillingRows} Master Site
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden bg-slate-950/50"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="flex w-64 flex-col bg-slate-900/95 text-slate-100 border-r border-slate-700/60 backdrop-blur-md shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center justify-between px-4 border-b border-slate-700/60">
              <div className="flex items-center gap-2.5">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 64 64"
                  width="34"
                  height="34"
                  className="shrink-0"
                  aria-hidden="true"
                >
                  <rect width="64" height="64" rx="16" fill="#E11D48" />
                  <g transform="rotate(-45 32 32)">
                    <rect x="27" y="24" width="10" height="16" rx="2" fill="#FFFFFF" />
                    <rect x="6" y="26" width="18" height="12" rx="2" fill="#FDA4AF" />
                    <rect x="40" y="26" width="18" height="12" rx="2" fill="#FDA4AF" />
                    <line x1="15" y1="26" x2="15" y2="38" stroke="#E11D48" strokeWidth="1.5" />
                    <line x1="49" y1="26" x2="49" y2="38" stroke="#E11D48" strokeWidth="1.5" />
                    <circle cx="32" cy="44" r="2.5" fill="#FDE047" />
                  </g>
                </svg>
                <span className="font-display text-sm font-bold tracking-tight text-white whitespace-nowrap">
                  Telkomsat Starlink
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Tutup menu navigasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && (
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          isActive ? 'text-blue-100' : 'text-slate-400'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="relative z-10 flex flex-1 flex-col lg:pl-60 min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-700/70 bg-white/84 dark:bg-slate-900/80 px-4 backdrop-blur-md sm:px-6 lg:px-8 transition-colors">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate whitespace-nowrap">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">Monitoring &amp; Master Site</span>
              <span className="text-slate-300 dark:text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {SECTION_TITLES[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
              aria-label={isDark ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
              title={isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            >
              {isDark ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600" />
              )}
              <span className="hidden md:inline">{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportIncidentsCsv(
                  dataset.enrichedIncidents,
                  'cnop_incidents_full_crossref.csv'
                )
              }
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600 sm:px-3.5"
            >
              <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span className="hidden sm:inline">Unduh CSV Lengkap</span>
              <span className="sm:hidden">CSV</span>
            </button>
            <div className="h-8 w-px bg-slate-200 dark:bg-slate-700 shrink-0" aria-hidden="true" />
            <div className="shrink-0 px-1 py-0.5">
              <img
                src="/assets/aistudio/Logo_Infranexia_transparent.png"
                alt="InfraNexia"
                className="h-9 sm:h-11 w-auto object-contain shrink-0 logo-white-outline"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewView
              dataset={dataset}
              deduplicatedOnly={deduplicatedOnly}
              isDark={isDark}
              onToggleDeduplicated={setDeduplicatedOnly}
              onNavigateIncidents={handleNavigateIncidents}
              onInspectSite={(siteId) => setDrawerSelection({ kind: 'site', siteId })}
            />
          )}

          {activeSection === 'incidents' && (
            <IncidentsView
              dataset={dataset}
              filters={incidentFilters}
              onUpdateFilters={handleUpdateFilters}
              onResetFilters={() => setIncidentFilters(DEFAULT_FILTERS)}
              onSelectIncident={(item) => setDrawerSelection({ kind: 'incident', item })}
              onCloseTicket={handleCloseTicket}
            />
          )}

          {activeSection === 'inventory' && (
            <InventoryView
              dataset={dataset}
              onSelectBilling={(item) => setDrawerSelection({ kind: 'billing', item })}
            />
          )}

          {activeSection === 'upload' && (
            <UploadExcelView
              dataset={dataset}
              uploadMeta={uploadMeta}
              hasCustomData={hasCustomData}
              onImportTickets={handleImportTickets}
              onImportBilling={handleImportBilling}
              onResetDatabase={handleResetDatabase}
              onNavigate={handleSelectNav}
            />
          )}
        </main>

        <footer className="border-t border-slate-200/80 dark:border-slate-700/70 bg-white/75 dark:bg-slate-900/75 backdrop-blur-md transition-colors">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 sm:px-6 lg:px-8">
            <span>Telkomsat Starlink · Monitoring &amp; Master Site</span>
            <span>
              Dibuat oleh <strong className="font-bold text-red-600 dark:text-red-400">Ponco Hadi M.</strong> · 2026
            </span>
          </div>
        </footer>
      </div>

      {/* Cross-Reference Slide-Over Drawer */}
      <DetailDrawer
        dataset={dataset}
        selection={drawerSelection}
        overrideIds={overrideIds}
        onClose={() => setDrawerSelection(null)}
        onSelectSiteInIncidents={(siteId) =>
          handleNavigateIncidents({ siteId, duplicateMode: 'ALL' })
        }
        onSelectIncident={(item) => setDrawerSelection({ kind: 'incident', item })}
        onCloseTicket={handleCloseTicket}
        onReopenTicket={handleReopenTicket}
        onUpdateTicketMeta={handleUpdateTicketMeta}
      />

      {/* Toast Notification after closing a ticket */}
      {closeToast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border border-emerald-200 bg-slate-900 px-4 py-3 text-xs text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <div className="space-y-0.5">
            <div className="font-semibold">
              Tiket <span className="font-mono">{closeToast.ticketNumber}</span> ditutup (CLOSED)
            </div>
            <div className="font-mono text-[11px] text-slate-300 tabular-nums">
              {closeToast.closedAt}
              {closeToast.mttrHours !== null
                ? ` · MTTR ${closeToast.mttrHours.toFixed(2).replace('.', ',')} jam`
                : ' · MTTR dapat diisi di detail tiket'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleReopenTicket(closeToast.id)}
            className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/25"
          >
            <RotateCcw className="h-3 w-3" />
            Urungkan
          </button>
          <button
            type="button"
            onClick={() => setCloseToast(null)}
            className="text-slate-400 hover:text-white"
            aria-label="Tutup notifikasi"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
