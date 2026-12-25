import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { createSampleWorkspace } from '../data/sampleWorkspace';
import { calculateLecturerTax } from '../services/budget/lecturerTaxCalculator';
import { auditPlcBudget } from '../services/budget/plcBudgetEngine';
import { runPreAuditCheck } from '../services/budget/preAuditChecker';
import {
  aggregateSchoolWorkspaces,
  buildSchoolAggregatedCsv,
} from '../services/coordinator/schoolAggregator';
import {
  importPlanFromHwpxBytes,
  mergeImportedHwpxIntoConfig,
} from '../services/hwpx/hwpxPlanImporter';
import {
  buildSchoolSummaryHwpx,
  buildSingleHwpx,
} from '../services/hwpx/plcHwpxBuilder';
import { A4_CONTENT_WIDTH } from '../services/hwpx/templates/hwpxPrimitives';

describe('Track A: 외부강사 8.8% 원천징수 & 정산 사전 감사 & 직무연수 출석부', () => {
  it('외부강사 수당 125,000원 이하는 과세최저한 면제, 초과 시 8.8%(10원 미만 절사)를 정확히 계산한다', () => {
    const exempt = calculateLecturerTax(125_000);
    expect(exempt.isTaxExempt).toBe(true);
    expect(exempt.totalTaxWithheld).toBe(0);
    expect(exempt.netPayment).toBe(125_000);

    const tax200 = calculateLecturerTax(200_000);
    expect(tax200.isTaxExempt).toBe(false);
    expect(tax200.necessaryExpense).toBe(120_000);
    expect(tax200.taxableIncome).toBe(80_000);
    expect(tax200.incomeTax).toBe(16_000); // 8%
    expect(tax200.localIncomeTax).toBe(1_600); // 0.8%
    expect(tax200.totalTaxWithheld).toBe(17_600);
    expect(tax200.netPayment).toBe(182_400);

    // 10원 미만 절사 검증: 131,000 -> 기타소득 52,400 -> 소득세 10,480 -> 지방세 1,040
    const tax131 = calculateLecturerTax(131_000);
    expect(tax131.incomeTax).toBe(10_480);
    expect(tax131.localIncomeTax).toBe(1_040);
    expect(tax131.totalTaxWithheld).toBe(11_520);
  });

  it('정산 반려 사전 감사가 활동록-협의비 영수증 일자 괴리(±3일 초과)와 미연동 협의비를 감지한다', () => {
    const sample = createSampleWorkspace();
    // 1회차 활동일(2026-03-18)에 연동된 다과비 영수증 날짜를 2026-03-28(10일 차이)로 변경
    sample.receipts[1]!.receiptDate = '2026-03-28';
    const audit = auditPlcBudget(
      sample.config.budgetRules,
      sample.logs,
      sample.receipts,
      sample.config.members,
    );
    const preAudit = runPreAuditCheck(sample.logs, sample.receipts, audit);

    expect(preAudit.findings.some((f) => f.category === 'DATE_DRIFT')).toBe(true);
    expect(preAudit.score).toBeLessThan(90);
  });

  it('6_직무연수_출석부_이수현황.hwpx가 교원×회차 ○/× 매트릭스, 표 너비 48190, 결재란을 포함한다', async () => {
    const sample = createSampleWorkspace();
    const audit = auditPlcBudget(
      sample.config.budgetRules,
      sample.logs,
      sample.receipts,
      sample.config.members,
    );
    const built = await buildSingleHwpx('attendance', sample, audit);

    expect(built.filename).toContain('6_직무연수_출석부_이수현황_');
    expect(built.sectionXml).toContain('○');
    expect(built.sectionXml).toContain('×');
    expect(built.sectionXml).toContain('김민지');

    const rowMatches = built.sectionXml.match(/<hp:tr>[\s\S]*?<\/hp:tr>/g) ?? [];
    for (const rowXml of rowMatches) {
      const sum = Array.from(rowXml.matchAll(/<hp:cellSz width="(\d+)"/g)).reduce(
        (acc, m) => acc + Number(m[1]),
        0,
      );
      expect(sum).toBe(A4_CONTENT_WIDTH);
    }
  });
});

describe('Track B & C: 연구부 학교 통합 취합 & .hwpx 운영계획서 역파싱 왕복(Round-trip)', () => {
  it('다중 전학공을 학교 단위로 통합 집계하고 중복 참여 교원 및 총괄 취합보고서 .hwpx를 생성한다', async () => {
    const ws1 = createSampleWorkspace('ws-1');
    const ws2 = createSampleWorkspace('ws-2');
    ws2.config.communityName = '5학년 과정중심평가 연구회';
    // 김민지 교사가 2개 공동체 중복 참여
    ws2.config.members = [
      ws2.config.members[0]!, // 김민지
      { id: 'mem-extra', name: '오세훈', role: '회원', subjectOrGrade: '2학년 담임' },
    ];
    ws2.logs = ws2.logs.slice(0, 2);

    const report = aggregateSchoolWorkspaces([
      { workspace: ws1, sourceLabel: '로컬 1' },
      { workspace: ws2, sourceLabel: '업로드 2' },
    ]);

    expect(report.communityCount).toBe(2);
    expect(report.totalGrant).toBe(2_000_000);
    expect(report.duplicateTeacherCount).toBe(1);
    const kim = report.teacherRosters.find((t) => t.name === '김민지');
    expect(kim?.isDuplicateParticipant).toBe(true);
    expect(kim?.communities).toHaveLength(2);

    const csv = buildSchoolAggregatedCsv(report);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('중복참여');

    const summaryHwpx = await buildSchoolSummaryHwpx(report);
    const zip = await JSZip.loadAsync(summaryHwpx.bytes);
    expect(await zip.file('mimetype')?.async('string')).toBe('application/hwp+zip');
    expect(summaryHwpx.sectionXml).toContain('5학년 과정중심평가 연구회');
    expect(summaryHwpx.sectionXml).toContain('중복참여');
  });

  it('생성된 1_전학공_운영계획서.hwpx를 역파싱 임포트하면 학교명·공동체명·회원·월별계획이 복원된다', async () => {
    const sample = createSampleWorkspace();
    const audit = auditPlcBudget(
      sample.config.budgetRules,
      sample.logs,
      sample.receipts,
      sample.config.members,
    );
    const builtPlan = await buildSingleHwpx('plan', sample, audit);

    const imported = await importPlanFromHwpxBytes(builtPlan.bytes);
    expect(imported.schoolName).toBe('한빛초등학교');
    expect(imported.academicYear).toBe(2026);
    expect(imported.communityName).toBe('배움나눔 AI·에듀테크 수업연구회');
    expect(imported.members?.length).toBe(6);
    expect(imported.monthlyPlans?.length).toBe(6);
    expect(imported.purpose).toContain('학생 주도성');

    const merged = mergeImportedHwpxIntoConfig(sample.config, imported);
    expect(merged.schoolName).toBe('한빛초등학교');
  });
});
