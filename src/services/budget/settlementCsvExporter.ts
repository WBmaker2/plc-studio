import {
  BUDGET_CATEGORY_LABELS,
  type BudgetAuditReport,
  type PlcWorkspaceData,
} from '../../types/plc';

function csvCell(value: string | number | undefined | null): string {
  const raw = value === undefined || value === null ? '' : String(value);
  // Excel/Spreadsheet formula injection guard
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * 에듀파인(K-에듀파인) 정산 참고용 UTF-8 BOM CSV 생성기
 */
export function buildSettlementCsv(
  workspace: PlcWorkspaceData,
  audit: BudgetAuditReport,
): string {
  const rows: string[][] = [];

  rows.push([
    '순번',
    '집행일자',
    '예산목',
    '연동활동회차',
    '상호명',
    '품목내역',
    '참석인원(명)',
    '1인당협의비(원)',
    '집행금액(원)',
    '규정검산결과',
    '검증상태',
    '비고',
  ]);

  const sortedReceipts = [...workspace.receipts].sort((a, b) =>
    a.receiptDate.localeCompare(b.receiptDate),
  );

  sortedReceipts.forEach((receipt, idx) => {
    const rAudit = audit.receiptAudits[receipt.id];
    const itemsText =
      receipt.items.length > 0
        ? receipt.items
            .map((item) => `${item.name}(${item.quantity}개×${item.unitPrice.toLocaleString('ko-KR')}원)`)
            .join(' / ')
        : '(세부 품목 미기재)';

    const statusText =
      rAudit && rAudit.violations.length > 0
        ? rAudit.violations.map((v) => v.message).join(' | ')
        : '적합';

    rows.push([
      String(idx + 1),
      receipt.receiptDate,
      BUDGET_CATEGORY_LABELS[receipt.budgetCategory],
      rAudit?.sessionLabel ?? '미연동',
      receipt.merchantName,
      itemsText,
      rAudit?.attendeeCount !== null && rAudit?.attendeeCount !== undefined
        ? String(rAudit.attendeeCount)
        : '',
      receipt.budgetCategory === 'REFRESHMENT' && rAudit?.perPersonAmount !== null
        ? String(rAudit.perPersonAmount)
        : '',
      String(receipt.totalAmount),
      statusText,
      receipt.verified ? '검증완료' : '확인필요',
      receipt.memo ?? '',
    ]);
  });

  rows.push([]);
  rows.push(['[목별 예산 집행 총괄표]']);
  rows.push(['예산목', '배정액(원)', '집행액(원)', '잔액(원)', '집행률(%)', '건수']);

  for (const cat of audit.categorySummaries) {
    rows.push([
      cat.label,
      String(cat.allocated),
      String(cat.spent),
      String(cat.remaining),
      `${cat.executionRatePercent.toFixed(1)}%`,
      String(cat.receiptCount),
    ]);
  }

  rows.push([
    '합계',
    String(audit.totalGrant),
    String(audit.totalSpent),
    String(audit.totalRemaining),
    `${audit.executionRatePercent.toFixed(1)}%`,
    String(workspace.receipts.length),
  ]);

  rows.push([]);
  rows.push([
    '협의비 규정 점검',
    `협의비 집행 비중 ${audit.refreshmentRatioPercent.toFixed(1)}% (상한 ${audit.maxRefreshmentRatioPercent}%)`,
    `1인당 협의비 상한 ${audit.maxRefreshmentPerPerson.toLocaleString('ko-KR')}원`,
    `오류 ${audit.errorCount}건 / 주의 ${audit.warningCount}건`,
  ]);

  const body = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  return `\uFEFF${body}`;
}
