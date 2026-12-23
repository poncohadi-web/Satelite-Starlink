import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type { DatasetBundle } from '../data/analytics';
import {
  detectSheetTargetType,
  downloadBillingTemplateXlsx,
  downloadTicketsTemplateXlsx,
  getSheetRawTable,
  parseBillingSheet,
  parseTicketsSheet,
  readSpreadsheetFile,
  type ImportMode,
  type ImportTargetType,
  type ParsedWorkbookInfo,
} from '../data/excelImport';
import type { BillingSiteRecord, IncidentRecord, NavSection, UploadMeta } from '../types';

interface UploadExcelViewProps {
  dataset: DatasetBundle;
  uploadMeta: UploadMeta;
  hasCustomData: boolean;
  onImportTickets: (rows: IncidentRecord[], mode: ImportMode, fileName: string) => void;
  onImportBilling: (rows: BillingSiteRecord[], mode: ImportMode, fileName: string) => void;
  onResetDatabase: () => void;
  onNavigate: (section: NavSection) => void;
}

export function UploadExcelView({
  dataset,
  uploadMeta,
  hasCustomData,
  onImportTickets,
  onImportBilling,
  onResetDatabase,
  onNavigate,
}: UploadExcelViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [workbookInfo, setWorkbookInfo] = useState<ParsedWorkbookInfo | null>(null);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [targetType, setTargetType] = useState<ImportTargetType>('tickets');
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<{ text: string; target: NavSection } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const parsedTickets = useMemo(() => {
    if (!workbookInfo || !selectedSheet || targetType !== 'tickets') return null;
    return parseTicketsSheet(workbookInfo.workbook, selectedSheet);
  }, [workbookInfo, selectedSheet, targetType]);

  const parsedBilling = useMemo(() => {
    if (!workbookInfo || !selectedSheet || targetType !== 'billing') return null;
    return parseBillingSheet(workbookInfo.workbook, selectedSheet);
  }, [workbookInfo, selectedSheet, targetType]);

  const activeParsed = targetType === 'tickets' ? parsedTickets : parsedBilling;

  const handleFile = async (file: File) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setErrorMsg('Format file tidak didukung. Unggah file .xlsx, .xls, atau .csv.');
      return;
    }
    try {
      const info = await readSpreadsheetFile(file);
      if (info.sheetNames.length === 0) {
        setErrorMsg('File tidak memiliki sheet data yang dapat dibaca.');
        return;
      }
      const firstSheet = info.sheetNames[0];
      const { headers } = getSheetRawTable(info.workbook, firstSheet);
      const detected = detectSheetTargetType(headers);
      setWorkbookInfo(info);
      setSelectedSheet(firstSheet);
      setTargetType(detected);
    } catch {
      setErrorMsg('Gagal membaca file Excel. Pastikan file tidak rusak atau terproteksi kata sandi.');
    }
  };

  const handleSheetChange = (sheetName: string) => {
    setSelectedSheet(sheetName);
    if (workbookInfo) {
      const { headers } = getSheetRawTable(workbookInfo.workbook, sheetName);
      setTargetType(detectSheetTargetType(headers));
    }
  };

  const handleApplyImport = () => {
    if (!workbookInfo || !activeParsed || activeParsed.rows.length === 0) return;

    if (targetType === 'tickets' && parsedTickets) {
      onImportTickets(parsedTickets.rows, importMode, workbookInfo.fileName);
      setSuccessMsg({
        text: `${parsedTickets.rows.length} baris tiket dari "${workbookInfo.fileName}" berhasil ${
          importMode === 'replace' ? 'menggantikan' : 'digabungkan ke'
        } database.`,
        target: 'incidents',
      });
    } else if (targetType === 'billing' && parsedBilling) {
      onImportBilling(parsedBilling.rows, importMode, workbookInfo.fileName);
      setSuccessMsg({
        text: `${parsedBilling.rows.length} baris Master Site dari "${workbookInfo.fileName}" berhasil ${
          importMode === 'replace' ? 'menggantikan' : 'digabungkan ke'
        } database.`,
        target: 'inventory',
      });
    }

    setWorkbookInfo(null);
    setSelectedSheet('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const previewOpen =
    parsedTickets?.rows.filter((r) => r.status === 'OPEN').length ?? 0;
  const previewClosed =
    parsedTickets?.rows.filter((r) => r.status === 'CLOSED').length ?? 0;
  const previewDown =
    parsedTickets?.rows.filter((r) => r.incidentType === 'DOWN').length ?? 0;
  const previewPlq =
    parsedTickets?.rows.filter((r) => r.incidentType === 'PACKETLOSS_QUALITY').length ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Upload Data Excel
          </h1>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
            Unggah file <span className="font-mono">.xlsx</span>, <span className="font-mono">.xls</span>, atau{' '}
            <span className="font-mono">.csv</span> untuk memperbarui database tiket gangguan atau Master Site.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadTicketsTemplateXlsx(dataset.enrichedIncidents)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            Template Tiket (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => downloadBillingTemplateXlsx(dataset.enrichedBillingSites)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            Template Master Site (.xlsx)
          </button>
        </div>
      </div>

      {/* Status Database Aktif */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4 dark:border-slate-700/80 dark:bg-slate-900/85">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Database Tiket Aktif</span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {dataset.enrichedIncidents.length}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="font-medium text-red-700 dark:text-red-400">{dataset.reconciliationSummary.openLogCount} OPEN</span>
            {' · '}
            <span className="font-medium text-emerald-700 dark:text-emerald-400">{dataset.reconciliationSummary.closedLogCount} CLOSED</span>
          </p>
          {uploadMeta.ticketsFile && (
            <p className="mt-1 text-[11px] text-blue-700 dark:text-sky-400 truncate">
              Terakhir: {uploadMeta.ticketsFile} ({uploadMeta.ticketsUpdatedAt})
            </p>
          )}
        </div>

        <div className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4 dark:border-slate-700/80 dark:bg-slate-900/85">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Database className="h-3.5 w-3.5" />
            <span>Database Master Site Aktif</span>
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {dataset.enrichedBillingSites.length}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {dataset.uniqueBillingSiteIdCount} Site ID unik
          </p>
          {uploadMeta.billingFile && (
            <p className="mt-1 text-[11px] text-blue-700 dark:text-sky-400 truncate">
              Terakhir: {uploadMeta.billingFile} ({uploadMeta.billingUpdatedAt})
            </p>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-4 dark:border-slate-700/80 dark:bg-slate-900/85">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Sumber Data</div>
            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {hasCustomData ? 'Diperbarui dari Upload Excel' : 'Data Bawaan Dashboard'}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Semua perubahan disimpan otomatis di browser Anda.
            </p>
          </div>

          {hasCustomData && !confirmReset && (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Kembalikan ke Data Awal
            </button>
          )}

          {hasCustomData && confirmReset && (
            <div className="mt-3 flex items-center gap-2 text-xs">
              <span className="text-slate-600 dark:text-slate-300">Reset semua?</span>
              <button
                type="button"
                onClick={() => {
                  onResetDatabase();
                  setConfirmReset(false);
                  setSuccessMsg({
                    text: 'Database berhasil dikembalikan ke data awal bawaan.',
                    target: 'overview',
                  });
                }}
                className="rounded bg-red-600 px-2.5 py-1 font-medium text-white hover:bg-red-700"
              >
                Ya, Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Success / Error Alerts */}
      {successMsg && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span className="font-medium">{successMsg.text}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate(successMsg.target)}
              className="rounded bg-emerald-700 px-3 py-1.5 font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              Lihat Data
            </button>
            <button
              type="button"
              onClick={() => onNavigate('overview')}
              className="rounded border border-emerald-300 bg-white px-3 py-1.5 font-medium text-emerald-800 hover:bg-emerald-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
            >
              Ke Ringkasan
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50/90 px-4 py-3 text-xs text-red-900 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-700 dark:text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Drop Zone */}
      <section className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm p-6 dark:border-slate-700/80 dark:bg-slate-900/85">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFile(file);
          }}
          onClick={() => inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors ${
            dragging
              ? 'border-blue-500 bg-blue-50/60 dark:border-sky-500 dark:bg-sky-950/35'
              : 'border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-slate-600 dark:hover:bg-slate-800/80'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
            }}
          />
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-sky-600">
            <Upload className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Klik untuk memilih file Excel atau tarik file ke sini
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Mendukung format .xlsx, .xls, dan .csv (kolom otomatis dikenali)
          </p>
        </div>

        {/* Column Guide */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-200 dark:border-slate-700 pt-5 text-xs md:grid-cols-2">
          <div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">Kolom Data Tiket Gangguan</div>
            <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
              Nomor Tiket, Site ID, Nama Site, Regional TSEL, Jenis Gangguan (DOWN / PACKETLOSS_QUALITY), Status (OPEN / CLOSED), Klasifikasi Penyebab, RFO / Update Terakhir, Last Online,{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">Waktu Close (Tgl &amp; Jam)</span>, dan{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">Durasi MTTR (Jam)</span>.
            </p>
          </div>
          <div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">Kolom Master Data Site</div>
            <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
              No, CNOP Category, Provider, Region CNOP, Site ID, Nama Site, Far Site ID, Far Site Name, dan Far End Hub.
            </p>
          </div>
        </div>
      </section>

      {/* Configuration & Preview */}
      {workbookInfo && activeParsed && (
        <section className="rounded-lg border border-slate-200/90 bg-white/90 backdrop-blur-sm overflow-hidden dark:border-slate-700/80 dark:bg-slate-900/85">
          <div className="border-b border-slate-200 dark:border-slate-700 px-5 py-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Pratinjau File: <span className="font-mono">{workbookInfo.fileName}</span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeParsed.rows.length} baris valid terbaca
                  {activeParsed.skippedRows > 0
                    ? ` · ${activeParsed.skippedRows} baris kosong dilewati`
                    : ''}
                  {' · '}
                  {activeParsed.matchedColumns.length} kolom terpetakan otomatis
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setWorkbookInfo(null);
                    setSelectedSheet('');
                    if (inputRef.current) inputRef.current.value = '';
                  }}
                  className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={activeParsed.rows.length === 0}
                  onClick={handleApplyImport}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Terapkan ke Database ({activeParsed.rows.length})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                  Pilih Sheet
                </label>
                <select
                  value={selectedSheet}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-sky-500"
                >
                  {workbookInfo.sheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                  Jenis Data
                </label>
                <select
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value as ImportTargetType)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-sky-500"
                >
                  <option value="tickets">Data Tiket Gangguan</option>
                  <option value="billing">Master Data Site CNOP</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                  Mode Pembaruan
                </label>
                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as ImportMode)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-sky-500"
                >
                  <option value="merge">
                    Gabungkan &amp; Perbarui ({targetType === 'tickets' ? 'cocokkan Nomor Tiket' : 'cocokkan Site ID'})
                  </option>
                  <option value="replace">Ganti Semua Data Lama</option>
                </select>
              </div>
            </div>

            {targetType === 'tickets' && parsedTickets && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                <span>
                  <strong className="text-red-700 dark:text-red-400">{previewOpen}</strong> OPEN
                </span>
                <span>
                  <strong className="text-emerald-700 dark:text-emerald-400">{previewClosed}</strong> CLOSED
                </span>
                <span className="text-slate-300 dark:text-slate-600">|</span>
                <span>
                  <strong>{previewDown}</strong> DOWN
                </span>
                <span>
                  <strong>{previewPlq}</strong> PACKETLOSS_QUALITY
                </span>
              </div>
            )}

            {activeParsed.warnings.length > 0 && (
              <div className="rounded-md border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 space-y-1 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                {activeParsed.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Preview Table */}
          <div className="table-scroll overflow-x-auto">
            {targetType === 'tickets' && parsedTickets ? (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Nomor Tiket</th>
                    <th className="px-3 py-2.5">Site ID &amp; Nama</th>
                    <th className="px-3 py-2.5">Regional</th>
                    <th className="px-3 py-2.5">Jenis</th>
                    <th className="px-3 py-2.5">Waktu Close</th>
                    <th className="px-4 py-2.5 text-right">MTTR (Jam)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {parsedTickets.rows.slice(0, 10).map((r, i) => (
                    <tr key={`${r.ticketNumber}-${i}`}>
                      <td className="px-4 py-2 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            r.status === 'OPEN'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {r.ticketNumber}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{r.siteId}</span>
                        {r.siteName && (
                          <span className="ml-1.5 text-slate-500 dark:text-slate-400">{r.siteName}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {r.regional || '—'}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {r.incidentType}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {r.closedAt || '—'}
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {r.mttrHours !== null && r.mttrHours !== undefined
                          ? r.mttrHours.toFixed(2).replace('.', ',')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : parsedBilling ? (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                    <th className="px-4 py-2.5">No</th>
                    <th className="px-3 py-2.5">Provider</th>
                    <th className="px-3 py-2.5">Region CNOP</th>
                    <th className="px-3 py-2.5">Site ID</th>
                    <th className="px-3 py-2.5">Nama Site</th>
                    <th className="px-4 py-2.5">Far End Hub</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {parsedBilling.rows.slice(0, 10).map((s, i) => (
                    <tr key={`${s.siteId}-${i}`}>
                      <td className="px-4 py-2 font-mono text-slate-500 dark:text-slate-400">{s.no}</td>
                      <td className="px-3 py-2 text-slate-800 dark:text-slate-200">{s.provider || '—'}</td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{s.region || '—'}</td>
                      <td className="px-3 py-2 font-mono font-medium text-slate-900 dark:text-slate-100">
                        {s.siteId || '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-800 dark:text-slate-200">{s.siteName || '—'}</td>
                      <td className="px-4 py-2 text-slate-600 dark:text-slate-400">{s.farSiteHub || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>

          {activeParsed.rows.length > 10 && (
            <div className="border-t border-slate-100 dark:border-slate-800 px-5 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
              Menampilkan 10 baris pertama dari total {activeParsed.rows.length} baris yang siap diimpor.
            </div>
          )}
        </section>
      )}
    </div>
  );
}
