import type { PlcWorkspaceData } from '../../../types/plc';
import {
  bulletParagraph,
  buildTableXml,
  headingParagraph,
  p,
  resetHwpxIdCounter,
  titleParagraph,
  wrapSectionXml,
} from './hwpxPrimitives';

export function buildLogSectionXml(workspace: PlcWorkspaceData): string {
  resetHwpxIdCounter();
  const { config, logs } = workspace;
  const memberMap = new Map(config.members.map((m) => [m.id, m]));
  const sortedLogs = [...logs].sort((a, b) => a.sessionNumber - b.sessionNumber);
  const totalHours = sortedLogs.reduce((acc, l) => acc + l.durationHours, 0);

  const blocks: string[] = [];
  blocks.push(
    titleParagraph(
      `${config.academicYear}학년도 전문적 학습공동체 월별 활동록`,
      `${config.schoolName || 'OO학교'} · ${config.communityName || '전문적 학습공동체'} (총 ${sortedLogs.length}회 / 누적 ${Math.round(totalHours * 10) / 10}시간)`,
    ),
  );

  if (sortedLogs.length === 0) {
    blocks.push(p('누적된 월별 활동록이 없습니다. 활동 기록을 추가한 뒤 다시 출력해 주세요.'));
    return wrapSectionXml(blocks);
  }

  sortedLogs.forEach((log, idx) => {
    const attendeeNames = log.attendeeIds
      .map((id) => memberMap.get(id)?.name)
      .filter((name): name is string => Boolean(name && name.trim()))
      .join(', ');

    const attendeeText = attendeeNames
      ? `${log.attendeeCount}명 (${attendeeNames})`
      : `${log.attendeeCount}명`;

    // 2회차부터 페이지 나누기 적용
    blocks.push(
      headingParagraph(
        `[제${log.sessionNumber}회차] ${log.topic || '정기 협의회'}`,
        idx > 0,
      ),
    );

    blocks.push(
      buildTableXml([18, 32, 18, 32], [
        {
          cells: [
            { text: '활동 일시', align: 'center', bold: true },
            { text: `${log.date} ${log.startTime}~${log.endTime} (${log.durationHours}시간)` },
            { text: '활동 장소', align: 'center', bold: true },
            { text: log.location || '-' },
          ],
        },
        {
          cells: [
            { text: '참석 인원', align: 'center', bold: true },
            { text: attendeeText, colSpan: 3 },
          ],
        },
        {
          cells: [
            { text: '협의 주제', align: 'center', bold: true },
            { text: log.topic || '-', colSpan: 3, bold: true },
          ],
        },
        {
          cells: [
            { text: '활동 개요', align: 'center', bold: true },
            { text: log.formalSummary || log.rawMemo || '-', colSpan: 3 },
          ],
        },
      ]),
    );

    blocks.push(p('가. 주요 논의 내용', { paraPrId: 0, charPrId: 6 }));
    if (log.discussionPoints.length > 0) {
      for (const point of log.discussionPoints) {
        blocks.push(bulletParagraph(point));
      }
    } else {
      blocks.push(bulletParagraph(log.rawMemo || '세부 논의 내용 미기재'));
    }

    blocks.push(p('나. 수업 적용 및 차기 실천 과제', { paraPrId: 0, charPrId: 6 }));
    if (log.actionItems.length > 0) {
      for (const action of log.actionItems) {
        blocks.push(bulletParagraph(action));
      }
    } else {
      blocks.push(bulletParagraph('수업 적용 및 차기 협의회 공유 예정'));
    }

    if (log.photos.length > 0) {
      const captions = log.photos
        .map((ph, pIdx) => `사진${pIdx + 1}: ${ph.caption || '활동 증빙 사진'}`)
        .join(' / ');
      blocks.push(
        p(`※ 로컬 보관 활동 증빙 사진 ${log.photos.length}매 (${captions})`, {
          paraPrId: 0,
          charPrId: 4,
        }),
      );
    }
  });

  blocks.push(p('끝.', { paraPrId: 1, charPrId: 6 }));
  return wrapSectionXml(blocks);
}
