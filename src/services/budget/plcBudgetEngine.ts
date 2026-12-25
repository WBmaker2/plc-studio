import {
  BUDGET_CATEGORIES,
  BUDGET_CATEGORY_LABELS,
  type ActivitySessionLog,
  type BudgetAuditReport,
  type BudgetRuleLimits,
  type BudgetViolation,
  type CategoryBudgetSummary,
  type ParsedReceipt,
  type ReceiptAuditResult,
} from '../../types/plc';

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatKRW(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  return `${safe.toLocaleString('ko-KR')}원`;
}

/**
 * 결정론적 전문적 학습공동체 예산·규정 1원 단위 검산 엔진.
 * AI OCR 결과와 무관하게 TypeScript 정수 산술로 집행액·잔액·집행률·1인당 협의비 상한·협의비 비중을 100% 검산합니다.
 */
export function auditPlcBudget(
  budgetRules: BudgetRuleLimits,
  logs: ActivitySessionLog[],
  receipts: ParsedReceipt[],
): BudgetAuditReport {
  const sessionById = new Map<string, ActivitySessionLog>();
  for (const log of logs) {
    sessionById.set(log.id, log);
  }

  const totalGrant = Math.max(0, Math.trunc(budgetRules.totalGrant));
  const totalAllocated = BUDGET_CATEGORIES.reduce(
    (acc, cat) => acc + Math.max(0, Math.trunc(budgetRules.categoryAllocations[cat] ?? 0)),
    0,
  );

  const spentByCategory: Record<string, number> = {};
  const countByCategory: Record<string, number> = {};
  for (const cat of BUDGET_CATEGORIES) {
    spentByCategory[cat] = 0;
    countByCategory[cat] = 0;
  }

  const violations: BudgetViolation[] = [];
  const receiptAudits: Record<string, ReceiptAuditResult> = {};

  let totalSpent = 0;

  for (const receipt of receipts) {
    const receiptAmount = Math.max(0, Math.trunc(receipt.totalAmount));
    totalSpent += receiptAmount;
    spentByCategory[receipt.budgetCategory] =
      (spentByCategory[receipt.budgetCategory] ?? 0) + receiptAmount;
    countByCategory[receipt.budgetCategory] = (countByCategory[receipt.budgetCategory] ?? 0) + 1;

    const linkedSession = receipt.sessionId ? sessionById.get(receipt.sessionId) : undefined;
    const sessionLabel = linkedSession
      ? `${linkedSession.sessionNumber}회차 (${linkedSession.date})`
      : '미연동';

    const attendeeCount =
      typeof receipt.attendeeCountOverride === 'number' && receipt.attendeeCountOverride > 0
        ? Math.trunc(receipt.attendeeCountOverride)
        : linkedSession && linkedSession.attendeeCount > 0
          ? Math.trunc(linkedSession.attendeeCount)
          : null;

    const itemsSum = receipt.items.reduce(
      (sum, item) => sum + Math.max(0, Math.trunc(item.lineTotal)),
      0,
    );
    const itemsMatchTotal = receipt.items.length === 0 || itemsSum === receiptAmount;

    const receiptViolations: BudgetViolation[] = [];
    let perPersonAmount: number | null = null;
    let isRefreshmentPerPersonExceeded = false;

    // 1) 품목 합계 vs 영수증 총액 1원 단위 일치 검산
    if (!itemsMatchTotal) {
      const diff = receiptAmount - itemsSum;
      const v: BudgetViolation = {
        code: 'RECEIPT_ITEM_SUM_MISMATCH',
        severity: 'warning',
        receiptId: receipt.id,
        category: receipt.budgetCategory,
        message: `[${receipt.merchantName}] 품목 합계(${formatKRW(itemsSum)})와 영수증 총액(${formatKRW(receiptAmount)}) 불일치`,
        detail: `차액 ${formatKRW(Math.abs(diff))} (${diff > 0 ? '총액이 더 큼' : '품목 합계가 더 큼'}) — 인라인 수정이 필요합니다.`,
      };
      receiptViolations.push(v);
      violations.push(v);
    }

    // 2) OCR 저신뢰도 미검증 경고
    if (receipt.ocrConfidence === 'LOW_CHECK_NEEDED' && !receipt.verified) {
      const v: BudgetViolation = {
        code: 'OCR_LOW_CONFIDENCE',
        severity: 'warning',
        receiptId: receipt.id,
        category: receipt.budgetCategory,
        message: `[${receipt.merchantName}] OCR 판독 확인 필요`,
        detail: '영수증이 흐리거나 금액 확인이 필요합니다. Zoom 재판독 또는 직접 확인 후 검증 완료 처리하세요.',
      };
      receiptViolations.push(v);
      violations.push(v);
    }

    // 3) 협의비(다과비) 1인 1회 상한 검산 (정수 곱셈으로 부동소수점 오차 배제)
    if (receipt.budgetCategory === 'REFRESHMENT') {
      if (attendeeCount && attendeeCount > 0) {
        perPersonAmount = Math.round(receiptAmount / attendeeCount);
        const maxAllowedTotal = attendeeCount * Math.max(0, Math.trunc(budgetRules.maxRefreshmentPerPerson));
        if (receiptAmount > maxAllowedTotal) {
          isRefreshmentPerPersonExceeded = true;
          const exactPerPerson = Math.ceil(receiptAmount / attendeeCount);
          const v: BudgetViolation = {
            code: 'REFRESHMENT_PER_PERSON_EXCEEDED',
            severity: 'error',
            receiptId: receipt.id,
            category: 'REFRESHMENT',
            message: `[${receipt.merchantName}] 1인당 협의비 상한 초과 (${formatKRW(exactPerPerson)}/인 > 상한 ${formatKRW(budgetRules.maxRefreshmentPerPerson)})`,
            detail: `참석 ${attendeeCount}명 기준 최대 허용액은 ${formatKRW(maxAllowedTotal)}이나 ${formatKRW(receiptAmount)}이 집행되어 ${formatKRW(receiptAmount - maxAllowedTotal)} 초과했습니다.`,
          };
          receiptViolations.push(v);
          violations.push(v);
        }
      } else {
        const v: BudgetViolation = {
          code: 'MISSING_ATTENDEE_COUNT',
          severity: 'warning',
          receiptId: receipt.id,
          category: 'REFRESHMENT',
          message: `[${receipt.merchantName}] 협의비 참석 인원 미지정`,
          detail: '1인당 협의비 상한 검산을 위해 활동록을 연동하거나 참석 인원을 입력해 주세요.',
        };
        receiptViolations.push(v);
        violations.push(v);
      }
    }

    receiptAudits[receipt.id] = {
      receiptId: receipt.id,
      sessionLabel,
      attendeeCount,
      itemsSum,
      itemsMatchTotal,
      perPersonAmount,
      isRefreshmentPerPersonExceeded,
      violations: receiptViolations,
    };
  }

  // 4) 목별 합계 및 배정액 초과 여부 검산
  const categorySummaries: CategoryBudgetSummary[] = BUDGET_CATEGORIES.map((category) => {
    const allocated = Math.max(0, Math.trunc(budgetRules.categoryAllocations[category] ?? 0));
    const spent = spentByCategory[category] ?? 0;
    const remaining = allocated - spent;
    const executionRatePercent =
      allocated > 0 ? roundToOneDecimal((spent / allocated) * 100) : spent > 0 ? 100 : 0;
    const isOverBudget = spent > allocated;

    if (isOverBudget) {
      violations.push({
        code: 'CATEGORY_BUDGET_EXCEEDED',
        severity: 'warning',
        category,
        message: `[${BUDGET_CATEGORY_LABELS[category]}] 목별 배정액 초과 (${formatKRW(spent)} / 배정 ${formatKRW(allocated)})`,
        detail: `${formatKRW(spent - allocated)} 초과했습니다. 예산 변경 계획(전용) 또는 배정액 조정을 확인하세요.`,
      });
    }

    return {
      category,
      label: BUDGET_CATEGORY_LABELS[category],
      allocated,
      spent,
      remaining,
      executionRatePercent,
      receiptCount: countByCategory[category] ?? 0,
      isOverBudget,
    };
  });

  // 5) 총 지원금 대비 잔액 마이너스(초과) 검산
  const totalRemaining = totalGrant - totalSpent;
  const executionRatePercent =
    totalGrant > 0 ? roundToOneDecimal((totalSpent / totalGrant) * 100) : totalSpent > 0 ? 100 : 0;
  const isTotalBudgetExceeded = totalRemaining < 0;

  if (isTotalBudgetExceeded) {
    violations.push({
      code: 'TOTAL_BUDGET_EXCEEDED',
      severity: 'error',
      message: `총 지원금 초과 집행 (잔액 ${formatKRW(totalRemaining)})`,
      detail: `총 지원금 ${formatKRW(totalGrant)} 대비 ${formatKRW(totalSpent)} 집행되어 ${formatKRW(Math.abs(totalRemaining))} 초과했습니다.`,
    });
  }

  // 6) 총 지원금 대비 협의비(다과비) 비중 상한 검산
  const refreshmentSpent = spentByCategory['REFRESHMENT'] ?? 0;
  const refreshmentRatioPercent =
    totalGrant > 0
      ? roundToOneDecimal((refreshmentSpent / totalGrant) * 100)
      : refreshmentSpent > 0
        ? 100
        : 0;
  // 정수 비교: refreshmentSpent * 100 > totalGrant * maxRefreshmentRatioPercent
  const isRefreshmentRatioExceeded =
    totalGrant > 0
      ? refreshmentSpent * 100 > totalGrant * budgetRules.maxRefreshmentRatioPercent
      : refreshmentSpent > 0;

  if (isRefreshmentRatioExceeded) {
    const maxRefreshmentBudget = Math.floor(
      (totalGrant * budgetRules.maxRefreshmentRatioPercent) / 100,
    );
    violations.push({
      code: 'REFRESHMENT_RATIO_EXCEEDED',
      severity: 'error',
      category: 'REFRESHMENT',
      message: `총 지원금 대비 협의비 비중 상한 초과 (${refreshmentRatioPercent.toFixed(1)}% > 상한 ${budgetRules.maxRefreshmentRatioPercent}%)`,
      detail: `총 지원금 기준 협의비 최대 허용액은 ${formatKRW(maxRefreshmentBudget)}이나 현재 ${formatKRW(refreshmentSpent)} 집행되어 ${formatKRW(refreshmentSpent - maxRefreshmentBudget)} 초과했습니다.`,
    });
  }

  const errorCount = violations.filter((v) => v.severity === 'error').length;
  const warningCount = violations.filter((v) => v.severity === 'warning').length;

  const totalSessions = logs.length;
  const totalHours = roundToOneDecimal(
    logs.reduce((sum, l) => sum + (Number.isFinite(l.durationHours) ? l.durationHours : 0), 0),
  );

  return {
    totalGrant,
    totalAllocated,
    totalSpent,
    totalRemaining,
    executionRatePercent,
    refreshmentSpent,
    refreshmentRatioPercent,
    maxRefreshmentRatioPercent: budgetRules.maxRefreshmentRatioPercent,
    maxRefreshmentPerPerson: budgetRules.maxRefreshmentPerPerson,
    isRefreshmentRatioExceeded,
    isTotalBudgetExceeded,
    categorySummaries,
    receiptAudits,
    violations,
    errorCount,
    warningCount,
    totalSessions,
    totalHours,
  };
}
