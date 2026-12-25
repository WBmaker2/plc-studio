import { useRef, useState } from 'react';
import { BookOpenCheck, CalendarDays, FileText, Wallet } from 'lucide-react';
import { BackupRestoreModal } from './components/BackupRestoreModal';
import { PlcHeaderBar } from './components/PlcHeaderBar';
import { ReceiptMaskingModal } from './components/ReceiptMaskingModal';
import { ActivityLogsTab } from './components/tabs/ActivityLogsTab';
import { AnnualPlanTab } from './components/tabs/AnnualPlanTab';
import { BudgetSettlementTab } from './components/tabs/BudgetSettlementTab';
import { FinalReportTab } from './components/tabs/FinalReportTab';
import { usePlcWorkspace } from './hooks/usePlcWorkspace';
import { buildSettlementCsv } from './services/budget/settlementCsvExporter';
import {
  buildPlcPackageZip,
  buildSingleHwpx,
  triggerDownloadBytes,
  type PlcDocumentType,
} from './services/hwpx/plcHwpxBuilder';
import { sanitizeFilename } from './services/hwpx/xmlEscape';
import type { WorkspaceTabId } from './types/plc';

const WORKSPACE_TABS: Array<{
  id: WorkspaceTabId;
  step: string;
  label: string;
  icon: typeof FileText;
}> = [
  { id: 'plan', step: 'STEP 1', label: '연초 운영계획서', icon: FileText },
  { id: 'logs', step: 'STEP 2', label: '월별 활동록 타임라인', icon: CalendarDays },
  { id: 'budget', step: 'STEP 3', label: '영수증 OCR & 예산 정산', icon: Wallet },
  { id: 'report', step: 'STEP 4', label: '연말 결과보고서 스튜디오', icon: BookOpenCheck },
];

