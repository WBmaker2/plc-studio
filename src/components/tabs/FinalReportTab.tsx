import { useId, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  Cpu,
  FileDown,
  FileImage,
  Loader2,
  Package,
  Plus,
  Presentation,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { buildEdufineAnnualSettlementDraft } from '../../services/budget/edufineDraftBuilder';
import { formatKRW } from '../../services/budget/plcBudgetEngine';
import { synthesizeFinalReport } from '../../services/gemini/plcPipeline';
import type {
  ActivitySessionLog,
  BudgetAuditReport,
  ClassroomCase,
  PlcConfig,
  PlcFinalReport,
} from '../../types/plc';
import { MemberHoursCard } from '../budget/MemberHoursCard';

interface FinalReportTabProps {
  config: PlcConfig;
  logs: ActivitySessionLog[];
  audit: BudgetAuditReport;
  finalReport: PlcFinalReport | null;
  apiKey: string;
  onSetFinalReport: (report: PlcFinalReport | null) => void;
  onDownloadReportHwpx: () => void;
  onDownloadEvidenceHwpx: () => void;
  onDownloadAttendanceHwpx: () => void;
  onDownloadAllZip: () => void;
  onOpenPresentation: () => void;
  onOpenApiKeyModal: () => void;
}

export function FinalReportTab({
  config,
  logs,
  audit,
  finalReport,
  apiKey,
  onSetFinalReport,
  onDownloadReportHwpx,
  onDownloadEvidenceHwpx,
  onDownloadAttendanceHwpx,
  onDownloadAllZip,
  onOpenPresentation,
  onOpenApiKeyModal,
}: FinalReportTabProps) {
  const baseId = useId();
  const [thinkingLevel, setThinkingLevel] = useState<'medium' | 'high'>('medium');
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const ensureReport = (): PlcFinalReport =>
    finalReport ?? {
      executiveSummary: '',
      keyAchievements: [],
      classroomApplicationCases: [],
      budgetExecutionReview: '',
      reflectionsAndChallenges: [],
      nextYearSuggestions: [],
    };

  const patchReport = (updater: (prev: PlcFinalReport) => PlcFinalReport) => {
    onSetFinalReport(updater(ensureReport()));
  };

  const handleSynthesize = async () => {
    if (!apiKey.trim()) {
      setErrorMsg('연말 결과보고서 AI 종합에는 Gemini API 키가 필요합니다.');
      return;
    }
    if (logs.length === 0) {
      setErrorMsg('누적된 월별 활동록이 1건 이상 있어야 결과보고서를 종합할 수 있습니다.');
      return;
    }

    setIsSynthesizing(true);
    setErrorMsg(null);
    setStatusMsg('Stage 3: 1년 누적 활동록 및 정산 데이터 1M 종합 시작...');

    try {
      const result = await synthesizeFinalReport(
        apiKey,
        config,
        logs,
        audit,
        thinkingLevel,
        (msg) => setStatusMsg(msg),
      );
      onSetFinalReport({
        ...result,
        generatedAt: new Date().toISOString(),
      });
      setStatusMsg('연말 운영 결과보고서 종합 및 Code Execution 정량 검산이 완료되었습니다.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '결과보고서 종합 중 오류가 발생했습니다.');
      setStatusMsg(null);
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleBuildManualDraft = () => {
    const manualDraft: PlcFinalReport = {
      executiveSummary: `${config.academicYear}학년도 ${config.schoolName || '본교'} "${config.communityName}"는 "${config.researchTopic}"을 주제로 총 ${audit.totalSessions}회(누적 ${audit.totalHours}시간)의 정기 협의회 및 수업 나눔을 운영하였으며, 지원금 ${formatKRW(audit.totalGrant)} 중 ${formatKRW(audit.totalSpent)}(${audit.executionRatePercent.toFixed(1)}%)을 계획에 따라 투명하게 집행하였음.`,
      keyAchievements: logs.map(
        (l) => `[제${l.sessionNumber}회차] ${l.topic} — ${l.formalSummary || l.rawMemo}`,
      ),
      classroomApplicationCases: logs.slice(0, 3).map((l) => ({
        title: l.topic,
        description: l.formalSummary || l.rawMemo || '공동 수업 설계 및 적용',
        impact: l.actionItems[0] || '학생 주도적 학습 참여 및 수업 전문성 신장',
      })),
      budgetExecutionReview: `총 지원금 ${formatKRW(audit.totalGrant)} 대비 ${formatKRW(audit.totalSpent)} 집행(집행률 ${audit.executionRatePercent.toFixed(1)}%, 잔액 ${formatKRW(audit.totalRemaining)}). 협의비 비중은 ${audit.refreshmentRatioPercent.toFixed(1)}%(상한 ${audit.maxRefreshmentRatioPercent}%)이며, 1인당 협의비 상한(${formatKRW(audit.maxRefreshmentPerPerson)}) 검산 결과 위반 ${audit.errorCount}건으로 규정을 준수함.`,
      reflectionsAndChallenges: [
        '정기 협의 일정 사전 확보로 회원 참여율이 높았으나, 학기말 평가 기간 중 일정 조율 부담이 일부 있었음.',
      ],
      nextYearSuggestions: [
        '연간 누적된 과정중심평가 루브릭 및 수업 자료를 학교 공동 아카이브에 공유하여 전 학년으로 확산할 예정임.',
      ],
      codeExecutionVerificationNote: `로컬 정량 검산: 총 ${audit.totalSessions}회 / ${audit.totalHours}시간 / 집행액 ${formatKRW(audit.totalSpent)} (${audit.executionRatePercent.toFixed(1)}%) / 잔액 ${formatKRW(audit.totalRemaining)}`,
      generatedAt: new Date().toISOString(),
    };
    onSetFinalReport(manualDraft);
    setStatusMsg('누적된 활동록과 정산 데이터를 바탕으로 로컬 기본 초안을 구성했습니다.');
    setErrorMsg(null);
  };

  const handleUpdateCase = (idx: number, patch: Partial<ClassroomCase>) => {
    patchReport((prev) => ({
      ...prev,
      classroomApplicationCases: prev.classroomApplicationCases.map((c, i) =>
        i === idx ? { ...c, ...patch } : c,
      ),
    }));
  };

  return (
    <div className="space-y-5">
      {/* Readiness & Synthesis Control Panel */}
      <section className="no-print rounded-2xl border border-[#E2DFD5] bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#1C1B18]">
              연말 운영 결과보고서 1M 원클릭 종합 (Stage 3)
            </h2>
            <p className="text-xs text-[#5C5A52] mt-0.5">
              연초 계획서 · 1년 누적 활동록 전체 · 1원 단위 예산 정산 결과를 1M 컨텍스트와 Code Execution으로 교차 검산해 종합합니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`${baseId}-think`} className="text-xs font-semibold text-[#5C5A52]">
              사고 깊이:
            </label>
            <select
              id={`${baseId}-think`}
              value={thinkingLevel}
              onChange={(e) => setThinkingLevel(e.target.value as 'medium' | 'high')}
              className="rounded-lg border border-[#D6D2C4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1B18]"
            >
              <option value="medium">표준 (medium)</option>
              <option value="high">심층 종합 (high)</option>
            </select>
          </div>
        </div>

        {/* Readiness Pills */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs tabular-nums">
          <div className="flex items-center gap-2 rounded-xl border border-[#EEECE4] bg-[#FAF9F5] px-3.5 py-2.5">
            <CheckCircle2 className="h-4 w-4 text-[#1E4D3B] shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold text-[#1C1B18]">연초 운영계획서</p>
              <p className="text-[11px] text-[#5C5A52]">
                월별 계획 {config.annualPlan.monthlyPlans.length}건 · 회원 {config.members.length}명
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-[#EEECE4] bg-[#FAF9F5] px-3.5 py-2.5">
            <CheckCircle2 className="h-4 w-4 text-[#1E4D3B] shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold text-[#1C1B18]">누적 월별 활동록</p>
              <p className="text-[11px] text-[#5C5A52]">
                총 {audit.totalSessions}회 · 누적 {audit.totalHours}시간
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-[#EEECE4] bg-[#FAF9F5] px-3.5 py-2.5">
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${audit.errorCount > 0 ? 'text-red-600' : 'text-[#1E4D3B]'}`}
              aria-hidden="true"
            />
            <div>
              <p className="font-bold text-[#1C1B18]">예산 정산 검산</p>
              <p className="text-[11px] text-[#5C5A52]">
                집행률 {audit.executionRatePercent.toFixed(1)}% · 위반 {audit.errorCount}건
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSynthesizing}
              onClick={handleSynthesize}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1E4D3B] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#163B2D] disabled:opacity-60 cursor-pointer"
            >
              {isSynthesizing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isSynthesizing
                  ? '1년 기록 종합 및 Code Execution 검산 중…'
                  : '결과보고서 & 정산서 일괄 종합 (Gemini 1M)'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleBuildManualDraft}
              className="rounded-lg border border-[#D6D2C4] bg-white px-3 py-2.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
            >
              로컬 데이터로 즉시 초안 채우기
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenPresentation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E4D3B]/30 bg-[#EAF1EE] px-3 py-2 text-xs font-semibold text-[#1E4D3B] hover:bg-[#DDE9E3] cursor-pointer"
            >
              <Presentation className="h-3.5 w-3.5" aria-hidden="true" />
              성과 발표 슬라이드 / .pptx
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    buildEdufineAnnualSettlementDraft(config, audit),
                  );
                  setStatusMsg('K-에듀파인 정산 보고 내부결재 기안문을 클립보드에 복사했습니다.');
                  setErrorMsg(null);
                } catch {
                  setErrorMsg('클립보드 복사에 실패했습니다.');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
            >
              <ClipboardCopy className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
              정산 기안문 복사
            </button>
            <button
              type="button"
              onClick={onDownloadReportHwpx}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
              4_결과보고서.hwpx
            </button>
            <button
              type="button"
              onClick={onDownloadEvidenceHwpx}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
            >
              <FileImage className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
              5_증빙철.hwpx
            </button>
            <button
              type="button"
              onClick={onDownloadAttendanceHwpx}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
              6_출석부.hwpx
            </button>
            <button
              type="button"
              onClick={onDownloadAllZip}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1B18] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#33312B] cursor-pointer"
            >
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              6종 전체 일괄 ZIP
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 text-[#5C5A52]" aria-hidden="true" />
              A4 인쇄
            </button>
          </div>
        </div>
      </section>

      {(statusMsg || errorMsg) && (
        <div
          role={errorMsg ? 'alert' : 'status'}
          aria-live="polite"
          className={`no-print flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-xs font-medium ${
            errorMsg
              ? 'border border-red-200 bg-red-50 text-red-900'
              : 'border border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <span>{errorMsg ?? statusMsg}</span>
          {errorMsg && !apiKey.trim() && (
            <button
              type="button"
              onClick={onOpenApiKeyModal}
              className="rounded bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
            >
              API 키 설정
            </button>
          )}
        </div>
      )}

      {/* A4 Official Final Report Sheet */}
      <article className="print-sheet mx-auto max-w-4xl rounded-2xl border border-[#E2DFD5] bg-white p-6 sm:p-10 shadow-2xs space-y-6">
        <header className="border-b-2 border-[#1E4D3B] pb-4 text-center">
          <p className="text-xs font-semibold text-[#5C5A52]">
            {config.schoolName || 'OO학교'} · {config.categoryType}
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1B18]">
            {config.academicYear}학년도 전문적 학습공동체 운영 결과보고서
          </h2>
          <p className="mt-1 text-sm font-semibold text-[#1E4D3B]">
            [{config.communityName || '전문적 학습공동체'}]
          </p>
        </header>

        {/* Quantitative Summary Grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl border border-[#E2DFD5] bg-[#FAF9F5] p-4 text-center tabular-nums">
          <div>
            <p className="text-[11px] text-[#5C5A52]">총 활동 횟수</p>
            <p className="mt-0.5 text-base font-extrabold text-[#1C1B18]">{audit.totalSessions}회</p>
          </div>
          <div>
            <p className="text-[11px] text-[#5C5A52]">누적 이수시간</p>
            <p className="mt-0.5 text-base font-extrabold text-[#1C1B18]">{audit.totalHours}시간</p>
          </div>
          <div>
            <p className="text-[11px] text-[#5C5A52]">예산 집행액 (집행률)</p>
            <p className="mt-0.5 text-base font-extrabold text-[#1E4D3B]">
              {formatKRW(audit.totalSpent)} ({audit.executionRatePercent.toFixed(1)}%)
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#5C5A52]">지원금 잔액</p>
            <p className="mt-0.5 text-base font-extrabold text-[#1C1B18]">
              {formatKRW(audit.totalRemaining)}
            </p>
          </div>
        </div>

        {finalReport?.codeExecutionVerificationNote && (
          <div className="flex items-start gap-2 rounded-xl border border-[#1E4D3B]/25 bg-[#F4F8F6] px-4 py-3 text-xs text-[#1E4D3B]">
            <Cpu className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <strong className="font-bold">정량 수치 교차 검산 확인: </strong>
              <span>{finalReport.codeExecutionVerificationNote}</span>
            </div>
          </div>
        )}

        {/* Section 1: Executive Summary */}
        <div className="space-y-2">
          <label htmlFor={`${baseId}-exec`} className="block text-sm font-bold text-[#1C1B18]">
            1. 연간 운영 총평
          </label>
          <textarea
            id={`${baseId}-exec`}
            rows={4}
            value={finalReport?.executiveSummary ?? ''}
            onChange={(e) =>
              patchReport((prev) => ({ ...prev, executiveSummary: e.target.value }))
            }
            placeholder="상단 [결과보고서 & 정산서 일괄 종합] 또는 [로컬 데이터로 즉시 초안 채우기] 버튼을 눌러 작성하세요."
            className="w-full rounded-xl border border-[#E2DFD5] bg-[#FDFCF9] p-3 text-sm leading-relaxed text-[#1C1B18]"
          />
        </div>

        {/* Section 2: Key Achievements */}
        <div className="space-y-2">
          <label htmlFor={`${baseId}-ach`} className="block text-sm font-bold text-[#1C1B18]">
            2. 연간 주요 운영 성과 <span className="text-xs font-normal text-[#5C5A52]">(줄바꿈 구분)</span>
          </label>
          <textarea
            id={`${baseId}-ach`}
            rows={5}
            value={(finalReport?.keyAchievements ?? []).join('\n')}
            onChange={(e) =>
              patchReport((prev) => ({
                ...prev,
                keyAchievements: e.target.value.split('\n').filter((l) => l.trim() !== ''),
              }))
            }
            className="w-full rounded-xl border border-[#E2DFD5] bg-[#FDFCF9] p-3 text-sm leading-relaxed text-[#1C1B18]"
          />
        </div>

        {/* Section 3: Classroom Application Cases */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1C1B18]">3. 수업·평가 적용 실천 사례</h3>
            <button
              type="button"
              onClick={() =>
                patchReport((prev) => ({
                  ...prev,
                  classroomApplicationCases: [
                    ...prev.classroomApplicationCases,
                    { title: '', description: '', impact: '' },
                  ],
                }))
              }
              className="no-print inline-flex items-center gap-1 rounded-lg border border-[#D6D2C4] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              사례 추가
            </button>
          </div>

          <div className="space-y-3">
            {(finalReport?.classroomApplicationCases ?? []).map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#E2DFD5] bg-[#FDFCF9] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    aria-label={`실천 사례 ${idx + 1} 제목`}
                    value={item.title}
                    onChange={(e) => handleUpdateCase(idx, { title: e.target.value })}
                    placeholder="실천 사례 제목"
                    className="flex-1 rounded border border-[#D6D2C4] bg-white px-2.5 py-1.5 text-sm font-bold text-[#1C1B18]"
                  />
                  <button
                    type="button"
                    aria-label={`실천 사례 ${idx + 1} 삭제`}
                    onClick={() =>
                      patchReport((prev) => ({
                        ...prev,
                        classroomApplicationCases: prev.classroomApplicationCases.filter(
                          (_, i) => i !== idx,
                        ),
                      }))
                    }
                    className="no-print rounded p-1.5 text-[#5C5A52] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <textarea
                    rows={2}
                    aria-label={`실천 사례 ${idx + 1} 적용 내용`}
                    value={item.description}
                    onChange={(e) => handleUpdateCase(idx, { description: e.target.value })}
                    placeholder="수업·평가 적용 내용"
                    className="w-full rounded border border-[#E2DFD5] bg-white p-2 text-xs leading-relaxed"
                  />
                  <textarea
                    rows={2}
                    aria-label={`실천 사례 ${idx + 1} 교육적 효과`}
                    value={item.impact}
                    onChange={(e) => handleUpdateCase(idx, { impact: e.target.value })}
                    placeholder="학생 변화 및 교육적 효과"
                    className="w-full rounded border border-[#E2DFD5] bg-white p-2 text-xs leading-relaxed"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 4: Budget Review */}
        <div className="space-y-2">
          <label htmlFor={`${baseId}-budrev`} className="block text-sm font-bold text-[#1C1B18]">
            4. 지원금 예산 집행 총평
          </label>
          <textarea
            id={`${baseId}-budrev`}
            rows={3}
            value={finalReport?.budgetExecutionReview ?? ''}
            onChange={(e) =>
              patchReport((prev) => ({ ...prev, budgetExecutionReview: e.target.value }))
            }
            className="w-full rounded-xl border border-[#E2DFD5] bg-[#FDFCF9] p-3 text-sm leading-relaxed text-[#1C1B18]"
          />
        </div>

        {/* Section 5: Member Training Hours Ledger */}
        <MemberHoursCard audit={audit} />

        {/* Section 6 & 7: Reflections & Next Year Suggestions */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor={`${baseId}-ref`} className="block text-sm font-bold text-[#1C1B18]">
              5. 운영 성찰 및 보완 과제
            </label>
            <textarea
              id={`${baseId}-ref`}
              rows={4}
              value={(finalReport?.reflectionsAndChallenges ?? []).join('\n')}
              onChange={(e) =>
                patchReport((prev) => ({
                  ...prev,
                  reflectionsAndChallenges: e.target.value
                    .split('\n')
                    .filter((l) => l.trim() !== ''),
                }))
              }
              className="w-full rounded-xl border border-[#E2DFD5] bg-[#FDFCF9] p-3 text-xs leading-relaxed text-[#1C1B18]"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor={`${baseId}-next`} className="block text-sm font-bold text-[#1C1B18]">
              6. 차년도 발전 방안 및 제언
            </label>
            <textarea
              id={`${baseId}-next`}
              rows={4}
              value={(finalReport?.nextYearSuggestions ?? []).join('\n')}
              onChange={(e) =>
                patchReport((prev) => ({
                  ...prev,
                  nextYearSuggestions: e.target.value.split('\n').filter((l) => l.trim() !== ''),
                }))
              }
              className="w-full rounded-xl border border-[#E2DFD5] bg-[#FDFCF9] p-3 text-xs leading-relaxed text-[#1C1B18]"
            />
          </div>
        </div>
      </article>
    </div>
  );
}
