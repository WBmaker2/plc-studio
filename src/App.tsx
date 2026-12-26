import { lazy, Suspense, useRef, useState } from 'react';
import { BookOpenCheck, Building2, CalendarDays, FileText, RotateCcw, Wallet } from 'lucide-react';
import { PlcHeaderBar } from './components/PlcHeaderBar';
import { usePlcWorkspace } from './hooks/usePlcWorkspace';
import { buildSettlementCsv } from './services/budget/settlementCsvExporter';
import type { PlcDocumentType } from './services/hwpx/plcHwpxBuilder';
import { sanitizeFilename } from './services/hwpx/xmlEscape';
import type { WorkspaceTabId } from './types/plc';

// Code Splitting: 모든 탭과 모달을 지연 로딩하여 초기 JS 엔트리 최소화
const AnnualPlanTab = lazy(() =>
  import('./components/tabs/AnnualPlanTab').then((m) => ({ default: m.AnnualPlanTab })),
);
const ActivityLogsTab = lazy(() =>
  import('./components/tabs/ActivityLogsTab').then((m) => ({ default: m.ActivityLogsTab })),
);
const BudgetSettlementTab = lazy(() =>
  import('./components/tabs/BudgetSettlementTab').then((m) => ({
    default: m.BudgetSettlementTab,
  })),
);
const FinalReportTab = lazy(() =>
  import('./components/tabs/FinalReportTab').then((m) => ({ default: m.FinalReportTab })),
);
const SchoolCoordinatorTab = lazy(() =>
  import('./components/tabs/SchoolCoordinatorTab').then((m) => ({
    default: m.SchoolCoordinatorTab,
  })),
);
const BackupRestoreModal = lazy(() =>
  import('./components/BackupRestoreModal').then((m) => ({ default: m.BackupRestoreModal })),
);
const ReceiptMaskingModal = lazy(() =>
  import('./components/ReceiptMaskingModal').then((m) => ({ default: m.ReceiptMaskingModal })),
);
const PresentationDeckModal = lazy(() =>
  import('./components/report/PresentationDeckModal').then((m) => ({
    default: m.PresentationDeckModal,
  })),
);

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
  { id: 'coordinator', step: 'STEP 5', label: '연구부 통합 취합', icon: Building2 },
];

function TabLoadingFallback() {
  return (
    <div className="rounded-2xl border border-[#E2DFD5] bg-white p-12 text-center text-xs font-medium text-[#5C5A52]">
      워크스페이스 화면을 불러오는 중…
    </div>
  );
}