export default function App() {
  const {
    workspace,
    audit,
    apiKey,
    saveStatus,
    setApiKey,
    updateConfig,
    addLog,
    updateLog,
    deleteLog,
    addReceipts,
    updateReceipt,
    deleteReceipt,
    setFinalReport,
    loadSampleData,
    resetToBlank,
    exportBackupJson,
    importBackupJson,
  } = usePlcWorkspace();

  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('plan');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [maskingModalOpen, setMaskingModalOpen] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  const handleDownloadSingleHwpx = async (docType: PlcDocumentType) => {
    try {
      const built = await buildSingleHwpx(docType, workspace, audit);
      triggerDownloadBytes(built.bytes, built.filename, 'application/hwp+zip');
      showToast(`${built.filename} 다운로드를 시작했습니다.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '.hwpx 생성에 실패했습니다.');
    }
  };

  const handleDownloadAllZip = async () => {
    setIsExportingZip(true);
    try {
      const pkg = await buildPlcPackageZip(workspace, audit);
      triggerDownloadBytes(pkg.bytes, pkg.filename, 'application/zip');
      showToast(`전학공 4종 .hwpx + 에듀파인 CSV 패키지(${pkg.filename})를 생성했습니다.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '일괄 ZIP 생성에 실패했습니다.');
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildSettlementCsv(workspace, audit);
    const filename = `에듀파인_예산정산_${workspace.config.academicYear}_${sanitizeFilename(workspace.config.communityName)}.csv`;
    triggerDownloadBytes(csv, filename, 'text/csv;charset=utf-8');
    showToast(`${filename} (UTF-8 BOM) 다운로드를 시작했습니다.`);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = WORKSPACE_TABS.findIndex((t) => t.id === activeTab);
    let nextIndex = currentIndex;

    if (e.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % WORKSPACE_TABS.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + WORKSPACE_TABS.length) % WORKSPACE_TABS.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = WORKSPACE_TABS.length - 1;
    } else {
      return;
    }

    e.preventDefault();
    const nextTab = WORKSPACE_TABS[nextIndex];
    if (nextTab) {
      setActiveTab(nextTab.id);
      const btn = tabRefs.current[nextIndex];
      btn?.focus();
      btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <PlcHeaderBar
        config={workspace.config}
        audit={audit}
        hasApiKey={Boolean(apiKey.trim())}
        saveStatus={saveStatus}
        isExportingZip={isExportingZip}
        onOpenSettings={() => setSettingsOpen(true)}
        onExportZip={handleDownloadAllZip}
      />

      {/* 4-Tab Navigation Bar */}
      <nav className="no-print border-b border-[#E2DFD5] bg-white" aria-label="전학공 연간 문서 단계">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div
            role="tablist"
            aria-label="전문적 학습공동체 4단계 워크스페이스"
            onKeyDown={handleTabKeyDown}
            className="plc-tablist gap-1"
          >
            {WORKSPACE_TABS.map((tab, idx) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              const badge =
                tab.id === 'logs'
                  ? `${workspace.logs.length}`
                  : tab.id === 'budget'
                    ? audit.errorCount > 0
                      ? `위반 ${audit.errorCount}`
                      : `${workspace.receipts.length}`
                    : null;

              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  className={`plc-tab inline-flex items-center gap-2 px-4 py-3.5 text-sm transition cursor-pointer ${
                    selected
                      ? 'font-bold text-[#1E4D3B]'
                      : 'font-medium text-[#5C5A52] hover:text-[#1C1B18]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="hidden md:inline text-[10px] font-bold tracking-wider text-[#8A877D]">
                    {tab.step}
                  </span>
                  <span>{tab.label}</span>
                  {badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        tab.id === 'budget' && audit.errorCount > 0
                          ? 'bg-red-700 text-white'
                          : selected
                            ? 'bg-[#EAF1EE] text-[#1E4D3B]'
                            : 'bg-[#F0EEE7] text-[#5C5A52]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <div
          role="tabpanel"
          aria-labelledby="tab-plan"
          hidden={activeTab !== 'plan'}
        >
          {activeTab === 'plan' && (
            <AnnualPlanTab
              config={workspace.config}
              apiKey={apiKey}
              onUpdateConfig={updateConfig}
              onDownloadPlanHwpx={() => handleDownloadSingleHwpx('plan')}
              onOpenApiKeyModal={() => setSettingsOpen(true)}
            />
          )}
        </div>

        <div
          role="tabpanel"
          aria-labelledby="tab-logs"
          hidden={activeTab !== 'logs'}
        >
          {activeTab === 'logs' && (
            <ActivityLogsTab
              config={workspace.config}
              logs={workspace.logs}
              receipts={workspace.receipts}
              apiKey={apiKey}
              onAddLog={addLog}
              onUpdateLog={updateLog}
              onDeleteLog={deleteLog}
              onDownloadLogsHwpx={() => handleDownloadSingleHwpx('logs')}
              onOpenApiKeyModal={() => setSettingsOpen(true)}
            />
          )}
        </div>

        <div
          role="tabpanel"
          aria-labelledby="tab-budget"
          hidden={activeTab !== 'budget'}
        >
          {activeTab === 'budget' && (
            <BudgetSettlementTab
              logs={workspace.logs}
              receipts={workspace.receipts}
              audit={audit}
              apiKey={apiKey}
              onAddReceipts={addReceipts}
              onUpdateReceipt={updateReceipt}
              onDeleteReceipt={deleteReceipt}
              onOpenMaskingModal={() => setMaskingModalOpen(true)}
              onDownloadBudgetHwpx={() => handleDownloadSingleHwpx('budget')}
              onDownloadCsv={handleDownloadCsv}
              onOpenApiKeyModal={() => setSettingsOpen(true)}
            />
          )}
        </div>

        <div
          role="tabpanel"
          aria-labelledby="tab-report"
          hidden={activeTab !== 'report'}
        >
          {activeTab === 'report' && (
            <FinalReportTab
              config={workspace.config}
              logs={workspace.logs}
              audit={audit}
              finalReport={workspace.finalReport}
              apiKey={apiKey}
              onSetFinalReport={setFinalReport}
              onDownloadReportHwpx={() => handleDownloadSingleHwpx('report')}
              onDownloadAllZip={handleDownloadAllZip}
              onOpenApiKeyModal={() => setSettingsOpen(true)}
            />
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="no-print border-t border-[#E2DFD5] bg-white/70 py-4 text-center text-[11px] text-[#5C5A52]">
        <div className="mx-auto max-w-7xl px-4 flex flex-wrap items-center justify-between gap-2">
          <span>
            PLCStudio — 전문적 학습공동체(전학공) 계획→활동→정산·결과보고서 올인원 빌더 (gemini-3.5-flash-lite BYOK)
          </span>
          <span>
            모든 교사 실명·활동 사진·영수증 원본은 브라우저 IndexedDB에만 로컬 보관됩니다.
          </span>
        </div>
      </footer>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 max-w-md rounded-xl bg-[#1C1B18] px-4 py-3 text-xs font-medium text-white shadow-xl"
        >
          {toastMessage}
        </div>
      )}

      {/* Modals */}
      <BackupRestoreModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKey={apiKey}
        communityName={workspace.config.communityName}
        academicYear={workspace.config.academicYear}
        onSaveApiKey={setApiKey}
        onExportBackupJson={exportBackupJson}
        onImportBackupJson={importBackupJson}
        onLoadSampleData={loadSampleData}
        onResetToBlank={resetToBlank}
      />

      <ReceiptMaskingModal
        open={maskingModalOpen}
        onClose={() => setMaskingModalOpen(false)}
        apiKey={apiKey}
        logs={workspace.logs}
        onAddReceipts={addReceipts}
        onOpenApiKeyModal={() => setSettingsOpen(true)}
      />
    </div>
  );
}
