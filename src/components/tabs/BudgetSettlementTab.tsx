import { Fragment, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  FileDown,
  FileImage,
  FileSpreadsheet,
  Loader2,
  Plus,
  SearchCheck,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  buildEdufineAnnualSettlementDraft,
  buildEdufineReceiptDraft,
} from '../../services/budget/edufineDraftBuilder';
import { calculateLecturerTax } from '../../services/budget/lecturerTaxCalculator';
import { formatKRW } from '../../services/budget/plcBudgetEngine';
import { runPreAuditCheck } from '../../services/budget/preAuditChecker';
import { zoomRereadReceiptWithCodeExecution } from '../../services/gemini/plcPipeline';
import {
  BUDGET_CATEGORIES,
  BUDGET_CATEGORY_COLORS,
  BUDGET_CATEGORY_LABELS,
  type ActivitySessionLog,
  type BudgetAuditReport,
  type BudgetCategory,
  type ParsedReceipt,
  type PlcConfig,
  type ReceiptItem,
} from '../../types/plc';
import { BudgetDonutChart } from '../budget/BudgetDonutChart';
import { PreAuditScoreCard } from '../budget/PreAuditScoreCard';

interface BudgetSettlementTabProps {
  config: PlcConfig;
  logs: ActivitySessionLog[];
  receipts: ParsedReceipt[];
  audit: BudgetAuditReport;
  apiKey: string;
  onAddReceipts: (receipts: ParsedReceipt[]) => void;
  onUpdateReceipt: (id: string, updater: (prev: ParsedReceipt) => ParsedReceipt) => void;
  onDeleteReceipt: (id: string) => void;
  onOpenMaskingModal: () => void;
  onDownloadBudgetHwpx: () => void;
  onDownloadEvidenceHwpx: () => void;
  onDownloadCsv: () => void;
  onOpenApiKeyModal: () => void;
}

type FilterOption = 'ALL' | BudgetCategory | 'ALERTS';

