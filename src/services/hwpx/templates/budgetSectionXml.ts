import {
  BUDGET_CATEGORY_LABELS,
  type BudgetAuditReport,
  type PlcWorkspaceData,
} from '../../../types/plc';
import { formatKRW } from '../../budget/plcBudgetEngine';
import {
  buildApprovalBoxXml,
  bulletParagraph,
  buildTableXml,
  headingParagraph,
  p,
  resetHwpxIdCounter,
  titleParagraph,
  wrapSectionXml,
  type TableRowSpec,
} from './hwpxPrimitives';

export function buildBudgetSectionXml(
  workspace: PlcWorkspaceData,
  audit: BudgetAuditReport,
): string {
  resetHwpxIdCounter();
  const { config, receipts } = workspace;
  const blocks: string[] = [];

  if (config.includeApprovalBox) {
    blocks.push(buildApprovalBoxXml(config.approvalRoles));
  }

  blocks.push(
    titleParagraph(
      `${config.academicYear}학년도 전문적 학습공동체 지원금 예산 정산서`,
      `${config.schoolName || 'OO학교'} · ${config.communityName || '전문적 학습공동체'}`,
    ),
  );

  // 1. 목별 예산 집행 총괄표
  blocks.push(headingParagraph('1. 목별 예산 집행 총괄표'));
  const summaryRows: TableRowSpec[] = [
    {
      isHeader: true,
      cells: [
        { text: '예산 목', align: 'center' },
        { text: '배정액', align: 'center' },
        { text: '집행액', align: 'center' },
        { text: '잔액', align: 'center' },
        { text: '집행률', align: 'center' },
        { text: '건수', align: 'center' },
      ],
    },
    ...audit.categorySummaries.map((cat): TableRowSpec => ({
      cells: [
        { text: cat.label, align: 'center', bold: true },
        { text: formatKRW(cat.allocated), align: 'right' },
        { text: formatKRW(cat.spent), align: 'right' },
        { text: formatKRW(cat.remaining), align: 'right', alert: cat.remaining < 0 },
        { text: `${cat.executionRatePercent.toFixed(1)}%`, align: 'right' },
        { text: `${cat.receiptCount}건`, align: 'center' },
      ],
    })),
    {
      isSummary: true,
      cells: [
        { text: '총합계', align: 'center', bold: true },
        { text: formatKRW(audit.totalGrant), align: 'right', bold: true },
        { text: formatKRW(audit.totalSpent), align: 'right', bold: true },
        {
          text: formatKRW(audit.totalRemaining),
          align: 'right',
          bold: true,
          alert: audit.totalRemaining < 0,
        },
        { text: `${audit.executionRatePercent.toFixed(1)}%`, align: 'right', bold: true },
        { text: `${receipts.length}건`, align: 'center', bold: true },
      ],
    },
  ];
  blocks.push(buildTableXml([24, 17, 17, 17, 13, 12], summaryRows));

  // 2. 협의비 상한 및 예산 규정 준수 확인 요약
  blocks.push(headingParagraph('2. 지원금 집행 규정 및 1인당 협의비 상한 검산 요약'));
  blocks.push(
    buildTableXml([32, 34, 34], [
      {
        isHeader: true,
        cells: [
          { text: '점검 항목', align: 'center' },
          { text: '적용 기준', align: 'center' },
          { text: '검산 결과', align: 'center' },
        ],
      },
      {
        cells: [
          { text: '1인 1회 협의비(다과비) 상한', bold: true },
          { text: `${formatKRW(audit.maxRefreshmentPerPerson)} / 인 이하` },
          {
            text:
              audit.violations.some((v) => v.code === 'REFRESHMENT_PER_PERSON_EXCEEDED')
                ? '초과 건 존재 (정산 수정 필요)'
                : '전 건 기준 준수 (적합)',
            alert: audit.violations.some((v) => v.code === 'REFRESHMENT_PER_PERSON_EXCEEDED'),
            bold: true,
          },
        ],
      },
      {
        cells: [
          { text: '총 지원금 대비 협의비 비중', bold: true },
          { text: `${audit.maxRefreshmentRatioPercent}% 이하` },
          {
            text: `${audit.refreshmentRatioPercent.toFixed(1)}% (${formatKRW(audit.refreshmentSpent)}) — ${audit.isRefreshmentRatioExceeded ? '비중 초과' : '적합'}`,
            alert: audit.isRefreshmentRatioExceeded,
            bold: true,
          },
        ],
      },
      {
        cells: [
          { text: '총 지원금 잔액 검산', bold: true },
          { text: `한도 ${formatKRW(audit.totalGrant)} 이내` },
          {
            text: `잔액 ${formatKRW(audit.totalRemaining)} — ${audit.isTotalBudgetExceeded ? '예산 초과' : '적합'}`,
            alert: audit.isTotalBudgetExceeded,
            bold: true,
          },
        ],
      },
    ]),
  );

  if (audit.violations.length > 0) {
    blocks.push(p('※ 규정 점검 유의·경고 사항', { paraPrId: 0, charPrId: 5 }));
    for (const v of audit.violations) {
      blocks.push(bulletParagraph(`[${v.severity === 'error' ? '위반' : '주의'}] ${v.message} (${v.detail})`));
    }
  }

  // 3. 일자별 영수증 상세 집행 내역표
  blocks.push(headingParagraph('3. 일자별 영수증 상세 집행 내역'));
  const sortedReceipts = [...receipts].sort((a, b) =>
    a.receiptDate.localeCompare(b.receiptDate),
  );

  const detailRows: TableRowSpec[] = [
    {
      isHeader: true,
      cells: [
        { text: 'No', align: 'center' },
        { text: '일자', align: 'center' },
        { text: '예산목', align: 'center' },
        { text: '상호명', align: 'center' },
        { text: '세부 품목 내역', align: 'center' },
        { text: '금액', align: 'center' },
        { text: '검산', align: 'center' },
      ],
    },
    ...(sortedReceipts.length > 0
      ? sortedReceipts.map((r, idx): TableRowSpec => {
          const rAudit = audit.receiptAudits[r.id];
          const itemSummary =
            r.items.length > 0
              ? r.items
                  .map((i) => `${i.name}(${i.quantity})`)
                  .join(', ')
              : r.memo || '-';
          const checkLabel = rAudit?.isRefreshmentPerPersonExceeded
            ? `초과(${formatKRW(rAudit.perPersonAmount ?? 0)}/인)`
            : r.budgetCategory === 'REFRESHMENT' && rAudit?.perPersonAmount !== null
              ? `적합(${formatKRW(rAudit.perPersonAmount)}/인)`
              : '적합';
          return {
            cells: [
              { text: String(idx + 1), align: 'center' },
              { text: r.receiptDate, align: 'center' },
              { text: BUDGET_CATEGORY_LABELS[r.budgetCategory], align: 'center' },
              { text: r.merchantName },
              { text: itemSummary },
              { text: formatKRW(r.totalAmount), align: 'right', bold: true },
              {
                text: checkLabel,
                align: 'center',
                alert: Boolean(rAudit?.isRefreshmentPerPersonExceeded),
              },
            ],
          };
        })
      : [
          {
            cells: [{ text: '등록된 영수증 집행 내역이 없습니다.', align: 'center' as const, colSpan: 7 }],
          } satisfies TableRowSpec,
        ]),
    {
      isSummary: true,
      cells: [
        { text: '집행 내역 총계', align: 'center', bold: true, colSpan: 5 },
        { text: formatKRW(audit.totalSpent), align: 'right', bold: true },
        { text: `잔액 ${formatKRW(audit.totalRemaining)}`, align: 'center', bold: true },
      ],
    },
  ];
  blocks.push(buildTableXml([6, 13, 14, 17, 25, 13, 12], detailRows));

  blocks.push(p('끝.', { paraPrId: 1, charPrId: 6 }));
  return wrapSectionXml(blocks);
}
