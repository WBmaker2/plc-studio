import { BUDGET_CATEGORIES, BUDGET_CATEGORY_LABELS, type PlcWorkspaceData } from '../../../types/plc';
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

export function buildPlanSectionXml(workspace: PlcWorkspaceData): string {
  resetHwpxIdCounter();
  const { config } = workspace;
  const { annualPlan, budgetRules, members } = config;
  const blocks: string[] = [];

  if (config.includeApprovalBox) {
    blocks.push(buildApprovalBoxXml(config.approvalRoles));
  }

  blocks.push(
    titleParagraph(
      `${config.academicYear}학년도 전문적 학습공동체 운영계획서`,
      `${config.schoolName || 'OO학교'} · ${config.communityName || '전문적 학습공동체'}`,
    ),
  );

  // 1. 기본 개요 표
  blocks.push(headingParagraph('1. 기본 현황'));
  blocks.push(
    buildTableXml([22, 28, 22, 28], [
      {
        cells: [
          { text: '학교명', align: 'center', bold: true },
          { text: config.schoolName || '-' },
          { text: '공동체명', align: 'center', bold: true },
          { text: config.communityName || '-' },
        ],
      },
      {
        cells: [
          { text: '운영 유형', align: 'center', bold: true },
          { text: config.categoryType || '-' },
          { text: '운영 기간', align: 'center', bold: true },
          { text: config.operatingPeriod || '-' },
        ],
      },
      {
        cells: [
          { text: '정기 협의 일정', align: 'center', bold: true },
          { text: config.meetingSchedule || '-' },
          { text: '회원 수 / 지원금', align: 'center', bold: true },
          { text: `${members.length}명 / ${formatKRW(budgetRules.totalGrant)}` },
        ],
      },
      {
        cells: [
          { text: '연구 주제', align: 'center', bold: true },
          { text: config.researchTopic || '-', colSpan: 3 },
        ],
      },
    ]),
  );

  // 2. 운영 목적
  blocks.push(headingParagraph('2. 운영 목적'));
  blocks.push(
    p(
      annualPlan.purpose ||
        '교사 간 협력적 연구와 수업 나눔을 통해 학생 중심 교육과정 운영 및 수업·평가 전문성을 신장함을 목적으로 함.',
    ),
  );

  // 3. 운영 방침
  blocks.push(headingParagraph('3. 운영 방침'));
  const principles =
    annualPlan.operatingPrinciples.length > 0
      ? annualPlan.operatingPrinciples
      : ['정기 협의회를 중심으로 독서 토론, 공동 수업 설계, 수업 나눔을 실천함.'];
  for (const item of principles) {
    blocks.push(bulletParagraph(item));
  }

  // 4. 회원 명단 표 (로컬 실명 결합)
  blocks.push(headingParagraph('4. 회원 명단'));
  const memberRows: TableRowSpec[] = [
    {
      isHeader: true,
      cells: [
        { text: '순번', align: 'center' },
        { text: '직책', align: 'center' },
        { text: '성명', align: 'center' },
        { text: '담당 학년·교과', align: 'center' },
        { text: '역할·비고', align: 'center' },
      ],
    },
    ...(members.length > 0
      ? members.map((m, idx): TableRowSpec => ({
          cells: [
            { text: String(idx + 1), align: 'center' },
            { text: m.role, align: 'center' },
            { text: m.name || '(미기재)', align: 'center', bold: m.role === '대표교사' },
            { text: m.subjectOrGrade || '-', align: 'center' },
            { text: m.note || '-' },
          ],
        }))
      : [
          {
            cells: [{ text: '등록된 회원이 없습니다.', align: 'center' as const, colSpan: 5 }],
          } satisfies TableRowSpec,
        ]),
  ];
  blocks.push(buildTableXml([10, 16, 18, 26, 30], memberRows));

  // 5. 월별 추진 계획 표
  blocks.push(headingParagraph('5. 월별 추진 계획'));
  const monthlyRows: TableRowSpec[] = [
    {
      isHeader: true,
      cells: [
        { text: '월', align: 'center' },
        { text: '추진 주제', align: 'center' },
        { text: '세부 활동 내용', align: 'center' },
        { text: '예정 시수', align: 'center' },
        { text: '예산 계획', align: 'center' },
      ],
    },
    ...(annualPlan.monthlyPlans.length > 0
      ? annualPlan.monthlyPlans.map((mp): TableRowSpec => ({
          cells: [
            { text: `${mp.month}월`, align: 'center', bold: true },
            { text: mp.title },
            { text: mp.activitySummary },
            { text: `${mp.plannedHours}시간`, align: 'center' },
            { text: mp.plannedBudgetNote || '-' },
          ],
        }))
      : [
          {
            cells: [{ text: '월별 추진 계획을 입력하거나 AI 초안을 생성해 주세요.', align: 'center' as const, colSpan: 5 }],
          } satisfies TableRowSpec,
        ]),
  ];
  blocks.push(buildTableXml([9, 26, 39, 11, 15], monthlyRows));

  // 6. 지원금 예산 집행 계획 표
  blocks.push(headingParagraph('6. 지원금 예산 집행 계획'));
  const totalAllocated = BUDGET_CATEGORIES.reduce(
    (sum, cat) => sum + (budgetRules.categoryAllocations[cat] ?? 0),
    0,
  );
  const budgetRows: TableRowSpec[] = [
    {
      isHeader: true,
      cells: [
        { text: '예산 목', align: 'center' },
        { text: '배정액', align: 'center' },
        { text: '구성비', align: 'center' },
        { text: '집행 기준 및 비고', align: 'center' },
      ],
    },
    ...BUDGET_CATEGORIES.map((cat): TableRowSpec => {
      const alloc = budgetRules.categoryAllocations[cat] ?? 0;
      const ratio =
        budgetRules.totalGrant > 0 ? ((alloc / budgetRules.totalGrant) * 100).toFixed(1) : '0.0';
      const note =
        cat === 'REFRESHMENT'
          ? `1인 1회 ${formatKRW(budgetRules.maxRefreshmentPerPerson)} 이하, 총액의 ${budgetRules.maxRefreshmentRatioPercent}% 이하 준수`
          : cat === 'BOOK'
            ? '연구 주제 관련 전문 도서 구입'
            : cat === 'MATERIAL'
              ? '수업·평가 자료 제작 및 실습 재료비'
              : cat === 'LECTURER'
                ? '외부 전문가 초청 연수 강사비'
                : '사례집 인쇄·제본 등 기타 운영비';
      return {
        cells: [
          { text: BUDGET_CATEGORY_LABELS[cat], align: 'center', bold: true },
          { text: formatKRW(alloc), align: 'right' },
          { text: `${ratio}%`, align: 'right' },
          { text: note },
        ],
      };
    }),
    {
      isSummary: true,
      cells: [
        { text: '합계 (총 지원금)', align: 'center', bold: true },
        { text: formatKRW(totalAllocated), align: 'right', bold: true },
        { text: '100.0%', align: 'right', bold: true },
        { text: `총 지원금 한도: ${formatKRW(budgetRules.totalGrant)}` },
      ],
    },
  ];
  blocks.push(buildTableXml([22, 18, 12, 48], budgetRows));

  // 7. 기대 효과
  blocks.push(headingParagraph('7. 기대 효과'));
  const outcomes =
    annualPlan.expectedOutcomes.length > 0
      ? annualPlan.expectedOutcomes
      : ['교사 전문성 신장 및 학생 중심 수업·평가 문화 확산'];
  for (const out of outcomes) {
    blocks.push(bulletParagraph(out));
  }

  blocks.push(p('끝.', { paraPrId: 1, charPrId: 6 }));

  return wrapSectionXml(blocks);
}
