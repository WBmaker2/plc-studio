import { describe, expect, it } from 'vitest';
import { applyPresetToBudgetRules, getPresetById } from '../data/budgetPresets';
import { createSampleWorkspace } from '../data/sampleWorkspace';
import {
  buildEdufineAnnualSettlementDraft,
  buildEdufineReceiptDraft,
} from '../services/budget/edufineDraftBuilder';
import { auditPlcBudget } from '../services/budget/plcBudgetEngine';
import { buildSettlementCsv } from '../services/budget/settlementCsvExporter';
import {
  createRolloverWorkspace,
  serializeAnonymizedTemplate,
} from '../services/storage/plcDb';
import type { ActivitySessionLog, BudgetRuleLimits, ParsedReceipt } from '../types/plc';

const baseRules: BudgetRuleLimits = {
  officePresetId: 'GYEONGBUK_15',
  totalGrant: 1_000_000,
  categoryAllocations: {
    BOOK: 320_000,
    REFRESHMENT: 260_000,
    MATERIAL: 250_000,
    LECTURER: 100_000,
    OTHER: 70_000,
  },
  maxRefreshmentPerPerson: 5_000,
  maxRefreshmentRatioPercent: 40,
  targetTrainingHours: 15,
  minAttendanceRatePercent: 80,
  maxSingleReceiptRatioPercent: 50,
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

describe('plcBudgetEngine & 경상북도교육청 기준', () => {
  it('샘플 워크스페이스(경북교육청 15h 기준, 100만 원 지원금)의 집행률 84.2%, 잔액 158,000원, 위반 0건, 회원별 이수시간을 정확히 검산한다', () => {
    const sample = createSampleWorkspace();
    const audit = auditPlcBudget(
      sample.config.budgetRules,
      sample.logs,
      sample.receipts,
      sample.config.members,
    );

    expect(audit.totalGrant).toBe(1_000_000);
    expect(audit.totalSpent).toBe(842_000);
    expect(audit.totalRemaining).toBe(158_000);
    expect(audit.executionRatePercent).toBe(84.2);
    expect(audit.errorCount).toBe(0);
    expect(audit.warningCount).toBe(0);
    expect(audit.memberHours).toHaveLength(6);
    // 15시간 * 80% = 12시간 기준: 5명(13시간, 100%) 충족, 한지우(11시간, 83.3%)는 시수 12h 미달
    expect(audit.qualifiedMemberCount).toBe(5);
    const han = audit.memberHours.find((m) => m.name === '한지우');
    expect(han?.accumulatedHours).toBe(11);
    expect(han?.isQualified).toBe(false);
  });

  it('경상북도교육청 프리셋 적용 시 15h/30h 기준 및 목별 배분 합계가 총 지원금과 일치한다', () => {
    const gb15 = getPresetById('GYEONGBUK_15');
    expect(gb15.targetTrainingHours).toBe(15);
    expect(gb15.minAttendanceRatePercent).toBe(80);

    const applied30 = applyPresetToBudgetRules('GYEONGBUK_30', baseRules, true);
    expect(applied30.targetTrainingHours).toBe(30);
    expect(applied30.maxRefreshmentRatioPercent).toBe(30);
    const sum = Object.values(applied30.categoryAllocations).reduce((a, b) => a + b, 0);
    expect(sum).toBe(1_000_000);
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

    const overByOneAudit = auditPlcBudget(baseRules, [baseLog], [
      {
        ...exactReceipt,
        id: 'rcpt-one-won',
        totalAmount: 30_001,
        items: [{ name: '다과', quantity: 1, unitPrice: 30_001, lineTotal: 30_001 }],
      },
    ]);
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
      totalAmount: 30_000, // 420,000원 (42.0% > 40%)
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

  it('단일 영수증 일회성 몰아쓰기(>50%), 총 지원금 초과 및 품목 합계 불일치를 모두 감지한다', () => {
    const receipts: ParsedReceipt[] = [
      {
        id: 'rcpt-big',
        receiptDate: '2026-06-01',
        merchantName: '대형서점',
        budgetCategory: 'BOOK',
        items: [{ name: '전문 도서', quantity: 10, unitPrice: 100_000, lineTotal: 1_000_000 }],
        totalAmount: 1_050_000,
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
    expect(audit.violations.some((v) => v.code === 'SINGLE_RECEIPT_CONCENTRATION')).toBe(true);
  });

  it('에듀파인 CSV, 품의문 기안 스니펫, 차년도 이월 및 비식별 템플릿 내보내기가 정확히 동작한다', () => {
    const sample = createSampleWorkspace();
    sample.receipts[0]!.merchantName = '=SUM(A1:A2) 서점';
    const audit = auditPlcBudget(
      sample.config.budgetRules,
      sample.logs,
      sample.receipts,
      sample.config.members,
    );

    const csv = buildSettlementCsv(sample, audit);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=SUM(A1:A2) 서점");

    const receiptDraft = buildEdufineReceiptDraft(
      sample.config,
      sample.receipts[1]!,
      audit.receiptAudits[sample.receipts[1]!.id],
    );
    expect(receiptDraft).toContain('지출 품의');
    expect(receiptDraft).toContain('1인당 4,500원');

    const annualDraft = buildEdufineAnnualSettlementDraft(sample.config, audit);
    expect(annualDraft).toContain('842,000원');
    expect(annualDraft).toContain('5/6명');

    // 차년도 이월
    sample.finalReport = {
      executiveSummary: '총평',
      keyAchievements: ['성과'],
      classroomApplicationCases: [{ title: '사례', description: '설명', impact: '효과' }],
      budgetExecutionReview: '예산',
      reflectionsAndChallenges: ['성찰'],
      nextYearSuggestions: ['저학년군 참여 확대'],
    };
    const nextYear = createRolloverWorkspace(sample);
    expect(nextYear.config.academicYear).toBe(2027);
    expect(nextYear.config.leaderMemo).toContain('저학년군 참여 확대');
    expect(nextYear.logs).toHaveLength(0);
    expect(nextYear.receipts).toHaveLength(0);

    // 비식별 공유 템플릿 (실명/학교명/영수증 제거 확인)
    const templateJson = serializeAnonymizedTemplate(sample);
    expect(templateJson).not.toContain('김민지');
    expect(templateJson).not.toContain('한빛초등학교');
    expect(templateJson).toContain('교사 1');
  });
});
