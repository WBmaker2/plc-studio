import { getPresetById } from '../../data/budgetPresets';
import {
  BUDGET_CATEGORY_LABELS,
  type BudgetAuditReport,
  type ParsedReceipt,
  type PlcConfig,
  type ReceiptAuditResult,
} from '../../types/plc';
import { calculateLecturerTax } from './lecturerTaxCalculator';
import { formatKRW } from './plcBudgetEngine';

/**
 * 개별 영수증/지출 건에 대한 K-에듀파인 품의서·지출결의서 내부결재 기안문 스니펫 생성기
 */
export function buildEdufineReceiptDraft(
  config: PlcConfig,
  receipt: ParsedReceipt,
  receiptAudit?: ReceiptAuditResult,
): string {
  const categoryLabel = BUDGET_CATEGORY_LABELS[receipt.budgetCategory];
  const preset = getPresetById(config.budgetRules.officePresetId);
  const title = `${config.academicYear}학년도 전문적 학습공동체(${config.communityName || '전학공'}) ${categoryLabel} 지출 품의`;

  const itemLines =
    receipt.items.length > 0
      ? receipt.items
          .map(
            (item, idx) =>
              `    ${idx + 1}) ${item.name}: ${formatKRW(item.unitPrice)} × ${item.quantity}개 = ${formatKRW(item.lineTotal)}`,
          )
          .join('\n')
      : `    1) ${receipt.merchantName} 집행분: ${formatKRW(receipt.totalAmount)}`;

  const refreshmentLine =
    receipt.budgetCategory === 'REFRESHMENT' && receiptAudit?.attendeeCount
      ? `\n  라. 협의비 기준 점검: 참석 ${receiptAudit.attendeeCount}명 기준 1인당 ${formatKRW(receiptAudit.perPersonAmount ?? 0)} (상한 ${formatKRW(config.budgetRules.maxRefreshmentPerPerson)} ${receiptAudit.isRefreshmentPerPersonExceeded ? '초과 — 조정 필요' : '준수'})`
      : '';

  const lecturerTax =
    receipt.budgetCategory === 'LECTURER' ? calculateLecturerTax(receipt.totalAmount) : null;
  const lecturerLine = lecturerTax
    ? lecturerTax.isTaxExempt
      ? `\n  라-2. 외부강사 원천징수(참고): 건별 125,000원 이하(기타소득금액 50,000원 이하) 과세최저한 면제 → 실지급액 ${formatKRW(lecturerTax.netPayment)}`
      : `\n  라-2. 외부강사 원천징수(참고 8.8%): 총액 ${formatKRW(lecturerTax.grossAmount)} - 원천징수 ${formatKRW(lecturerTax.totalTaxWithheld)}(소득세 ${formatKRW(lecturerTax.incomeTax)} + 지방소득세 ${formatKRW(lecturerTax.localIncomeTax)}) = 실지급액 ${formatKRW(lecturerTax.netPayment)}`
    : '';

  return `[제목] ${title}

1. 관련: ${config.academicYear}학년도 ${config.schoolName || '본교'} 전문적 학습공동체 운영 계획 (${preset.shortLabel})
2. 위와 관련하여 "${config.communityName || '전문적 학습공동체'}" 운영에 필요한 ${categoryLabel}를 아래와 같이 집행하고자 합니다.
  가. 집행 일자(예정): ${receipt.receiptDate}
  나. 거래처(상호): ${receipt.merchantName}
  다. 집행 금액: 금${receipt.totalAmount.toLocaleString('ko-KR')}원 (금${formatKRW(receipt.totalAmount)})
  라. 세부 산출 기초
${itemLines}
  마. 연동 활동: ${receiptAudit?.sessionLabel ?? '정기 협의회'}${refreshmentLine}${lecturerLine}
  바. 예산 과목: 학교회계 > 교수학습활동지원 > 전문적 학습공동체 운영비 (${categoryLabel})

붙임  1. ${receipt.budgetCategory === 'LECTURER' ? '외부강사 수당 지급조서 및 강의확인서' : '카드 영수증(또는 거래명세서)'} 1부.
      2. 전문적 학습공동체 활동록(협의록) 1부.  끝.`;
}

/**
 * 연간 정산 보고 내부결재 기안문 스니펫 생성기
 */
export function buildEdufineAnnualSettlementDraft(
  config: PlcConfig,
  audit: BudgetAuditReport,
): string {
  const preset = getPresetById(config.budgetRules.officePresetId);
  const categoryLines = audit.categorySummaries
    .map(
      (c) =>
        `    - ${c.label}: 배정 ${formatKRW(c.allocated)} / 집행 ${formatKRW(c.spent)} / 잔액 ${formatKRW(c.remaining)} (${c.executionRatePercent.toFixed(1)}%)`,
    )
    .join('\n');

  return `[제목] ${config.academicYear}학년도 전문적 학습공동체(${config.communityName}) 운영 결과 및 지원금 정산 보고

1. 관련: ${preset.name} 운영 계획
2. ${config.academicYear}학년도 "${config.communityName}" 전문적 학습공동체 운영 결과 및 지원금 예산 정산 내역을 아래와 같이 보고합니다.
  가. 운영 실적: 총 ${audit.totalSessions}회 / 누적 ${audit.totalHours}시간 (직무연수 기준 충족 ${audit.qualifiedMemberCount}/${audit.memberHours.length}명)
  나. 예산 집행 총괄
    - 총 지원금: ${formatKRW(audit.totalGrant)}
    - 총 집행액: ${formatKRW(audit.totalSpent)} (집행률 ${audit.executionRatePercent.toFixed(1)}%)
    - 집행 잔액: ${formatKRW(audit.totalRemaining)}
    - 협의비 비중: ${audit.refreshmentRatioPercent.toFixed(1)}% (기준 ${audit.maxRefreshmentRatioPercent}% 이하 / 위반 ${audit.errorCount}건)
  다. 목별 집행 현황
${categoryLines}

붙임  1. 전문적 학습공동체 운영 결과보고서 1부.
      2. 지원금 예산 정산서 및 에듀파인 정산 내역(CSV) 각 1부.
      3. 월별 활동록 및 지출 영수증 증빙철 각 1부.  끝.`;
}
