import type { SchoolAggregationReport } from '../../coordinator/schoolAggregator';
import { formatKRW } from '../../budget/plcBudgetEngine';
import {
  buildApprovalBoxXml,
  buildTableXml,
  headingParagraph,
  p,
  resetHwpxIdCounter,
  titleParagraph,
  wrapSectionXml,
  type TableRowSpec,
} from './hwpxPrimitives';

/**
 * 연구부 취합 담당자용: 학교_전학공_총괄_취합보고서.hwpx 섹션 빌더
 */
export function buildSchoolSummarySectionXml(report: SchoolAggregationReport): string {
  resetHwpxIdCounter();
  const blocks: string[] = [];

  blocks.push(buildApprovalBoxXml(['담당', '연구부장', '교감', '교장']));

  blocks.push(
    titleParagraph(
      `${report.academicYear}학년도 학교 전문적 학습공동체 총괄 운영·정산 취합보고서`,
      `${report.schoolName} · 총 ${report.communityCount}개 공동체 통합 집계`,
    ),
  );

  // 1. 학교 전체 총괄 현황
  blocks.push(headingParagraph('1. 학교 전체 운영 및 예산 집행 총괄'));
  blocks.push(
    buildTableXml([22, 28, 22, 28], [
      {
        cells: [
          { text: '운영 공동체 수', align: 'center', bold: true },
          { text: `총 ${report.communityCount}개 팀`, bold: true },
          { text: '참여 교원(실인원)', align: 'center', bold: true },
          {
            text: `${report.uniqueTeacherCount}명 (이수 충족 ${report.qualifiedTeacherCount}명 / 중복 참여 ${report.duplicateTeacherCount}명)`,
          },
        ],
      },
      {
        cells: [
          { text: '총 활동 실적', align: 'center', bold: true },
          { text: `총 ${report.totalSessions}회 / 누적 ${report.totalHours}시간` },
          { text: '규정 위반 공동체', align: 'center', bold: true },
          {
            text: `${report.totalErrorCommunities}개 팀 (주의 ${report.totalWarningCommunities}개 팀)`,
            alert: report.totalErrorCommunities > 0,
            bold: true,
          },
        ],
      },
      {
        cells: [
          { text: '총 지원금 / 집행액', align: 'center', bold: true },
          { text: `${formatKRW(report.totalGrant)} / ${formatKRW(report.totalSpent)}`, bold: true },
          { text: '전체 집행률 / 잔액', align: 'center', bold: true },
          {
            text: `${report.overallExecutionRatePercent.toFixed(1)}% / ${formatKRW(report.totalRemaining)}`,
            bold: true,
          },
        ],
      },
    ]),
  );

  // 2. 공동체별 운영 및 정산 현황표
  blocks.push(headingParagraph('2. 공동체별 운영 실적 및 정산 점검 현황'));
  const commRows: TableRowSpec[] = [
    {
      isHeader: true,
      cells: [
        { text: 'No', align: 'center' },
        { text: '공동체명', align: 'center' },
        { text: '실적(회/h)', align: 'center' },
        { text: '배정액', align: 'center' },
        { text: '집행액(률)', align: 'center' },
        { text: '잔액', align: 'center' },
        { text: '점검(등급)', align: 'center' },
      ],
    },
    ...(report.communities.length > 0
      ? report.communities.map((c, idx): TableRowSpec => ({
          cells: [
            { text: String(idx + 1), align: 'center' },
            { text: `${c.communityName}\n(${c.memberCount}명)`, bold: true },
            { text: `${c.totalSessions}회\n${c.totalHours}h`, align: 'center' },
            { text: formatKRW(c.totalGrant), align: 'right' },
            { text: `${formatKRW(c.totalSpent)}\n(${c.executionRatePercent.toFixed(1)}%)`, align: 'right' },
            { text: formatKRW(c.totalRemaining), align: 'right', alert: c.totalRemaining < 0 },
            {
              text:
                c.status === 'ERROR'
                  ? `위반 ${c.errorCount}건(${c.preAuditGrade})`
                  : c.status === 'WARN'
                    ? `주의 ${c.warningCount}건(${c.preAuditGrade})`
                    : `적합(${c.preAuditGrade})`,
              align: 'center',
              bold: true,
              alert: c.status === 'ERROR',
            },
          ],
        }))
      : [
          {
            cells: [{ text: '취합된 공동체가 없습니다.', align: 'center' as const, colSpan: 7 }],
          } satisfies TableRowSpec,
        ]),
    {
      isSummary: true,
      cells: [
        { text: '학교 합계', align: 'center', bold: true, colSpan: 2 },
        { text: `${report.totalSessions}회 / ${report.totalHours}h`, align: 'center', bold: true },
        { text: formatKRW(report.totalGrant), align: 'right', bold: true },
        {
          text: `${formatKRW(report.totalSpent)} (${report.overallExecutionRatePercent.toFixed(1)}%)`,
          align: 'right',
          bold: true,
        },
        { text: formatKRW(report.totalRemaining), align: 'right', bold: true },
        { text: `위반 ${report.totalErrorCommunities}팀`, align: 'center', bold: true },
      ],
    },
  ];
  blocks.push(buildTableXml([6, 24, 12, 14, 16, 14, 14], commRows));

  // 3. 학교 전체 교원 직무연수 통합 이수 명단
  blocks.push(headingParagraph('3. 학교 전체 교원 직무연수 이수 통합 명단 (중복 참여 점검 포함)', true));
  const teacherRows: TableRowSpec[] = [
    {
      isHeader: true,
      cells: [
        { text: 'No', align: 'center' },
        { text: '성명', align: 'center' },
        { text: '담당', align: 'center' },
        { text: '소속 공동체 및 이수 시수', align: 'center' },
        { text: '합산 시수', align: 'center' },
        { text: '중복 / 판정', align: 'center' },
      ],
    },
    ...(report.teacherRosters.length > 0
      ? report.teacherRosters.map((t, idx): TableRowSpec => ({
          cells: [
            { text: String(idx + 1), align: 'center' },
            { text: t.name, align: 'center', bold: true },
            { text: t.subjectOrGrade, align: 'center' },
            {
              text: t.communities
                .map((c) => `${c.communityName} (${c.hours}h · ${c.isQualified ? '이수' : '미달'})`)
                .join('\n'),
            },
            { text: `${t.totalCombinedHours}시간`, align: 'right', bold: true },
            {
              text: `${t.isDuplicateParticipant ? '중복참여 / ' : ''}${t.anyQualified ? '이수충족' : '미달'}`,
              align: 'center',
              bold: true,
              alert: !t.anyQualified,
            },
          ],
        }))
      : [
          {
            cells: [{ text: '집계된 교원 명단이 없습니다.', align: 'center' as const, colSpan: 6 }],
          } satisfies TableRowSpec,
        ]),
  ];
  blocks.push(buildTableXml([7, 13, 15, 38, 12, 15], teacherRows));

  blocks.push(p('끝.', { paraPrId: 1, charPrId: 6 }));
  return wrapSectionXml(blocks);
}
