import { useMemo } from 'react';
import { formatKRW } from '../../services/budget/plcBudgetEngine';
import { BUDGET_CATEGORY_COLORS, type BudgetAuditReport } from '../../types/plc';

interface BudgetDonutChartProps {
  audit: BudgetAuditReport;
}

export function BudgetDonutChart({ audit }: BudgetDonutChartProps) {
  const donutSegments = useMemo(() => {
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    const total = audit.totalSpent;
    if (total <= 0) return [];

    let offset = 0;
    return audit.categorySummaries
      .filter((c) => c.spent > 0)
      .map((c) => {
        const fraction = c.spent / total;
        const length = fraction * circumference;
        const segment = {
          category: c.category,
          label: c.label,
          color: BUDGET_CATEGORY_COLORS[c.category],
          dashArray: `${length} ${circumference - length}`,
          dashOffset: -offset,
        };
        offset += length;
        return segment;
      });
  }, [audit.categorySummaries, audit.totalSpent]);

  return (
    <section className="lg:col-span-5 rounded-2xl border border-[#E2DFD5] bg-white p-5 shadow-2xs flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-[#1C1B18]">목별 예산 집행 구성</h2>
        <span className="text-xs text-[#5C5A52] tabular-nums">
          지원금 {formatKRW(audit.totalGrant)}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-5">
        <div className="relative h-36 w-36 shrink-0">
          <svg
            viewBox="0 0 144 144"
            className="h-full w-full -rotate-90"
            role="img"
            aria-label={`예산 집행률 ${audit.executionRatePercent.toFixed(1)}% 목별 도넛 차트`}
          >
            <circle cx="72" cy="72" r="56" fill="none" stroke="#EEECE4" strokeWidth="16" />
            {donutSegments.map((seg) => (
              <circle
                key={seg.category}
                cx="72"
                cy="72"
                r="56"
                fill="none"
                stroke={seg.color}
                strokeWidth="16"
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[11px] font-medium text-[#5C5A52]">집행률</span>
            <span className="text-lg font-extrabold text-[#1C1B18] tabular-nums">
              {audit.executionRatePercent.toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2 text-xs">
          {audit.categorySummaries.map((cat) => (
            <div key={cat.category} className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-[#1C1B18]">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: BUDGET_CATEGORY_COLORS[cat.category] }}
                />
                <span>{cat.label}</span>
              </span>
              <span className="font-semibold text-[#1C1B18] tabular-nums">
                {formatKRW(cat.spent)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Refreshment Ratio Bar */}
      <div className="rounded-xl bg-[#FAF9F5] border border-[#EEECE4] p-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs tabular-nums">
          <span className="font-semibold text-[#1C1B18]">
            협의비(다과비) 총액 비중 (상한 {audit.maxRefreshmentRatioPercent}%)
          </span>
          <span
            className={`font-bold ${
              audit.isRefreshmentRatioExceeded ? 'text-red-700' : 'text-[#1E4D3B]'
            }`}
          >
            {audit.refreshmentRatioPercent.toFixed(1)}% ({formatKRW(audit.refreshmentSpent)})
          </span>
        </div>
        <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#E6E3D8]">
          <div
            className={`h-full rounded-full transition-all ${
              audit.isRefreshmentRatioExceeded ? 'bg-red-600' : 'bg-amber-600'
            }`}
            style={{ width: `${Math.min(100, audit.refreshmentRatioPercent)}%` }}
          />
          <div
            title={`허용 상한 ${audit.maxRefreshmentRatioPercent}%`}
            style={{ left: `${Math.min(100, audit.maxRefreshmentRatioPercent)}%` }}
            className="absolute top-0 bottom-0 w-0.5 bg-[#1C1B18]"
          />
        </div>
      </div>
    </section>
  );
}
