import { useState } from 'react';
import {
  Database,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  X,
} from 'lucide-react';
import { DATASET, exportIncidentsCsv } from './data/analytics';
import { OverviewView } from './components/OverviewView';
import { IncidentsView } from './components/IncidentsView';
import { InventoryView } from './components/InventoryView';
import { DetailDrawer, type DrawerSelection } from './components/DetailDrawer';
import type { IncidentFilterState, NavSection } from './types';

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

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  count?: number;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
  {
    id: 'incidents',
    label: 'Daftar Tiket',
    count: DATASET.enrichedIncidents.length,
    icon: FileSpreadsheet,
  },
  {
    id: 'inventory',
    label: 'Master Site',
    count: DATASET.enrichedBillingSites.length,
    icon: Database,
  },
];

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Ringkasan Layanan',
  incidents: 'Daftar Tiket Gangguan',
  inventory: 'Master Data Site',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [deduplicatedOnly, setDeduplicatedOnly] = useState(false);
  const [incidentFilters, setIncidentFilters] = useState<IncidentFilterState>(DEFAULT_FILTERS);
  const [drawerSelection, setDrawerSelection] = useState<DrawerSelection>(null);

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
    <div className="relative min-h-screen bg-slate-900 text-slate-900 flex">
      {/* Full-bleed Starlink satellite background */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-gradient-to-b from-slate-900 via-sky-950 to-slate-100"
        aria-hidden="true"
      >
        <img
          src="/src/assets/images/starlink_satellite_backdrop_1797829297211.jpg"
          alt=""
          className="h-full w-full object-cover object-center opacity-90"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-50/70 via-slate-50/72 to-slate-50/84" />
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 lg:z-20 border-r border-slate-700/60 bg-slate-900/90 text-slate-100 backdrop-blur-md">
        <div className="flex h-[76px] items-center px-6 border-b border-slate-700/60">
          <button
            type="button"
            onClick={() => handleSelectNav('overview')}
            className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap"
          >
            Telkomsat Starlink
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Navigasi utama">
          {NAV_ITEMS.map((item) => {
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
            {DATASET.reconciliationSummary.totalLogs} log tiket ·{' '}
            {DATASET.reconciliationSummary.uniqueTickets} unik
          </div>
          <div>
            {DATASET.reconciliationSummary.totalBillingRows} Master Site ·{' '}
            {DATASET.reconciliationSummary.totalTicketSiteCount} terdampak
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
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-700/60">
              <span className="font-display text-base font-bold tracking-tight text-white">
                Telkomsat Starlink
              </span>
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
              {NAV_ITEMS.map((item) => {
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
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/84 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate whitespace-nowrap">
              <span className="text-slate-500 hidden sm:inline">Monitoring &amp; Master Site</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900">
                {SECTION_TITLES[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <button
              type="button"
              onClick={() =>
                exportIncidentsCsv(
                  DATASET.enrichedIncidents,
                  'cnop_incidents_full_crossref.csv'
                )
              }
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 sm:px-3.5"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">Unduh CSV Lengkap</span>
              <span className="sm:hidden">CSV</span>
            </button>
            <div className="h-8 w-px bg-slate-200 shrink-0" aria-hidden="true" />
            <img
              src="/assets/aistudio/Logo_Infranexia_transparent.png"
              alt="InfraNexia"
              className="h-9 sm:h-11 w-auto object-contain shrink-0 mix-blend-multiply"
              referrerPolicy="no-referrer"
            />
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewView
              filters={incidentFilters}
              deduplicatedOnly={deduplicatedOnly}
              onUpdateFilters={handleUpdateFilters}
              onResetFilters={() => setIncidentFilters(DEFAULT_FILTERS)}
              onToggleDeduplicated={setDeduplicatedOnly}
              onNavigateIncidents={handleNavigateIncidents}
              onInspectSite={(siteId) => setDrawerSelection({ kind: 'site', siteId })}
            />
          )}

          {activeSection === 'incidents' && (
            <IncidentsView
              filters={incidentFilters}
              onUpdateFilters={handleUpdateFilters}
              onResetFilters={() => setIncidentFilters(DEFAULT_FILTERS)}
              onSelectIncident={(item) => setDrawerSelection({ kind: 'incident', item })}
            />
          )}

          {activeSection === 'inventory' && (
            <InventoryView
              onSelectBilling={(item) => setDrawerSelection({ kind: 'billing', item })}
            />
          )}
        </main>

        <footer className="border-t border-slate-200/80 bg-white/75 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-3.5 text-xs text-slate-600 sm:px-6 lg:px-8">
            <span>Telkomsat Starlink · Monitoring &amp; Master Site</span>
            <span>
              Dibuat oleh <strong className="font-semibold text-slate-900">Ponco Hadi M.</strong>
            </span>
          </div>
        </footer>
      </div>

      {/* Cross-Reference Slide-Over Drawer */}
      <DetailDrawer
        selection={drawerSelection}
        onClose={() => setDrawerSelection(null)}
        onSelectSiteInIncidents={(siteId) =>
          handleNavigateIncidents({ siteId, duplicateMode: 'ALL' })
        }
        onSelectIncident={(item) => setDrawerSelection({ kind: 'incident', item })}
      />
    </div>
  );
}
