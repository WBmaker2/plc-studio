import { describe, expect, it } from 'vitest';
import { createSampleWorkspace } from '../data/sampleWorkspace';
import { auditPlcBudget } from '../services/budget/plcBudgetEngine';
import { buildSettlementCsv } from '../services/budget/settlementCsvExporter';
import type { ActivitySessionLog, BudgetRuleLimits, ParsedReceipt } from '../types/plc';

const baseRules: BudgetRuleLimits = {
  totalGrant: 1_000_000,
  categoryAllocations: {
    BOOK: 300_000,
    REFRESHMENT: 300_000,
    MATERIAL: 250_000,
    LECTURER: 100_000,
    OTHER: 50_000,
  },
  maxRefreshmentPerPerson: 5_000,
  maxRefreshmentRatioPercent: 40,
};

const baseLog: ActivitySessionLog = {
  id: 'log-test-1',
  sessionNumber: 1,
  date: '2026-04-15',
  startTime: '15:00',
  endTime: '17:00',
  durationHours: 2,
  location: '협의실',
  attendeeCount: 6,
  attendeeIds: [],
  topic: '정기 협의회',
  rawMemo: '테스트',
  formalSummary: '테스트 요약',
  discussionPoints: ['논의 1'],
  actionItems: ['과제 1'],
  photos: [],
  createdAt: '2026-04-15T00:00:00.000Z',
  updatedAt: '2026-04-15T00:00:00.000Z',
};