export default function App() {
  const {
    workspace,
    workspacesMeta,
    audit,
    apiKey,
    isApiKeySessionOnly,
    saveStatus,
    undoItem,
    clearUndo,
    setApiKey,
    updateConfig,
    addLog,
    updateLog,
    deleteLog,
    addReceipts,
    updateReceipt,
    deleteReceipt,
    setFinalReport,
    switchWorkspace,
    createNewWorkspace,
    rolloverToNextYear,
    deleteWorkspace,
    loadSampleData,
    resetToBlank,
    exportBackupJson,
    exportAnonymizedTemplateJson,
    importBackupJson,
  } = usePlcWorkspace();

  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('plan');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [maskingModalOpen, setMaskingModalOpen] = useState(false);
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3800);
  };

  const handleDownloadSingleHwpx = async (docType: PlcDocumentType) => {
    try {
      const { buildSingleHwpx, triggerDownloadBytes } = await import(
        './services/hwpx/plcHwpxBuilder'
      );
      const built = await buildSingleHwpx(docType, workspace, audit);
      triggerDownloadBytes(built.bytes, built.filename, 'application/hwp+zip');
      const imgSuffix =
        built.embeddedImageCount > 0 ? ` (이미지 ${built.embeddedImageCount}장 임베딩)` : '';
      showToast(`${built.filename}${imgSuffix} 다운로드를 시작했습니다.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '.hwpx 생성에 실패했습니다.');
    }
  };

  const handleDownloadAllZip = async () => {
    setIsExportingZip(true);
    try {
      const { buildPlcPackageZip, triggerDownloadBytes } = await import(
        './services/hwpx/plcHwpxBuilder'
      );
      const pkg = await buildPlcPackageZip(workspace, audit);
      triggerDownloadBytes(pkg.bytes, pkg.filename, 'application/zip');
      showToast(
        `전학공 6종 .hwpx(증빙철·출석부 포함) + 에듀파인 CSV 패키지(${pkg.filename})를 생성했습니다.`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '일괄 ZIP 생성에 실패했습니다.');
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleDownloadCsv = async () => {
    const { triggerDownloadBytes } = await import('./services/hwpx/plcHwpxBuilder');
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
        workspaceId={workspace.id}
        workspacesMeta={workspacesMeta}
        config={workspace.config}
        audit={audit}
        hasApiKey={Boolean(apiKey.trim())}
        isApiKeySessionOnly={isApiKeySessionOnly}
        saveStatus={saveStatus}
        isExportingZip={isExportingZip}
        onSwitchWorkspace={(id) => {
          void switchWorkspace(id).then(() => showToast('전학공 워크스페이스를 전환했습니다.'));
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onExportZip={handleDownloadAllZip}
      />

      {/* 5-Tab Navigation Bar */}
      <nav className="no-print border-b border-[#E2DFD5] bg-white" aria-label="전학공 연간 문서 단계">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div
            role="tablist"
            aria-label="전문적 학습공동체 5단계 워크스페이스"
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
                    : tab.id === 'coordinator' && workspacesMeta.length > 0
                      ? `${workspacesMeta.length}팀`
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
                  className={`plc-tab inline-flex items-center gap-2 px-3.5 py-3.5 text-sm transition cursor-pointer ${
                    selected
                      ? 'font-bold text-[#1E4D3B]'
                      : 'font-medium text-[#5C5A52] hover:text-[#1C1B18]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="hidden lg:inline text-[10px] font-bold tracking-wider text-[#8A877D]">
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
        <Suspense fallback={<TabLoadingFallback />}>
          <div role="tabpanel" aria-labelledby="tab-plan" hidden={activeTab !== 'plan'}>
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

          <div role="tabpanel" aria-labelledby="tab-logs" hidden={activeTab !== 'logs'}>
            {activeTab === 'logs' && (
              <ActivityLogsTab
                config={workspace.config}
                logs={workspace.logs}
                receipts={workspace.receipts}
                audit={audit}
                apiKey={apiKey}
                onAddLog={addLog}
                onUpdateLog={updateLog}
                onDeleteLog={deleteLog}
                onDownloadLogsHwpx={() => handleDownloadSingleHwpx('logs')}
                onDownloadAttendanceHwpx={() => handleDownloadSingleHwpx('attendance')}
                onOpenApiKeyModal={() => setSettingsOpen(true)}
              />
            )}
          </div>

          <div role="tabpanel" aria-labelledby="tab-budget" hidden={activeTab !== 'budget'}>
            {activeTab === 'budget' && (
              <BudgetSettlementTab
                config={workspace.config}
                logs={workspace.logs}
                receipts={workspace.receipts}
                audit={audit}
                apiKey={apiKey}
                onAddReceipts={addReceipts}
                onUpdateReceipt={updateReceipt}
                onDeleteReceipt={deleteReceipt}
                onOpenMaskingModal={() => setMaskingModalOpen(true)}
                onDownloadBudgetHwpx={() => handleDownloadSingleHwpx('budget')}
                onDownloadEvidenceHwpx={() => handleDownloadSingleHwpx('evidence')}
                onDownloadCsv={handleDownloadCsv}
                onOpenApiKeyModal={() => setSettingsOpen(true)}
              />
            )}
          </div>

          <div role="tabpanel" aria-labelledby="tab-report" hidden={activeTab !== 'report'}>
            {activeTab === 'report' && (
              <FinalReportTab
                config={workspace.config}
                logs={workspace.logs}
                audit={audit}
                finalReport={workspace.finalReport}
                apiKey={apiKey}
                onSetFinalReport={setFinalReport}
                onDownloadReportHwpx={() => handleDownloadSingleHwpx('report')}
                onDownloadEvidenceHwpx={() => handleDownloadSingleHwpx('evidence')}
                onDownloadAttendanceHwpx={() => handleDownloadSingleHwpx('attendance')}
                onDownloadAllZip={handleDownloadAllZip}
                onOpenPresentation={() => setPresentationOpen(true)}
                onOpenApiKeyModal={() => setSettingsOpen(true)}
              />
            )}
          </div>

          <div
            role="tabpanel"
            aria-labelledby="tab-coordinator"
            hidden={activeTab !== 'coordinator'}
          >
            {activeTab === 'coordinator' && (
              <SchoolCoordinatorTab currentWorkspace={workspace} />
            )}
          </div>
        </Suspense>
      </main>

      {/* Footer */}
      <footer className="no-print border-t border-[#E2DFD5] bg-white/70 py-4 text-center text-[11px] text-[#5C5A52]">
        <div className="mx-auto max-w-7xl px-4 flex flex-wrap items-center justify-between gap-2">
          <span>
            PLCStudio v2.0 — 전학공 계획→활동→정산·결과·출석부·증빙철 6종 .hwpx &amp; 연구부 취합·.pptx 올인원 빌더 (PWA)
          </span>
          <span>
            모든 교사 실명·활동 사진·영수증 원본은 브라우저 IndexedDB에만 로컬 보관됩니다.
          </span>
        </div>
      </footer>

      {/* Undo Toast */}
      {undoItem && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 left-5 z-50 flex items-center gap-3 rounded-xl bg-[#1C1B18] px-4 py-3 text-xs font-medium text-white shadow-xl"
        >
          <span>{undoItem.label}</span>
          <button
            type="button"
            onClick={undoItem.restore}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-[#111111] hover:bg-emerald-400 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            실행 취소
          </button>
          <button
            type="button"
            onClick={clearUndo}
            aria-label="닫기"
            className="text-white/70 hover:text-white cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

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

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {settingsOpen && (
          <BackupRestoreModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            apiKey={apiKey}
            isApiKeySessionOnly={isApiKeySessionOnly}
            activeWorkspaceId={workspace.id}
            workspacesMeta={workspacesMeta}
            communityName={workspace.config.communityName}
            academicYear={workspace.config.academicYear}
            onSaveApiKey={setApiKey}
            onSwitchWorkspace={switchWorkspace}
            onCreateNewWorkspace={createNewWorkspace}
            onRolloverToNextYear={rolloverToNextYear}
            onDeleteWorkspace={deleteWorkspace}
            onExportBackupJson={exportBackupJson}
            onExportAnonymizedTemplateJson={exportAnonymizedTemplateJson}
            onImportBackupJson={importBackupJson}
            onLoadSampleData={loadSampleData}
            onResetToBlank={resetToBlank}
          />
        )}

        {maskingModalOpen && (
          <ReceiptMaskingModal
            open={maskingModalOpen}
            onClose={() => setMaskingModalOpen(false)}
            apiKey={apiKey}
            logs={workspace.logs}
            onAddReceipts={addReceipts}
            onOpenApiKeyModal={() => setSettingsOpen(true)}
          />
        )}

        {presentationOpen && (
          <PresentationDeckModal
            open={presentationOpen}
            onClose={() => setPresentationOpen(false)}
            workspace={workspace}
            audit={audit}
          />
        )}
      </Suspense>
    </div>
  );
}
