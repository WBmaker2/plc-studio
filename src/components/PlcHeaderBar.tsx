import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Database,
  FolderKanban,
  KeyRound,
  Package,
  ShieldCheck,
} from 'lucide-react';
import { getPresetById } from '../data/budgetPresets';
import { formatKRW } from '../services/budget/plcBudgetEngine';
import type { BudgetAuditReport, PlcConfig, WorkspaceSummaryMeta } from '../types/plc';

interface PlcHeaderBarProps {
  workspaceId?: string;
  workspacesMeta: WorkspaceSummaryMeta[];
  config: PlcConfig;
  audit: BudgetAuditReport;
  hasApiKey: boolean;
  isApiKeySessionOnly?: boolean;
  saveStatus: 'saved' | 'saving' | 'error';
  isExportingZip: boolean;
  onSwitchWorkspace: (id: string) => void;
  onOpenSettings: () => void;
  onExportZip: () => void;
}

export function PlcHeaderBar({
  workspaceId,
  workspacesMeta,
  config,
  audit,
  hasApiKey,
  isApiKeySessionOnly = false,
  saveStatus,
  isExportingZip,
  onSwitchWorkspace,
  onOpenSettings,
  onExportZip,
}: PlcHeaderBarProps) {
  const hasErrors = audit.errorCount > 0;
  const hasWarnings = audit.warningCount > 0;
  const preset = getPresetById(config.budgetRules.officePresetId);

  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#E2DFD5] bg-[#FFFFFF]/95 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand & Multi-PLC Switcher */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1E4D3B] text-white font-bold text-sm tracking-tight shadow-xs">
              PLC
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold tracking-tight text-[#1C1B18]">
                  PLCStudio
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#EAF1EE] px-2 py-0.5 text-[11px] font-semibold text-[#1E4D3B]">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  {preset.shortLabel}
                </span>
                <span className="text-[11px] text-[#5C5A52]">
                  {saveStatus === 'saving'
                    ? '저장 중…'
                    : saveStatus === 'error'
                      ? '저장 오류'
                      : 'IndexedDB 로컬 보관'}
                </span>
              </div>

              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#5C5A52]">
                {workspacesMeta.length > 1 ? (
                  <label className="inline-flex items-center gap-1.5">
                    <FolderKanban className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
                    <span className="sr-only">활성 전학공 워크스페이스 전환</span>
                    <select
                      value={workspaceId ?? workspacesMeta[0]?.id ?? ''}
                      onChange={(e) => onSwitchWorkspace(e.target.value)}
                      className="max-w-[260px] truncate rounded-md border border-[#D6D2C4] bg-[#FAF9F5] px-2 py-0.5 text-xs font-semibold text-[#1C1B18]"
                    >
                      {workspacesMeta.map((ws) => (
                        <option key={ws.id} value={ws.id}>
                          [{ws.academicYear}] {ws.communityName} ({ws.schoolName})
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <p className="truncate">
                    {config.schoolName || '학교명 미입력'} · {config.academicYear}학년도{' '}
                    <strong className="font-semibold text-[#1C1B18]">
                      {config.communityName || '전문적 학습공동체'}
                    </strong>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#F6F5F1] cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
              <span>{hasApiKey && isApiKeySessionOnly ? 'API 키 (임시)' : 'API 키'}</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  hasApiKey
                    ? isApiKeySessionOnly
                      ? 'bg-sky-600'
                      : 'bg-emerald-600'
                    : 'bg-amber-500'
                }`}
                aria-label={
                  hasApiKey ? (isApiKeySessionOnly ? '공용 PC 임시 연결됨' : '연결됨') : '미설정'
                }
              />
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#F6F5F1] cursor-pointer"
            >
              <Database className="h-3.5 w-3.5 text-[#5C5A52]" aria-hidden="true" />
              <span>전학공 관리 · 백업</span>
            </button>

            <button
              type="button"
              onClick={onExportZip}
              disabled={isExportingZip}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4D3B] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#163B2D] disabled:opacity-60 cursor-pointer"
            >
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isExportingZip ? 'ZIP 생성 중…' : '6종 .hwpx ZIP'}</span>
            </button>
          </div>
        </div>

        {/* Live Annual Progress, Training Hours & Compliance Ribbon */}
        <div
          className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#EEECE4] pt-2.5 text-xs"
          aria-label="연간 전학공 진행 및 예산 검산 현황"
        >
          <div className="inline-flex items-center gap-1.5 rounded-md bg-[#F6F5F1] px-2.5 py-1.5 text-[#1C1B18] tabular-nums">
            <span className="text-[#5C5A52]">총 활동</span>
            <strong className="font-bold">
              {audit.totalSessions}회 ({audit.totalHours}시간)
            </strong>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-md bg-[#F6F5F1] px-2.5 py-1.5 text-[#1C1B18] tabular-nums">
            <Award className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
            <span className="text-[#5C5A52]">직무연수 이수</span>
            <strong className="font-bold text-[#1E4D3B]">
              {audit.qualifiedMemberCount}/{audit.memberHours.length}명
            </strong>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 tabular-nums ${
              audit.isTotalBudgetExceeded
                ? 'bg-red-50 text-red-800 border border-red-200'
                : 'bg-[#F6F5F1] text-[#1C1B18]'
            }`}
          >
            <span className="text-[#5C5A52]">예산 집행률</span>
            <strong className="font-bold">{audit.executionRatePercent.toFixed(1)}%</strong>
            <span className="text-[#5C5A52]">
              (잔액{' '}
              <strong className={audit.totalRemaining < 0 ? 'text-red-700' : 'text-[#1E4D3B]'}>
                {formatKRW(audit.totalRemaining)}
              </strong>
              )
            </span>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 tabular-nums ${
              hasErrors
                ? 'bg-red-50 text-red-800 border border-red-300 font-semibold'
                : hasWarnings
                  ? 'bg-amber-50 text-amber-800 border border-amber-200 font-medium'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium'
            }`}
            role="status"
            aria-live="polite"
          >
            {hasErrors ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            )}
            <span>
              협의비·예산 규정 위반 <strong>{audit.errorCount}건</strong>
              {audit.warningCount > 0 ? ` · 주의 ${audit.warningCount}건` : ''}
            </span>
          </div>

          <div className="ml-auto hidden lg:flex items-center gap-1.5 text-[11px] text-[#5C5A52] tabular-nums">
            <span>협의비 비중</span>
            <strong
              className={
                audit.isRefreshmentRatioExceeded ? 'text-red-700' : 'text-[#1C1B18]'
              }
            >
              {audit.refreshmentRatioPercent.toFixed(1)}% / {audit.maxRefreshmentRatioPercent}%
            </strong>
          </div>
        </div>
      </div>
    </header>
  );
}