describe('plcBudgetEngine', () => {
  it('샘플 워크스페이스(100만 원 지원금)의 집행률 84.2%, 잔액 158,000원, 규정 위반 0건을 정확히 검산한다', () => {
    const sample = createSampleWorkspace();
    const audit = auditPlcBudget(sample.config.budgetRules, sample.logs, sample.receipts);

    expect(audit.totalGrant).toBe(1_000_000);
    expect(audit.totalSpent).toBe(842_000);
    expect(audit.totalRemaining).toBe(158_000);
    expect(audit.executionRatePercent).toBe(84.2);
    expect(audit.errorCount).toBe(0);
    expect(audit.warningCount).toBe(0);
    expect(audit.isTotalBudgetExceeded).toBe(false);
    expect(audit.isRefreshmentRatioExceeded).toBe(false);
  });

  it('참석 6명 협의비 영수증 36,000원(1인당 6,000원 > 상한 5,000원) 시 즉시 규정 위반 경고를 발생시킨다', () => {
    const receipts: ParsedReceipt[] = [
      {
        id: 'rcpt-over',
        sessionId: baseLog.id,
        receiptDate: '2026-04-15',
        merchantName: '테스트 카페',
        budgetCategory: 'REFRESHMENT',
        items: [{ name: '음료 및 케이크', quantity: 6, unitPrice: 6_000, lineTotal: 36_000 }],
        totalAmount: 36_000,
        ocrConfidence: 'HIGH',
        verified: true,
        createdAt: '2026-04-15T00:00:00.000Z',
      },
    ];

    const audit = auditPlcBudget(baseRules, [baseLog], receipts);
    expect(audit.errorCount).toBeGreaterThanOrEqual(1);
    expect(audit.receiptAudits['rcpt-over']?.isRefreshmentPerPersonExceeded).toBe(true);
    expect(audit.receiptAudits['rcpt-over']?.perPersonAmount).toBe(6_000);
    expect(
      audit.violations.some(
        (v) => v.code === 'REFRESHMENT_PER_PERSON_EXCEEDED' && v.severity === 'error',
      ),
    ).toBe(true);
  });

  it('1원 단위 경계값 검산: 참석 6명 30,000원은 적합, 30,001원은 즉시 상한 초과로 감지한다', () => {
    const exactReceipt: ParsedReceipt = {
      id: 'rcpt-exact',
      sessionId: baseLog.id,
      receiptDate: '2026-04-15',
      merchantName: '정확카페',
      budgetCategory: 'REFRESHMENT',
      items: [{ name: '다과', quantity: 1, unitPrice: 30_000, lineTotal: 30_000 }],
      totalAmount: 30_000,
      ocrConfidence: 'HIGH',
      verified: true,
      createdAt: '2026-04-15T00:00:00.000Z',
    };
    const exactAudit = auditPlcBudget(baseRules, [baseLog], [exactReceipt]);
    expect(exactAudit.receiptAudits['rcpt-exact']?.isRefreshmentPerPersonExceeded).toBe(false);
    expect(exactAudit.errorCount).toBe(0);

    const overByOneAudit = auditPlcBudget(
      baseRules,
      [baseLog],
      [{ ...exactReceipt, id: 'rcpt-one-won', totalAmount: 30_001, items: [{ name: '다과', quantity: 1, unitPrice: 30_001, lineTotal: 30_001 }] }],
    );
    expect(overByOneAudit.receiptAudits['rcpt-one-won']?.isRefreshmentPerPersonExceeded).toBe(true);
    expect(overByOneAudit.errorCount).toBe(1);
  });

  it('총 지원금 대비 협의비 비중이 40%를 초과하면 REFRESHMENT_RATIO_EXCEEDED 경고를 출력한다', () => {
    const receipts: ParsedReceipt[] = Array.from({ length: 14 }, (_, idx) => ({
      id: `rcpt-ref-${idx}`,
      receiptDate: `2026-05-${String(idx + 1).padStart(2, '0')}`,
      merchantName: `카페 ${idx + 1}`,
      budgetCategory: 'REFRESHMENT',
      attendeeCountOverride: 6,
      items: [{ name: '다과', quantity: 6, unitPrice: 5_000, lineTotal: 30_000 }],
      totalAmount: 30_000, // 14 * 30,000 = 420,000 (42.0% > 40%)
      ocrConfidence: 'HIGH',
      verified: true,
      createdAt: '2026-05-01T00:00:00.000Z',
    }));

    const audit = auditPlcBudget(baseRules, [baseLog], receipts);
    expect(audit.refreshmentSpent).toBe(420_000);
    expect(audit.refreshmentRatioPercent).toBe(42);
    expect(audit.isRefreshmentRatioExceeded).toBe(true);
    expect(
      audit.violations.some(
        (v) => v.code === 'REFRESHMENT_RATIO_EXCEEDED' && v.severity === 'error',
      ),
    ).toBe(true);
  });

  it('총 지원금 초과(잔액 마이너스) 및 품목 합계 불일치를 정확히 감지한다', () => {
    const receipts: ParsedReceipt[] = [
      {
        id: 'rcpt-big',
        receiptDate: '2026-06-01',
        merchantName: '대형서점',
        budgetCategory: 'BOOK',
        items: [{ name: '전문 도서', quantity: 10, unitPrice: 100_000, lineTotal: 1_000_000 }],
        totalAmount: 1_050_000, // 품목 합계(1,000,000) != 총액(1,050,000) AND 총 지원금(1,000,000) 초과
        ocrConfidence: 'LOW_CHECK_NEEDED',
        verified: false,
        createdAt: '2026-06-01T00:00:00.000Z',
      },
    ];

    const audit = auditPlcBudget(baseRules, [baseLog], receipts);
    expect(audit.totalRemaining).toBe(-50_000);
    expect(audit.isTotalBudgetExceeded).toBe(true);
    expect(audit.violations.some((v) => v.code === 'TOTAL_BUDGET_EXCEEDED')).toBe(true);
    expect(audit.violations.some((v) => v.code === 'RECEIPT_ITEM_SUM_MISMATCH')).toBe(true);
    expect(audit.violations.some((v) => v.code === 'OCR_LOW_CONFIDENCE')).toBe(true);
  });

  it('에듀파인 정산 CSV가 UTF-8 BOM과 수식 인젝션 방어를 적용해 출력된다', () => {
    const sample = createSampleWorkspace();
    sample.receipts[0]!.merchantName = '=SUM(A1:A2) 서점';
    const audit = auditPlcBudget(sample.config.budgetRules, sample.logs, sample.receipts);
    const csv = buildSettlementCsv(sample, audit);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=SUM(A1:A2) 서점");
    expect(csv).toContain('842000');
    expect(csv).toContain('158000');
  });
});
