import type { BudgetAuditReport, PlcWorkspaceData } from '../../../types/plc';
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

export function buildReportSectionXml(
  workspace: PlcWorkspaceData,
  audit: BudgetAuditReport,
): string {
  resetHwpxIdCounter();
  const { config, logs, finalReport } = workspace;
  const blocks: string[] = [];

  if (config.includeApprovalBox) {
    blocks.push(buildApprovalBoxXml(config.approvalRoles));
  }

  blocks.push(
    titleParagraph(
      `${config.academicYear}학년도 전문적 학습공동체 운영 결과보고서`,
      `${config.schoolName || 'OO학교'} · ${config.communityName || '전문적 학습공동체'}`,
    ),
  );

  // 1. 연간 운영 실적 요약표
  blocks.push(headingParagraph('1. 연간 운영 실적 요약'));
  blocks.push(
    buildTableXml([22, 28, 22, 28], [
      {
        cells: [
          { text: '공동체명', align: 'center', bold: true },
          { text: config.communityName || '-' },
          { text: '운영 기간', align: 'center', bold: true },
          { text: config.operatingPeriod || '-' },
        ],
      },
      {
        cells: [
          { text: '연구 주제', align: 'center', bold: true },
          { text: config.researchTopic || '-', colSpan: 3 },
        ],
      },
      {
        cells: [
          { text: '참여 교원 수', align: 'center', bold: true },
          { text: `${config.members.length}명` },
          { text: '총 활동 횟수 / 시간', align: 'center', bold: true },
          { text: `총 ${audit.totalSessions}회 / 누적 ${audit.totalHours}시간`, bold: true },
        ],
      },
      {
        cells: [
          { text: '총 지원금 / 집행액', align: 'center', bold: true },
          { text: `${formatKRW(audit.totalGrant)} / ${formatKRW(audit.totalSpent)}`, bold: true },
          { text: '집행률 / 잔액', align: 'center', bold: true },
          { text: `${audit.executionRatePercent.toFixed(1)}% / ${formatKRW(audit.totalRemaining)}` },
        ],
      },
    ]),
  );

  // 2. 연간 운영 총평
  blocks.push(headingParagraph('2. 연간 운영 총평'));
  blocks.push(
    p(
      finalReport?.executiveSummary ||
        `${config.academicYear}학년도 동안 총 ${logs.length}회(${audit.totalHours}시간)의 정기 협의회 및 수업 나눔을 운영하였으며, 지원금 ${formatKRW(audit.totalGrant)} 중 ${formatKRW(audit.totalSpent)}(${audit.executionRatePercent.toFixed(1)}%)을 적정하게 집행하였음.`,
    ),
  );

  // 3. 주요 운영 성과
  blocks.push(headingParagraph('3. 연간 주요 운영 성과'));
  const achievements =
    finalReport && finalReport.keyAchievements.length > 0
      ? finalReport.keyAchievements
      : logs.map((l) => `[${l.sessionNumber}회차] ${l.topic}: ${l.formalSummary || l.rawMemo}`);

  for (const ach of achievements) {
    blocks.push(bulletParagraph(ach));
  }

  // 4. 수업·평가 적용 실천 사례
  blocks.push(headingParagraph('4. 수업·평가 적용 실천 사례'));
  const caseRows: TableRowSpec[] = [
    {
      isHeader: true,
      cells: [
        { text: '실천 사례명', align: 'center' },
        { text: '수업·평가 적용 내용', align: 'center' },
        { text: '학생 변화 및 교육적 효과', align: 'center' },
      ],
    },
    ...(finalReport && finalReport.classroomApplicationCases.length > 0
      ? finalReport.classroomApplicationCases.map((c): TableRowSpec => ({
          cells: [
            { text: c.title, bold: true },
            { text: c.description },
            { text: c.impact },
          ],
        }))
      : [
          {
            cells: [
              {
                text: '연말 결과보고서 AI 종합을 실행하거나 실천 사례를 입력해 주세요.',
                align: 'center' as const,
                colSpan: 3,
              },
            ],
          } satisfies TableRowSpec,
        ]),
  ];
  blocks.push(buildTableXml([24, 42, 34], caseRows));

  // 5. 지원금 예산 집행 총평
  blocks.push(headingParagraph('5. 지원금 예산 집행 총평'));
  blocks.push(
    p(
      finalReport?.budgetExecutionReview ||
        `총 지원금 ${formatKRW(audit.totalGrant)} 중 ${formatKRW(audit.totalSpent)}(집행률 ${audit.executionRatePercent.toFixed(1)}%, 잔액 ${formatKRW(audit.totalRemaining)})을 집행하였으며, 협의비 비중은 ${audit.refreshmentRatioPercent.toFixed(1)}%(상한 ${audit.maxRefreshmentRatioPercent}%)로 집행 규정을 준수하였음.`,
    ),
  );
  if (finalReport?.codeExecutionVerificationNote) {
    blocks.push(
      p(`※ 정량 검산 확인: ${finalReport.codeExecutionVerificationNote}`, {
        paraPrId: 0,
        charPrId: 4,
      }),
    );
  }

  // 6. 회원별 누적 이수시간 및 직무연수 이수 현황표 (로컬 실명 결합)
  if (audit.memberHours.length > 0) {
    blocks.push(
      headingParagraph(
        `6. 회원별 누적 이수시간 및 직무연수 이수 현황 (기준: ${audit.targetTrainingHours}시간 편성 · ${audit.minAttendanceRatePercent}% 이상 출석)`,
      ),
    );
    const memberRows: TableRowSpec[] = [
      {
        isHeader: true,
        cells: [
          { text: '직책', align: 'center' },
          { text: '성명', align: 'center' },
          { text: '담당 학년·교과', align: 'center' },
          { text: '출석(회/률)', align: 'center' },
          { text: '누적 이수시간', align: 'center' },
          { text: '이수 판정', align: 'center' },
        ],
      },
      ...audit.memberHours.map((m): TableRowSpec => ({
        cells: [
          { text: m.role, align: 'center' },
          { text: m.name, align: 'center', bold: m.role === '대표교사' },
          { text: m.subjectOrGrade, align: 'center' },
          {
            text: `${m.attendedSessions}/${m.totalSessions}회 (${m.attendanceRatePercent.toFixed(1)}%)`,
            align: 'center',
          },
          { text: `${m.accumulatedHours}시간`, align: 'right', bold: true },
          {
            text: m.isQualified ? '이수 충족' : `미달(기준 ${m.requiredHoursForCredit}h)`,
            align: 'center',
            bold: true,
            alert: !m.isQualified,
          },
        ],
      })),
    ];
    blocks.push(buildTableXml([14, 15, 22, 19, 14, 16], memberRows));
  }

  // 7. 운영 성찰 및 차년도 발전 방안
  blocks.push(headingParagraph(audit.memberHours.length > 0 ? '7. 운영 성찰 및 차년도 발전 방안' : '6. 운영 성찰 및 차년도 발전 방안'));
  blocks.push(p('가. 성찰 및 보완 과제', { paraPrId: 0, charPrId: 6 }));
  const reflections =
    finalReport && finalReport.reflectionsAndChallenges.length > 0
      ? finalReport.reflectionsAndChallenges
      : ['정기 협의 시간 확보 및 학년 간 공동 연구 연계성 강화가 필요함.'];
  for (const r of reflections) {
    blocks.push(bulletParagraph(r));
  }

  blocks.push(p('나. 차년도 발전 방안 및 제언', { paraPrId: 0, charPrId: 6 }));
  const suggestions =
    finalReport && finalReport.nextYearSuggestions.length > 0
      ? finalReport.nextYearSuggestions
      : ['누적된 수업·평가 자료를 교내 아카이브로 공유하여 차년도 공동체 운영에 환류할 예정임.'];
  for (const s of suggestions) {
    blocks.push(bulletParagraph(s));
  }

  blocks.push(p('끝.', { paraPrId: 1, charPrId: 6 }));
  return wrapSectionXml(blocks);
}
