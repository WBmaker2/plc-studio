import type { BudgetAuditReport, PlcWorkspaceData } from '../../../types/plc';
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
 * 6_직무연수_출석부_이수현황.hwpx 섹션 빌더
 * 경상북도교육청 특수분야 직무연수 연계 시 제출하는 교원 × 회차 출석 매트릭스 및 본인 서명부
 */
export function buildAttendanceSheetSectionXml(
  workspace: PlcWorkspaceData,
  audit: BudgetAuditReport,
): string {
  resetHwpxIdCounter();
  const { config, logs } = workspace;
  const sortedLogs = [...logs].sort((a, b) => a.sessionNumber - b.sessionNumber);
  const blocks: string[] = [];

  if (config.includeApprovalBox) {
    blocks.push(buildApprovalBoxXml(config.approvalRoles));
  }

  blocks.push(
    titleParagraph(
      `${config.academicYear}학년도 전문적 학습공동체 직무연수 출석부 및 이수현황`,
      `${config.schoolName || 'OO학교'} · ${config.communityName || '전문적 학습공동체'} (기준: ${audit.targetTrainingHours}시간 편성 · ${audit.minAttendanceRatePercent}% 이상 출석)`,
    ),
  );

  // 1. 회차별 운영 일자 및 시수 안내표
  blocks.push(headingParagraph('1. 회차별 운영 일시 및 인정 시수'));
  const sessionRows: TableRowSpec[] = [
    {
      isHeader: true,
      cells: [
        { text: '회차', align: 'center' },
        { text: '운영 일자', align: 'center' },
        { text: '시간', align: 'center' },
        { text: '인정 시수', align: 'center' },
        { text: '장소', align: 'center' },
        { text: '협의 주제', align: 'center' },
      ],
    },
    ...(sortedLogs.length > 0
      ? sortedLogs.map((l): TableRowSpec => ({
          cells: [
            { text: `${l.sessionNumber}회`, align: 'center', bold: true },
            { text: l.date, align: 'center' },
            { text: `${l.startTime}~${l.endTime}`, align: 'center' },
            { text: `${l.durationHours}h`, align: 'center', bold: true },
            { text: l.location || '-', align: 'center' },
            { text: l.topic || '-' },
          ],
        }))
      : [
          {
            cells: [{ text: '등록된 활동 회차가 없습니다.', align: 'center' as const, colSpan: 6 }],
          } satisfies TableRowSpec,
        ]),
    {
      isSummary: true,
      cells: [
        { text: '합계', align: 'center', bold: true, colSpan: 3 },
        { text: `${audit.totalHours}시간`, align: 'center', bold: true },
        { text: `총 ${sortedLogs.length}회 운영`, align: 'center', colSpan: 2 },
      ],
    },
  ];
  blocks.push(buildTableXml([9, 15, 16, 11, 15, 34], sessionRows));

  // 2. 교원 × 회차 출석 매트릭스 및 본인 확인 서명부 (최대 10회차까지 한 표에 표시, 초과 시 분할)
  blocks.push(headingParagraph('2. 교원별 출석부 및 직무연수 이수 판정표'));
  const sessionChunks: typeof sortedLogs[] = [];
  const MAX_COLS = 8;
  if (sortedLogs.length === 0) {
    sessionChunks.push([]);
  } else {
    for (let i = 0; i < sortedLogs.length; i += MAX_COLS) {
      sessionChunks.push(sortedLogs.slice(i, i + MAX_COLS));
    }
  }

  sessionChunks.forEach((chunk, chunkIdx) => {
    if (chunkIdx > 0) {
      blocks.push(
        p(`출석부 계속 (${chunk[0]?.sessionNumber}회차 ~ ${chunk[chunk.length - 1]?.sessionNumber}회차)`, {
          paraPrId: 0,
          charPrId: 4,
          pageBreak: true,
        }),
      );
    }

    const sessionColWeight = chunk.length > 0 ? Math.max(5, Math.floor(38 / chunk.length)) : 0;
    const weights = [
      7, // No
      13, // 성명(직책)
      ...chunk.map(() => sessionColWeight),
      13, // 출석률
      11, // 누적시수
      11, // 이수판정
      7, // 서명
    ];

    const matrixRows: TableRowSpec[] = [
      {
        isHeader: true,
        cells: [
          { text: 'No', align: 'center' },
          { text: '성명(직책)', align: 'center' },
          ...chunk.map((l) => ({ text: `${l.sessionNumber}회\n(${l.durationHours}h)`, align: 'center' as const })),
          { text: '출석률', align: 'center' },
          { text: '누적시수', align: 'center' },
          { text: '이수판정', align: 'center' },
          { text: '서명', align: 'center' },
        ],
      },
      ...(audit.memberHours.length > 0
        ? audit.memberHours.map((m, idx): TableRowSpec => ({
            cells: [
              { text: String(idx + 1), align: 'center' },
              { text: `${m.name}\n(${m.role})`, align: 'center', bold: m.role === '대표교사' },
              ...chunk.map((l) => ({
                text: l.attendeeIds.includes(m.memberId) ? '○' : '×',
                align: 'center' as const,
                bold: l.attendeeIds.includes(m.memberId),
                alert: !l.attendeeIds.includes(m.memberId),
              })),
              {
                text: `${m.attendedSessions}/${m.totalSessions}\n(${m.attendanceRatePercent.toFixed(0)}%)`,
                align: 'center',
              },
              { text: `${m.accumulatedHours}시간`, align: 'right', bold: true },
              {
                text: m.isQualified ? '이수' : '미달',
                align: 'center',
                bold: true,
                alert: !m.isQualified,
              },
              { text: '', align: 'center' },
            ],
          }))
        : [
            {
              cells: [
                {
                  text: '등록된 회원이 없습니다.',
                  align: 'center' as const,
                  colSpan: 6 + chunk.length,
                },
              ],
            } satisfies TableRowSpec,
          ]),
    ];

    blocks.push(buildTableXml(weights, matrixRows));
  });

  blocks.push(
    p(
      `※ 직무연수 이수 기준: 전체 편성 ${audit.targetTrainingHours}시간 중 ${audit.minAttendanceRatePercent}% 이상(${Math.round(audit.targetTrainingHours * (audit.minAttendanceRatePercent / 100) * 10) / 10}시간 이상) 출석 및 참여 시 이수 인정 (현재 충족: ${audit.qualifiedMemberCount}/${audit.memberHours.length}명).`,
      { paraPrId: 0, charPrId: 4 },
    ),
  );
  blocks.push(p('위와 같이 전문적 학습공동체 직무연수 출석 및 이수 현황을 확인합니다.', { paraPrId: 1, charPrId: 0 }));
  blocks.push(p('끝.', { paraPrId: 1, charPrId: 6 }));

  return wrapSectionXml(blocks);
}