export function BudgetSettlementTab({
  config,
  logs,
  receipts,
  audit,
  apiKey,
  onAddReceipts,
  onUpdateReceipt,
  onDeleteReceipt,
  onOpenMaskingModal,
  onDownloadBudgetHwpx,
  onDownloadEvidenceHwpx,
  onDownloadCsv,
  onOpenApiKeyModal,
}: BudgetSettlementTabProps) {
  const tableTitleId = useId();
  const [filter, setFilter] = useState<FilterOption>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [zoomingId, setZoomingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setStatusMsg(`${label}을(를) 클립보드에 복사했습니다. K-에듀파인 기안기에 바로 붙여넣으세요.`);
      setErrorMsg(null);
    } catch {
      setErrorMsg('클립보드 복사에 실패했습니다. 브라우저 권한을 확인해 주세요.');
    }
  };

  const preAudit = useMemo(
    () => runPreAuditCheck(logs, receipts, audit),
    [logs, receipts, audit],
  );

  const filteredReceipts = useMemo(() => {
    const sorted = [...receipts].sort((a, b) => a.receiptDate.localeCompare(b.receiptDate));
    if (filter === 'ALL') return sorted;
    if (filter === 'ALERTS') {
      return sorted.filter((r) => (audit.receiptAudits[r.id]?.violations.length ?? 0) > 0);
    }
    return sorted.filter((r) => r.budgetCategory === filter);
  }, [receipts, filter, audit.receiptAudits]);

  const handleAddManualReceipt = () => {
    const latestSession = logs[logs.length - 1];
    const newReceipt: ParsedReceipt = {
      id: `rcpt-manual-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      sessionId: latestSession?.id,
      receiptDate: latestSession?.date ?? new Date().toISOString().slice(0, 10),
      merchantName: '신규 영수증 (상호 입력)',
      budgetCategory: 'REFRESHMENT',
      items: [{ name: '협의회 다과', quantity: 1, unitPrice: 25_000, lineTotal: 25_000 }],
      totalAmount: 25_000,
      ocrConfidence: 'HIGH',
      verified: true,
      memo: '직접 입력',
      createdAt: new Date().toISOString(),
    };
    onAddReceipts([newReceipt]);
    setExpandedId(newReceipt.id);
    setFilter('ALL');
  };

  const handleZoomReread = async (receipt: ParsedReceipt) => {
    if (!receipt.maskedImageDataUrl) {
      setErrorMsg('마스킹된 영수증 이미지가 첨부된 건에서만 Zoom 재판독을 실행할 수 있습니다.');
      return;
    }
    if (!apiKey.trim()) {
      setErrorMsg('Zoom 재판독에는 Gemini API 키가 필요합니다.');
      return;
    }

    setZoomingId(receipt.id);
    setErrorMsg(null);
    setStatusMsg('Stage 2-Zoom: Code Execution으로 영수증 숫자 확대 재판독 중...');

    try {
      const base64Jpeg = receipt.maskedImageDataUrl.split(',')[1] ?? '';
      const rAudit = audit.receiptAudits[receipt.id];
      const reread = await zoomRereadReceiptWithCodeExecution(
        apiKey,
        {
          receiptId: receipt.id,
          sessionLabel: rAudit?.sessionLabel ?? '미연동',
          maskedBase64Jpeg: base64Jpeg,
        },
        (msg) => setStatusMsg(msg),
      );

      onUpdateReceipt(receipt.id, (prev) => ({
        ...prev,
        receiptDate: reread.receiptDate,
        merchantName: reread.merchantName,
        budgetCategory: reread.budgetCategory,
        items: reread.items,
        totalAmount: reread.totalAmount,
        ocrConfidence: reread.ocrConfidence,
        zoomedByCodeExecution: true,
        memo: reread.notes ?? prev.memo,
        verified: reread.ocrConfidence === 'HIGH',
      }));
      setStatusMsg(`[${reread.merchantName}] Zoom 정밀 재판독 및 합계 검산이 완료되었습니다.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Zoom 재판독 중 오류가 발생했습니다.');
      setStatusMsg(null);
    } finally {
      setZoomingId(null);
    }
  };

  const updateReceiptItem = (
    receiptId: string,
    itemIndex: number,
    patch: Partial<ReceiptItem>,
  ) => {
    onUpdateReceipt(receiptId, (prev) => {
      const nextItems = prev.items.map((item, idx) => {
        if (idx !== itemIndex) return item;
        const merged = { ...item, ...patch };
        if (patch.quantity !== undefined || patch.unitPrice !== undefined) {
          merged.lineTotal = Math.max(0, Math.trunc(merged.quantity) * Math.trunc(merged.unitPrice));
        }
        return merged;
      });
      return { ...prev, items: nextItems };
    });
  };

  const syncTotalFromItems = (receipt: ParsedReceipt) => {
    const sum = receipt.items.reduce((acc, i) => acc + Math.max(0, Math.trunc(i.lineTotal)), 0);
    onUpdateReceipt(receipt.id, (prev) => ({ ...prev, totalAmount: sum }));
  };

  return (
    <div className="space-y-5">
      {/* Compliance & Real-Time Deterministic Audit Banner */}
      {audit.violations.length > 0 ? (
        <section
          role="alert"
          className={`rounded-2xl border p-4 shadow-2xs space-y-2 ${
            audit.errorCount > 0
              ? 'border-red-300 bg-red-50/90 text-red-950'
              : 'border-amber-300 bg-amber-50/90 text-amber-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle
                className={`h-4 w-4 ${audit.errorCount > 0 ? 'text-red-600' : 'text-amber-600'}`}
                aria-hidden="true"
              />
              <span>
                지원금 집행 규정 검산 경보 — 위반 {audit.errorCount}건 · 주의 {audit.warningCount}건
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFilter('ALERTS')}
              className="no-print rounded-lg bg-white/90 px-2.5 py-1 text-xs font-semibold text-red-800 border border-red-200 hover:bg-white cursor-pointer"
            >
              경보 영수증만 보기
            </button>
          </div>
          <ul className="space-y-1 text-xs leading-relaxed">
            {audit.violations.map((v, idx) => (
              <li key={`${v.code}-${v.receiptId ?? idx}`} className="flex items-start gap-2">
                <span
                  className={`mt-0.5 inline-flex shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    v.severity === 'error'
                      ? 'bg-red-700 text-white'
                      : 'bg-amber-600 text-white'
                  }`}
                >
                  {v.severity === 'error' ? '규정위반' : '확인필요'}
                </span>
                <span>
                  <strong className="font-semibold">{v.message}</strong> — {v.detail}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-5 py-3.5 text-xs text-emerald-950">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              <strong>1원 단위 예산·규정 검산 통과:</strong> 1인당 협의비 상한(
              {formatKRW(audit.maxRefreshmentPerPerson)}) · 협의비 비중(
              {audit.refreshmentRatioPercent.toFixed(1)}% / {audit.maxRefreshmentRatioPercent}%) · 잔액(
              {formatKRW(audit.totalRemaining)}) 모두 적합합니다.
            </span>
          </div>
          <span className="font-semibold text-emerald-800 tabular-nums">
            영수증 {receipts.length}건 검증 완료
          </span>
        </section>
      )}

      {/* Pre-Audit Risk Score Card (활동록-영수증 일자 괴리 · 증빙 첨부율 · 반려 위험도) */}
      <PreAuditScoreCard preAudit={preAudit} />

      {/* Analytics Row: Extracted SVG Donut Chart + Category Progress Bars */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <BudgetDonutChart audit={audit} />

        {/* Category Execution Gauges */}
        <section className="lg:col-span-7 rounded-2xl border border-[#E2DFD5] bg-white p-5 shadow-2xs space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1C1B18]">목별 배정액 · 집행액 · 잔액 현황</h2>
            <span className="text-xs font-semibold tabular-nums text-[#1E4D3B]">
              총 집행 {formatKRW(audit.totalSpent)} / 잔액 {formatKRW(audit.totalRemaining)}
            </span>
          </div>

          <div className="space-y-3">
            {audit.categorySummaries.map((cat) => {
              const barWidth = Math.min(100, Math.max(0, cat.executionRatePercent));
              return (
                <div key={cat.category} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs tabular-nums">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#1C1B18]">{cat.label}</span>
                      <span className="text-[11px] text-[#5C5A52]">({cat.receiptCount}건)</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[#5C5A52]">배정 {formatKRW(cat.allocated)}</span>
                      <span className="font-bold text-[#1C1B18]">집행 {formatKRW(cat.spent)}</span>
                      <span
                        className={`font-semibold ${
                          cat.remaining < 0 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        잔액 {formatKRW(cat.remaining)}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEECE4]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${barWidth}%`,
                        backgroundColor: cat.isOverBudget
                          ? '#B91C1C'
                          : BUDGET_CATEGORY_COLORS[cat.category],
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Action Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2DFD5] bg-white px-5 py-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenMaskingModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4D3B] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#163B2D] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            영수증 마스킹 업로드 &amp; 배치 OCR
          </button>
          <button
            type="button"
            onClick={handleAddManualReceipt}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            영수증 수동 추가
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              handleCopyText(
                buildEdufineAnnualSettlementDraft(config, audit),
                '연말 정산 보고 기안문',
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
          >
            <ClipboardCopy className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
            정산 기안문 복사
          </button>
          <button
            type="button"
            onClick={onDownloadBudgetHwpx}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
            3_예산정산서.hwpx
          </button>
          <button
            type="button"
            onClick={onDownloadEvidenceHwpx}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
          >
            <FileImage className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
            5_영수증_증빙철.hwpx
          </button>
          <button
            type="button"
            onClick={onDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            에듀파인 CSV
          </button>
        </div>
      </div>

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

      {/* Filter Pills */}
      <div className="no-print flex flex-wrap items-center gap-1.5" role="group" aria-label="영수증 예산목 필터">
        {(
          [
            ['ALL', `전체 (${receipts.length})`],
            ...BUDGET_CATEGORIES.map((c) => [c, BUDGET_CATEGORY_LABELS[c]]),
            ['ALERTS', `규정위반·확인필요 (${audit.violations.filter((v) => v.receiptId).length})`],
          ] as [FilterOption, string][]
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setFilter(val)}
            aria-pressed={filter === val}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              filter === val
                ? 'bg-[#1C1B18] text-white'
                : 'border border-[#E2DFD5] bg-white text-[#5C5A52] hover:bg-[#FAF9F5]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Responsive Settlement Table */}
      <section className="rounded-2xl border border-[#E2DFD5] bg-white shadow-2xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#EEECE4] px-5 py-3">
          <h2 id={tableTitleId} className="text-sm font-bold text-[#1C1B18]">
            영수증 상세 집행 대장 (인라인 수정 시 1원 단위 즉시 재검산)
          </h2>
          <span className="text-xs text-[#5C5A52] tabular-nums">
            표시 {filteredReceipts.length}건
          </span>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby={tableTitleId}
          className="table-wrapper responsive-stack max-h-[620px]"
        >
          <table className="text-xs">
            <thead className="bg-[#EAF1EE] text-[#1C1B18]">
              <tr>
                <th scope="col" className="px-3 py-2.5 text-left font-bold w-28">집행일자</th>
                <th scope="col" className="px-3 py-2.5 text-left font-bold w-32">예산 목</th>
                <th scope="col" className="px-3 py-2.5 text-left font-bold w-40">연동 활동 / 인원</th>
                <th scope="col" className="px-3 py-2.5 text-left font-bold">상호명 및 품목</th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold w-32">집행액(원)</th>
                <th scope="col" className="px-3 py-2.5 text-center font-bold w-36">1인당·규정 검산</th>
                <th scope="col" className="no-print px-3 py-2.5 text-center font-bold w-24">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEECE4]">
              {filteredReceipts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#5C5A52]">
                    조건에 해당하는 영수증이 없습니다.
                  </td>
                </tr>
              ) : (
                filteredReceipts.map((receipt) => {
                  const rAudit = audit.receiptAudits[receipt.id];
                  const isExpanded = expandedId === receipt.id;
                  const hasError = rAudit?.violations.some((v) => v.severity === 'error');
                  const hasWarn = rAudit?.violations.some((v) => v.severity === 'warning');

                  return (
                    <Fragment key={receipt.id}>
                      <tr
                        className={`ledger-main-row align-middle transition ${
                          hasError
                            ? 'bg-red-50/70'
                            : hasWarn
                              ? 'bg-amber-50/40'
                              : 'bg-white hover:bg-[#FAF9F5]'
                        }`}
                      >
                        <td data-label="집행일자" className="px-2.5 py-2">
                          <input
                            type="date"
                            aria-label="집행일자"
                            value={receipt.receiptDate}
                            onChange={(e) =>
                              onUpdateReceipt(receipt.id, (prev) => ({
                                ...prev,
                                receiptDate: e.target.value,
                              }))
                            }
                            className="w-full rounded border border-[#E2DFD5] bg-white px-1.5 py-1 text-[11px] tabular-nums"
                          />
                        </td>

                        <td className="px-2.5 py-2">
                          <select
                            aria-label="예산 목"
                            value={receipt.budgetCategory}
                            onChange={(e) =>
                              onUpdateReceipt(receipt.id, (prev) => ({
                                ...prev,
                                budgetCategory: e.target.value as BudgetCategory,
                              }))
                            }
                            className="w-full rounded border border-[#E2DFD5] bg-white px-1.5 py-1 text-[11px] font-semibold"
                          >
                            {BUDGET_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {BUDGET_CATEGORY_LABELS[cat]}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-2.5 py-2 space-y-1">
                          <select
                            aria-label="연동 활동록"
                            value={receipt.sessionId ?? ''}
                            onChange={(e) =>
                              onUpdateReceipt(receipt.id, (prev) => ({
                                ...prev,
                                sessionId: e.target.value || undefined,
                              }))
                            }
                            className="w-full rounded border border-[#E2DFD5] bg-white px-1.5 py-1 text-[11px]"
                          >
                            <option value="">미연동 (인원 직접입력)</option>
                            {logs.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.sessionNumber}회차 ({l.attendeeCount}명)
                              </option>
                            ))}
                          </select>
                          {receipt.budgetCategory === 'REFRESHMENT' && (
                            <div className="flex items-center gap-1 text-[10px] text-[#5C5A52]">
                              <span>인원:</span>
                              <input
                                type="number"
                                min={1}
                                aria-label="협의비 참석 인원"
                                value={receipt.attendeeCountOverride ?? rAudit?.attendeeCount ?? ''}
                                onChange={(e) =>
                                  onUpdateReceipt(receipt.id, (prev) => ({
                                    ...prev,
                                    attendeeCountOverride: e.target.value
                                      ? Math.max(1, Math.trunc(Number(e.target.value)))
                                      : undefined,
                                  }))
                                }
                                placeholder="명"
                                className="w-12 rounded border border-[#D6D2C4] bg-white px-1 py-0.5 text-center tabular-nums"
                              />
                              <span>명</span>
                            </div>
                          )}
                        </td>

                        <td className="px-2.5 py-2">
                          <input
                            type="text"
                            aria-label="상호명"
                            value={receipt.merchantName}
                            onChange={(e) =>
                              onUpdateReceipt(receipt.id, (prev) => ({
                                ...prev,
                                merchantName: e.target.value,
                              }))
                            }
                            className="w-full rounded border border-transparent hover:border-[#D6D2C4] focus:border-[#1E4D3B] bg-transparent px-1.5 py-0.5 font-bold text-[#1C1B18]"
                          />
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 px-1.5 text-[11px] text-[#5C5A52]">
                            <span className="truncate max-w-[230px]">
                              {receipt.items.length > 0
                                ? receipt.items.map((i) => `${i.name}(${i.quantity})`).join(', ')
                                : receipt.memo || '세부 품목 미기재'}
                            </span>
                            {receipt.maskedImageDataUrl && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-[#EAF1EE] px-1.5 py-0.5 text-[10px] font-semibold text-[#1E4D3B]">
                                <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                                마스킹첨부
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-2.5 py-2 text-right">
                          <input
                            type="number"
                            min={0}
                            step={100}
                            aria-label="집행액"
                            value={receipt.totalAmount}
                            onChange={(e) =>
                              onUpdateReceipt(receipt.id, (prev) => ({
                                ...prev,
                                totalAmount: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                              }))
                            }
                            className="w-28 rounded border border-[#D6D2C4] bg-white px-2 py-1 text-right font-bold text-[#1C1B18] tabular-nums"
                          />
                        </td>

                        <td className="px-2.5 py-2 text-center tabular-nums">
                          {rAudit?.isRefreshmentPerPersonExceeded ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-700 px-2.5 py-1 text-[11px] font-bold text-white">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              {formatKRW(rAudit.perPersonAmount ?? 0)}/인 초과
                            </span>
                          ) : receipt.budgetCategory === 'REFRESHMENT' &&
                            rAudit?.perPersonAmount !== null ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-900">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              {formatKRW(rAudit.perPersonAmount)}/인 적합
                            </span>
                          ) : !rAudit?.itemsMatchTotal ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-900">
                              품목합계 불일치
                            </span>
                          ) : receipt.ocrConfidence === 'LOW_CHECK_NEEDED' && !receipt.verified ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-900">
                              OCR 확인필요
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F6F5F1] px-2.5 py-1 text-[11px] font-medium text-[#1E4D3B]">
                              적합
                            </span>
                          )}
                        </td>

                        <td data-label="관리" className="no-print px-2 py-2 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(
                                  buildEdufineReceiptDraft(config, receipt, rAudit),
                                  `[${receipt.merchantName}] K-에듀파인 품의문`,
                                )
                              }
                              title="K-에듀파인 품의서 기안문 복사"
                              aria-label={`${receipt.merchantName} 에듀파인 품의문 복사`}
                              className="rounded p-1.5 text-[#5C5A52] hover:bg-[#EAF1EE] hover:text-[#1E4D3B] cursor-pointer"
                            >
                              <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : receipt.id)}
                              aria-expanded={isExpanded}
                              aria-label="세부 품목 열기"
                              className="rounded p-1.5 text-[#5C5A52] hover:bg-[#EEECE4] hover:text-[#1C1B18] cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteReceipt(receipt.id)}
                              aria-label={`${receipt.merchantName} 삭제`}
                              className="rounded p-1.5 text-[#5C5A52] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded inline item editor & masked receipt preview */}
                      {isExpanded && (
                        <tr className="bg-[#FAF9F5]">
                          <td colSpan={7} className="p-4">
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                              <div className="lg:col-span-8 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-[#1C1B18]">
                                    세부 품목 인라인 검산 (품목 합계: {formatKRW(rAudit?.itemsSum ?? 0)})
                                  </span>
                                  <div className="flex items-center gap-2">
                                    {!rAudit?.itemsMatchTotal && (
                                      <button
                                        type="button"
                                        onClick={() => syncTotalFromItems(receipt)}
                                        className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer"
                                      >
                                        품목 합계로 총액 맞추기
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateReceipt(receipt.id, (prev) => ({
                                          ...prev,
                                          items: [
                                            ...prev.items,
                                            { name: '새 품목', quantity: 1, unitPrice: 0, lineTotal: 0 },
                                          ],
                                        }))
                                      }
                                      className="rounded-md border border-[#D6D2C4] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1C1B18] cursor-pointer"
                                    >
                                      + 품목 추가
                                    </button>
                                  </div>
                                </div>

                                <div className="space-y-1.5">
                                  {receipt.items.map((item, idx) => (
                                    <div
                                      key={idx}
                                      className="grid grid-cols-12 items-center gap-1.5 rounded-lg border border-[#E2DFD5] bg-white p-2"
                                    >
                                      <input
                                        type="text"
                                        aria-label="품목명"
                                        value={item.name}
                                        onChange={(e) =>
                                          updateReceiptItem(receipt.id, idx, { name: e.target.value })
                                        }
                                        className="col-span-5 rounded border border-[#E2DFD5] px-2 py-1 text-xs"
                                      />
                                      <input
                                        type="number"
                                        min={1}
                                        aria-label="수량"
                                        value={item.quantity}
                                        onChange={(e) =>
                                          updateReceiptItem(receipt.id, idx, {
                                            quantity: Math.max(1, Math.trunc(Number(e.target.value) || 1)),
                                          })
                                        }
                                        className="col-span-2 rounded border border-[#E2DFD5] px-2 py-1 text-right text-xs tabular-nums"
                                      />
                                      <input
                                        type="number"
                                        min={0}
                                        aria-label="단가"
                                        value={item.unitPrice}
                                        onChange={(e) =>
                                          updateReceiptItem(receipt.id, idx, {
                                            unitPrice: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                                          })
                                        }
                                        className="col-span-2 rounded border border-[#E2DFD5] px-2 py-1 text-right text-xs tabular-nums"
                                      />
                                      <span className="col-span-2 text-right font-bold text-[#1C1B18] tabular-nums pr-1">
                                        {formatKRW(item.lineTotal)}
                                      </span>
                                      <button
                                        type="button"
                                        aria-label="품목 삭제"
                                        onClick={() =>
                                          onUpdateReceipt(receipt.id, (prev) => ({
                                            ...prev,
                                            items: prev.items.filter((_, i) => i !== idx),
                                          }))
                                        }
                                        className="col-span-1 flex justify-center text-[#5C5A52] hover:text-red-700 cursor-pointer"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </div>
                                  ))}
                                </div>

                                <div className="flex flex-wrap items-center gap-3 pt-1">
                                  <input
                                    type="text"
                                    value={receipt.memo ?? ''}
                                    onChange={(e) =>
                                      onUpdateReceipt(receipt.id, (prev) => ({
                                        ...prev,
                                        memo: e.target.value,
                                      }))
                                    }
                                    placeholder="비고 메모 입력"
                                    className="flex-1 rounded-lg border border-[#D6D2C4] bg-white px-2.5 py-1.5 text-xs"
                                  />
                                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1B18] cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={receipt.verified}
                                      onChange={(e) =>
                                        onUpdateReceipt(receipt.id, (prev) => ({
                                          ...prev,
                                          verified: e.target.checked,
                                        }))
                                      }
                                      className="accent-[#1E4D3B]"
                                    />
                                    직접 확인 완료
                                  </label>
                                </div>

                                {/* 외부강사비 기타소득 원천징수(8.8%) 자동 계산 카드 */}
                                {receipt.budgetCategory === 'LECTURER' && (() => {
                                  const tax = calculateLecturerTax(receipt.totalAmount);
                                  return (
                                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-950 space-y-1 tabular-nums">
                                      <p className="font-bold text-indigo-900">
                                        외부강사 기타소득 원천징수(8.8%) 참고 검산
                                      </p>
                                      {tax.isTaxExempt ? (
                                        <p>
                                          총 강사료 <strong>{formatKRW(tax.grossAmount)}</strong>은 125,000원 이하(기타소득금액 50,000원 이하)로{' '}
                                          <strong>과세최저한 원천징수 면제</strong> → 강사 실지급액{' '}
                                          <strong>{formatKRW(tax.netPayment)}</strong>
                                        </p>
                                      ) : (
                                        <p>
                                          총액 <strong>{formatKRW(tax.grossAmount)}</strong> − 원천징수{' '}
                                          <strong>{formatKRW(tax.totalTaxWithheld)}</strong> (소득세{' '}
                                          {formatKRW(tax.incomeTax)} + 지방소득세 {formatKRW(tax.localIncomeTax)}) ={' '}
                                          <strong className="text-[#1E4D3B]">
                                            강사 실지급액 {formatKRW(tax.netPayment)}
                                          </strong>
                                        </p>
                                      )}
                                      <p className="text-[10px] text-indigo-800/80">
                                        ※ 원단위 절사 적용 참고 검산이며, 최종 원천징수 신고는 학교 행정실 기준을 따릅니다.
                                      </p>
                                    </div>
                                  );
                                })()}
                              </div>

                              {/* Masked image preview + Zoom Re-read */}
                              <div className="lg:col-span-4 space-y-2 rounded-xl border border-[#E2DFD5] bg-white p-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-bold text-[#1C1B18]">
                                    마스킹 영수증 이미지
                                  </span>
                                  {receipt.maskedImageDataUrl && (
                                    <button
                                      type="button"
                                      disabled={zoomingId === receipt.id}
                                      onClick={() => handleZoomReread(receipt)}
                                      className="inline-flex items-center gap-1 rounded-md bg-[#1E4D3B] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#163B2D] disabled:opacity-60 cursor-pointer"
                                    >
                                      {zoomingId === receipt.id ? (
                                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                      ) : (
                                        <SearchCheck className="h-3 w-3" aria-hidden="true" />
                                      )}
                                      Zoom 정밀 재판독
                                    </button>
                                  )}
                                </div>
                                {receipt.maskedImageDataUrl ? (
                                  <img
                                    src={receipt.maskedImageDataUrl}
                                    alt={`${receipt.merchantName} 마스킹 영수증`}
                                    className="max-h-52 w-full rounded-lg border border-[#EEECE4] object-contain bg-[#FAF9F5]"
                                  />
                                ) : (
                                  <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-[#D6D2C4] bg-[#FAF9F5] text-[11px] text-[#5C5A52]">
                                    첨부된 영수증 사진 없음 (수동 입력)
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
