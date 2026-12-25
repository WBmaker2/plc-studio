import { useEffect, useId, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Presentation,
  X,
} from 'lucide-react';
import { formatKRW } from '../../services/budget/plcBudgetEngine';
import { exportPresentationPptx } from '../../services/export/pptxDeckBuilder';
import type { BudgetAuditReport, PlcWorkspaceData } from '../../types/plc';

interface PresentationDeckModalProps {
  open: boolean;
  onClose: () => void;
  workspace: PlcWorkspaceData;
  audit: BudgetAuditReport;
}

export function PresentationDeckModal({
  open,
  onClose,
  workspace,
  audit,
}: PresentationDeckModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [slideIdx, setSlideIdx] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const { config, logs, finalReport } = workspace;
  const totalSlides = 5;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setSlideIdx(0);
      setExportMessage(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setSlideIdx((prev) => Math.min(totalSlides - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setSlideIdx((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleExportPptx = async () => {
    setIsExporting(true);
    setExportMessage(null);
    try {
      const filename = await exportPresentationPptx(workspace, audit);
      setExportMessage(`파워포인트(${filename}) 다운로드를 시작했습니다.`);
    } catch (err) {
      setExportMessage(err instanceof Error ? err.message : '.pptx 생성 중 오류가 발생했습니다.');
    } finally {
      setIsExporting(false);
    }
  };

  const cases =
    finalReport && finalReport.classroomApplicationCases.length > 0
      ? finalReport.classroomApplicationCases.slice(0, 3)
      : logs.slice(0, 3).map((l) => ({
          title: l.topic,
          description: l.formalSummary || l.rawMemo,
          impact: l.actionItems[0] || '학생 주도성 신장 및 수업 전문성 강화',
        }));

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      style={{ maxWidth: 'min(96vw, 1020px)' }}
      {...({ closedby: 'any' } as Record<string, unknown>)}
    >
      <div className="w-[min(96vw,1020px)] rounded-2xl border border-[#E2DFD5] bg-[#1C1B18] text-white shadow-2xl overflow-hidden">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
          <div className="flex items-center gap-2">
            <Presentation className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h1 id={titleId} className="text-sm font-bold">
              연말 성과 나눔회 16:9 발표 슬라이드 ({slideIdx + 1} / {totalSlides})
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportPptx}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4D3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#27634C] disabled:opacity-60 cursor-pointer"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>파워포인트(.pptx) 다운로드</span>
            </button>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="닫기"
              className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {exportMessage && (
          <div className="bg-emerald-900/60 px-5 py-2 text-xs text-emerald-100">
            {exportMessage}
          </div>
        )}

        {/* 16:9 Slide Stage */}
        <div className="p-4 sm:p-6">
          <div className="aspect-[16/9] w-full overflow-hidden rounded-xl border border-white/15 bg-[#F6F5F1] text-[#1C1B18] shadow-xl flex flex-col">
            {slideIdx === 0 && (
              <div className="flex-1 bg-[#1E4D3B] text-white p-8 sm:p-12 flex flex-col justify-between">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-emerald-200 tracking-wide">
                    {config.schoolName || 'OO학교'} · {config.categoryType}
                  </p>
                  <h2 className="mt-4 text-2xl sm:text-4xl font-extrabold leading-tight">
                    {config.academicYear}학년도
                    <br />
                    {config.communityName || '전문적 학습공동체'}
                  </h2>
                  <p className="mt-4 max-w-2xl text-sm sm:text-lg text-emerald-100 leading-relaxed">
                    {config.researchTopic}
                  </p>
                </div>
                <div className="flex flex-wrap gap-4 border-t border-white/20 pt-4 text-xs sm:text-sm text-emerald-100 tabular-nums">
                  <span>운영 기간: {config.operatingPeriod}</span>
                  <span>참여 교원: {config.members.length}명</span>
                  <span>
                    누적 실적: {audit.totalSessions}회 ({audit.totalHours}시간)
                  </span>
                </div>
              </div>
            )}

            {slideIdx === 1 && (
              <div className="flex-1 p-6 sm:p-10 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-bold text-[#1E4D3B] uppercase tracking-wider">01 · Overview</p>
                  <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#1C1B18]">
                    연간 운영 실적 및 총평
                  </h2>
                  <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                    {[
                      ['총 활동 실적', `${audit.totalSessions}회 (${audit.totalHours}h)`],
                      ['직무연수 이수', `${audit.qualifiedMemberCount}/${audit.memberHours.length}명`],
                      ['예산 집행률', `${audit.executionRatePercent.toFixed(1)}%`],
                      ['집행 잔액', formatKRW(audit.totalRemaining)],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-xl border border-[#E2DFD5] bg-white p-4 text-center">
                        <p className="text-[11px] text-[#5C5A52]">{k}</p>
                        <p className="mt-1 text-base sm:text-lg font-extrabold text-[#1E4D3B]">{v}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-5 rounded-xl border border-[#E2DFD5] bg-white p-5">
                    <p className="text-xs font-bold text-[#1E4D3B] mb-2">연간 운영 총평</p>
                    <p className="text-xs sm:text-sm leading-relaxed text-[#1C1B18]">
                      {finalReport?.executiveSummary ||
                        `${config.academicYear}학년도 동안 총 ${audit.totalSessions}회(${audit.totalHours}시간)의 정기 협의회 및 수업 나눔을 운영하며 교육과정·수업·평가 전문성을 신장하였습니다.`}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {slideIdx === 2 && (
              <div className="flex-1 p-6 sm:p-10 flex flex-col">
                <p className="text-xs font-bold text-[#1E4D3B] uppercase tracking-wider">02 · Timeline</p>
                <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#1C1B18]">
                  월별 주요 활동 발자취 ({logs.length}회)
                </h2>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto">
                  {logs.slice(0, 6).map((l) => (
                    <div
                      key={l.id}
                      className="rounded-xl border border-[#E2DFD5] bg-white p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#1E4D3B]">제{l.sessionNumber}회차</span>
                        <span className="text-[#5C5A52] tabular-nums">
                          {l.date} · {l.durationHours}h
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-[#1C1B18] line-clamp-1">
                        {l.topic}
                      </p>
                      <p className="text-[11px] text-[#5C5A52] line-clamp-2">
                        {l.formalSummary || l.rawMemo}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {slideIdx === 3 && (
              <div className="flex-1 p-6 sm:p-10 flex flex-col">
                <p className="text-xs font-bold text-[#1E4D3B] uppercase tracking-wider">03 · Impact</p>
                <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#1C1B18]">
                  수업·평가 적용 실천 사례
                </h2>
                <div className="mt-4 space-y-3 overflow-y-auto">
                  {cases.map((c, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#E2DFD5] bg-white p-4 space-y-1"
                    >
                      <p className="text-sm font-bold text-[#1E4D3B]">
                        {idx + 1}. {c.title}
                      </p>
                      <p className="text-xs text-[#1C1B18] leading-relaxed">{c.description}</p>
                      <p className="text-xs font-semibold text-emerald-800">▶ 효과: {c.impact}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {slideIdx === 4 && (
              <div className="flex-1 p-6 sm:p-10 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-bold text-[#1E4D3B] uppercase tracking-wider">
                    04 · Budget &amp; Next Year
                  </p>
                  <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#1C1B18]">
                    예산 집행 총괄 및 차년도 발전 방안
                  </h2>
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-[#E2DFD5] bg-white p-4 space-y-2 text-xs tabular-nums">
                      <p className="font-bold text-[#1E4D3B]">목별 집행 현황</p>
                      {audit.categorySummaries.map((c) => (
                        <div key={c.category} className="flex justify-between">
                          <span>{c.label}</span>
                          <span className="font-bold">
                            {formatKRW(c.spent)} ({c.executionRatePercent.toFixed(0)}%)
                          </span>
                        </div>
                      ))}
                      <div className="border-t border-[#EEECE4] pt-2 flex justify-between font-extrabold text-[#1E4D3B]">
                        <span>총계 ({audit.executionRatePercent.toFixed(1)}%)</span>
                        <span>{formatKRW(audit.totalSpent)}</span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E2DFD5] bg-white p-4 space-y-2 text-xs">
                      <p className="font-bold text-[#1E4D3B]">차년도 발전 방안 및 제언</p>
                      <ul className="space-y-1.5 leading-relaxed text-[#1C1B18]">
                        {(finalReport?.nextYearSuggestions.length
                          ? finalReport.nextYearSuggestions
                          : ['연간 수업·평가 자료를 교내 아카이브로 확산하여 차년도 공동체 운영에 환류']
                        ).map((s, idx) => (
                          <li key={idx}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Footer */}
        <div className="flex items-center justify-between border-t border-white/10 px-5 py-3 text-xs">
          <button
            type="button"
            disabled={slideIdx === 0}
            onClick={() => setSlideIdx((p) => Math.max(0, p - 1))}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            이전 슬라이드
          </button>

          <div className="flex items-center gap-1.5">
            {Array.from({ length: totalSlides }, (_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`${idx + 1}번 슬라이드로 이동`}
                onClick={() => setSlideIdx(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === slideIdx ? 'w-6 bg-emerald-400' : 'w-2 bg-white/30'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            disabled={slideIdx === totalSlides - 1}
            onClick={() => setSlideIdx((p) => Math.min(totalSlides - 1, p + 1))}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20 disabled:opacity-40 cursor-pointer"
          >
            다음 슬라이드
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </dialog>
  );
}
