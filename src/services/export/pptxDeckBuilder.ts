import type { BudgetAuditReport, PlcWorkspaceData } from '../../types/plc';
import { formatKRW } from '../budget/plcBudgetEngine';
import { sanitizeFilename } from '../hwpx/xmlEscape';

/**
 * 연말 성과 나눔회용 16:9 파워포인트(.pptx) 동적 생성기
 * pptxgenjs는 실제 다운로드 클릭 시에만 동적 import되어 초기 번들 크기에 영향을 주지 않습니다.
 */
export async function exportPresentationPptx(
  workspace: PlcWorkspaceData,
  audit: BudgetAuditReport,
): Promise<string> {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();

  const { config, logs, finalReport } = workspace;
  const baseName = sanitizeFilename(config.communityName || '전학공');
  const filename = `성과나눔회_${config.academicYear}_${baseName}.pptx`;

  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'PLCStudio';
  pptx.title = `${config.academicYear}학년도 ${config.communityName} 운영 성과 나눔회`;

  const BG = 'F6F5F1';
  const FOREST = '1E4D3B';
  const INK = '1C1B18';
  const MUTED = '5C5A52';
  const CARD = 'FFFFFF';
  const LINE = 'E2DFD5';
  const FONT = 'Malgun Gothic';

  // Slide 1: Cover
  const s1 = pptx.addSlide();
  s1.background = { color: FOREST };
  s1.addText(`${config.schoolName || 'OO학교'} · ${config.categoryType}`, {
    x: 0.8,
    y: 1.2,
    w: 8.4,
    h: 0.45,
    fontFace: FONT,
    fontSize: 14,
    color: 'C8E2D7',
    bold: true,
  });
  s1.addText(`${config.academicYear}학년도\n${config.communityName || '전문적 학습공동체'}`, {
    x: 0.8,
    y: 1.8,
    w: 8.4,
    h: 1.7,
    fontFace: FONT,
    fontSize: 34,
    color: 'FFFFFF',
    bold: true,
  });
  s1.addText(config.researchTopic || '연간 운영 성과 나눔회', {
    x: 0.8,
    y: 3.65,
    w: 8.4,
    h: 0.75,
    fontFace: FONT,
    fontSize: 16,
    color: 'E7F1EC',
  });
  s1.addText(
    `운영 기간: ${config.operatingPeriod}   |   참여 교원 ${config.members.length}명   |   총 ${audit.totalSessions}회 (${audit.totalHours}시간)`,
    {
      x: 0.8,
      y: 4.85,
      w: 8.4,
      h: 0.4,
      fontFace: FONT,
      fontSize: 12,
      color: 'C8E2D7',
    },
  );

  // Slide 2: Executive KPI & Summary
  const s2 = pptx.addSlide();
  s2.background = { color: BG };
  s2.addText('01. 연간 운영 실적 및 총평', {
    x: 0.6,
    y: 0.45,
    w: 8.8,
    h: 0.5,
    fontFace: FONT,
    fontSize: 22,
    color: FOREST,
    bold: true,
  });

  const kpis = [
    { label: '총 활동 실적', value: `${audit.totalSessions}회 (${audit.totalHours}시간)` },
    { label: '직무연수 이수', value: `${audit.qualifiedMemberCount} / ${audit.memberHours.length}명` },
    { label: '예산 집행률', value: `${audit.executionRatePercent.toFixed(1)}%` },
    { label: '지원금 잔액', value: formatKRW(audit.totalRemaining) },
  ];

  kpis.forEach((k, idx) => {
    const x = 0.6 + idx * 2.25;
    s2.addShape(pptx.ShapeType.roundRect, {
      x,
      y: 1.15,
      w: 2.1,
      h: 1.15,
      fill: { color: CARD },
      line: { color: LINE, pt: 1 },
      rectRadius: 0.08,
    });
    s2.addText(k.label, {
      x: x + 0.12,
      y: 1.28,
      w: 1.86,
      h: 0.3,
      fontFace: FONT,
      fontSize: 11,
      color: MUTED,
      align: 'center',
    });
    s2.addText(k.value, {
      x: x + 0.1,
      y: 1.62,
      w: 1.9,
      h: 0.5,
      fontFace: FONT,
      fontSize: 16,
      color: FOREST,
      bold: true,
      align: 'center',
    });
  });

  s2.addShape(pptx.ShapeType.roundRect, {
    x: 0.6,
    y: 2.55,
    w: 8.85,
    h: 2.55,
    fill: { color: CARD },
    line: { color: LINE, pt: 1 },
    rectRadius: 0.08,
  });
  s2.addText('연간 운영 총평', {
    x: 0.85,
    y: 2.72,
    w: 8.3,
    h: 0.35,
    fontFace: FONT,
    fontSize: 13,
    color: FOREST,
    bold: true,
  });
  s2.addText(
    finalReport?.executiveSummary ||
      `${config.academicYear}학년도 동안 총 ${audit.totalSessions}회(${audit.totalHours}시간)의 정기 협의회 및 수업 나눔을 운영하였으며, 지원금 ${formatKRW(audit.totalGrant)} 중 ${formatKRW(audit.totalSpent)}(${audit.executionRatePercent.toFixed(1)}%)을 집행하였습니다.`,
    {
      x: 0.85,
      y: 3.12,
      w: 8.3,
      h: 1.8,
      fontFace: FONT,
      fontSize: 13,
      color: INK,
      valign: 'top',
    },
  );

  // Slide 3: Monthly Activity Timeline
  const s3 = pptx.addSlide();
  s3.background = { color: BG };
  s3.addText('02. 월별 주요 활동 발자취', {
    x: 0.6,
    y: 0.45,
    w: 8.8,
    h: 0.5,
    fontFace: FONT,
    fontSize: 22,
    color: FOREST,
    bold: true,
  });

  const timelineRows = [
    [
      { text: '회차', options: { bold: true, fill: { color: 'EAF1EE' }, align: 'center' as const } },
      { text: '일자', options: { bold: true, fill: { color: 'EAF1EE' }, align: 'center' as const } },
      { text: '시수', options: { bold: true, fill: { color: 'EAF1EE' }, align: 'center' as const } },
      { text: '협의 주제 및 주요 성과', options: { bold: true, fill: { color: 'EAF1EE' } } },
    ],
    ...logs.slice(0, 8).map((l) => [
      { text: `${l.sessionNumber}회`, options: { align: 'center' as const, bold: true } },
      { text: l.date, options: { align: 'center' as const } },
      { text: `${l.durationHours}h`, options: { align: 'center' as const } },
      { text: l.topic || l.formalSummary.slice(0, 50) },
    ]),
  ];

  s3.addTable(timelineRows, {
    x: 0.6,
    y: 1.1,
    w: 8.85,
    colW: [0.8, 1.4, 0.8, 5.85],
    fontFace: FONT,
    fontSize: 11,
    color: INK,
    border: { type: 'solid', pt: 0.75, color: LINE },
    fill: { color: CARD },
    valign: 'middle',
  });

  // Slide 4: Classroom Application Cases + Activity Photos
  const s4 = pptx.addSlide();
  s4.background = { color: BG };
  s4.addText('03. 수업·평가 실천 사례', {
    x: 0.6,
    y: 0.45,
    w: 8.8,
    h: 0.5,
    fontFace: FONT,
    fontSize: 22,
    color: FOREST,
    bold: true,
  });

  const cases =
    finalReport && finalReport.classroomApplicationCases.length > 0
      ? finalReport.classroomApplicationCases.slice(0, 3)
      : logs.slice(0, 3).map((l) => ({
          title: l.topic,
          description: l.formalSummary || l.rawMemo,
          impact: l.actionItems[0] || '학생 참여 및 수업 전문성 향상',
        }));

  cases.forEach((c, idx) => {
    const y = 1.15 + idx * 1.35;
    s4.addShape(pptx.ShapeType.roundRect, {
      x: 0.6,
      y,
      w: 8.85,
      h: 1.2,
      fill: { color: CARD },
      line: { color: LINE, pt: 1 },
      rectRadius: 0.08,
    });
    s4.addText(`${idx + 1}. ${c.title}`, {
      x: 0.82,
      y: y + 0.1,
      w: 8.4,
      h: 0.32,
      fontFace: FONT,
      fontSize: 13,
      color: FOREST,
      bold: true,
    });
    s4.addText(`${c.description}\n▶ 효과: ${c.impact}`, {
      x: 0.82,
      y: y + 0.44,
      w: 8.4,
      h: 0.68,
      fontFace: FONT,
      fontSize: 11,
      color: INK,
      valign: 'top',
    });
  });

  // Optional Activity Photo Gallery Slide if photos exist
  const allPhotos = logs.flatMap((l) =>
    l.photos.map((ph) => ({
      dataUrl: ph.dataUrl,
      caption: `[${l.sessionNumber}회차] ${ph.caption || l.topic}`,
    })),
  );
  if (allPhotos.length > 0) {
    const sPhoto = pptx.addSlide();
    sPhoto.background = { color: BG };
    sPhoto.addText('03-2. 활동 현장 갤러리', {
      x: 0.6,
      y: 0.45,
      w: 8.8,
      h: 0.5,
      fontFace: FONT,
      fontSize: 22,
      color: FOREST,
      bold: true,
    });

    allPhotos.slice(0, 4).forEach((ph, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 0.6 + col * 4.55;
      const y = 1.1 + row * 2.15;
      sPhoto.addImage({
        data: ph.dataUrl,
        x,
        y,
        w: 4.25,
        h: 1.65,
        sizing: { type: 'contain', w: 4.25, h: 1.65 },
      });
      sPhoto.addText(ph.caption, {
        x,
        y: y + 1.7,
        w: 4.25,
        h: 0.3,
        fontFace: FONT,
        fontSize: 10,
        color: MUTED,
        align: 'center',
      });
    });
  }

  // Slide 5: Budget Execution Table
  const s5 = pptx.addSlide();
  s5.background = { color: BG };
  s5.addText('04. 지원금 예산 집행 총괄', {
    x: 0.6,
    y: 0.45,
    w: 8.8,
    h: 0.5,
    fontFace: FONT,
    fontSize: 22,
    color: FOREST,
    bold: true,
  });

  const budgetRows = [
    [
      { text: '예산 목', options: { bold: true, fill: { color: 'EAF1EE' }, align: 'center' as const } },
      { text: '배정액', options: { bold: true, fill: { color: 'EAF1EE' }, align: 'right' as const } },
      { text: '집행액', options: { bold: true, fill: { color: 'EAF1EE' }, align: 'right' as const } },
      { text: '잔액', options: { bold: true, fill: { color: 'EAF1EE' }, align: 'right' as const } },
      { text: '집행률', options: { bold: true, fill: { color: 'EAF1EE' }, align: 'right' as const } },
    ],
    ...audit.categorySummaries.map((c) => [
      { text: c.label, options: { bold: true } },
      { text: formatKRW(c.allocated), options: { align: 'right' as const } },
      { text: formatKRW(c.spent), options: { align: 'right' as const } },
      { text: formatKRW(c.remaining), options: { align: 'right' as const } },
      { text: `${c.executionRatePercent.toFixed(1)}%`, options: { align: 'right' as const } },
    ]),
    [
      { text: '총합계', options: { bold: true, fill: { color: 'F3F2EC' } } },
      { text: formatKRW(audit.totalGrant), options: { bold: true, fill: { color: 'F3F2EC' }, align: 'right' as const } },
      { text: formatKRW(audit.totalSpent), options: { bold: true, fill: { color: 'F3F2EC' }, align: 'right' as const } },
      { text: formatKRW(audit.totalRemaining), options: { bold: true, fill: { color: 'F3F2EC' }, align: 'right' as const } },
      { text: `${audit.executionRatePercent.toFixed(1)}%`, options: { bold: true, fill: { color: 'F3F2EC' }, align: 'right' as const } },
    ],
  ];

  s5.addTable(budgetRows, {
    x: 0.6,
    y: 1.15,
    w: 8.85,
    colW: [2.45, 1.75, 1.75, 1.65, 1.25],
    fontFace: FONT,
    fontSize: 12,
    color: INK,
    border: { type: 'solid', pt: 0.75, color: LINE },
    fill: { color: CARD },
  });

  s5.addText(
    `협의비 집행 비중: ${audit.refreshmentRatioPercent.toFixed(1)}% (기준 ${audit.maxRefreshmentRatioPercent}% 이하)   |   1인당 협의비 상한: ${formatKRW(audit.maxRefreshmentPerPerson)}   |   규정 위반: ${audit.errorCount}건`,
    {
      x: 0.6,
      y: 4.65,
      w: 8.85,
      h: 0.45,
      fontFace: FONT,
      fontSize: 12,
      color: FOREST,
      bold: true,
    },
  );

  // Slide 6: Reflections & Next Year Suggestions
  const s6 = pptx.addSlide();
  s6.background = { color: BG };
  s6.addText('05. 성찰 및 차년도 발전 방안', {
    x: 0.6,
    y: 0.45,
    w: 8.8,
    h: 0.5,
    fontFace: FONT,
    fontSize: 22,
    color: FOREST,
    bold: true,
  });

  const reflections =
    finalReport && finalReport.reflectionsAndChallenges.length > 0
      ? finalReport.reflectionsAndChallenges
      : ['정기 협의 시간의 사전 확보와 수업 나눔 중심 운영이 효과적이었음.'];
  const suggestions =
    finalReport && finalReport.nextYearSuggestions.length > 0
      ? finalReport.nextYearSuggestions
      : ['연간 개발 수업·평가 자료를 학교 공동 아카이브로 공유하고 차년도 운영에 환류할 예정임.'];

  s6.addShape(pptx.ShapeType.roundRect, {
    x: 0.6,
    y: 1.15,
    w: 4.25,
    h: 3.9,
    fill: { color: CARD },
    line: { color: LINE, pt: 1 },
    rectRadius: 0.08,
  });
  s6.addText('운영 성찰 및 보완 과제', {
    x: 0.8,
    y: 1.32,
    w: 3.85,
    h: 0.35,
    fontFace: FONT,
    fontSize: 14,
    color: FOREST,
    bold: true,
  });
  s6.addText(reflections.map((r) => `• ${r}`).join('\n\n'), {
    x: 0.8,
    y: 1.8,
    w: 3.85,
    h: 3.05,
    fontFace: FONT,
    fontSize: 12,
    color: INK,
    valign: 'top',
  });

  s6.addShape(pptx.ShapeType.roundRect, {
    x: 5.15,
    y: 1.15,
    w: 4.3,
    h: 3.9,
    fill: { color: CARD },
    line: { color: LINE, pt: 1 },
    rectRadius: 0.08,
  });
  s6.addText('차년도 발전 방안 및 제언', {
    x: 5.35,
    y: 1.32,
    w: 3.9,
    h: 0.35,
    fontFace: FONT,
    fontSize: 14,
    color: FOREST,
    bold: true,
  });
  s6.addText(suggestions.map((s) => `• ${s}`).join('\n\n'), {
    x: 5.35,
    y: 1.8,
    w: 3.9,
    h: 3.05,
    fontFace: FONT,
    fontSize: 12,
    color: INK,
    valign: 'top',
  });

  await pptx.writeFile({ fileName: filename });
  return filename;
}
