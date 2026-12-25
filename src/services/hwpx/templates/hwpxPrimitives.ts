import { escapeXml } from '../xmlEscape';

/**
 * A4 세로 (210mm × 297mm = 59528 × 84188 HWPUNIT)
 * 좌우 여백 각 20mm (5669 HWPUNIT) → 본문 가용 너비 = 48190 HWPUNIT
 */
export const A4_PAGE_WIDTH = 59528;
export const A4_PAGE_HEIGHT = 84188;
export const A4_MARGIN_LEFT = 5669;
export const A4_MARGIN_RIGHT = 5669;
export const A4_MARGIN_TOP = 5669;
export const A4_MARGIN_BOTTOM = 4252;
export const A4_CONTENT_WIDTH = A4_PAGE_WIDTH - A4_MARGIN_LEFT - A4_MARGIN_RIGHT; // 48190

let runningId = 1000;
export function resetHwpxIdCounter(): void {
  runningId = 1000;
}
function nextId(): string {
  runningId += 1;
  return String(runningId);
}

export interface ParagraphOptions {
  paraPrId?: number;
  charPrId?: number;
  pageBreak?: boolean;
}

export function p(text: string, options: ParagraphOptions = {}): string {
  const paraPrId = options.paraPrId ?? 0;
  const charPrId = options.charPrId ?? 0;
  const pageBreak = options.pageBreak ? '1' : '0';
  const lines = text.split('\n');
  const runs = lines
    .map(
      (line) =>
        `<hp:run charPrIDRef="${charPrId}"><hp:t>${escapeXml(line)}</hp:t></hp:run>`,
    )
    .join('');
  return `<hp:p id="${nextId()}" paraPrIDRef="${paraPrId}" styleIDRef="0" pageBreak="${pageBreak}" columnBreak="0" merged="0">${runs}</hp:p>`;
}

export function titleParagraph(title: string, subtitle?: string): string {
  const parts = [p(title, { paraPrId: 1, charPrId: 1 })];
  if (subtitle) {
    parts.push(p(subtitle, { paraPrId: 1, charPrId: 4 }));
  }
  return parts.join('\n');
}

export function headingParagraph(text: string, pageBreak = false): string {
  return p(text, { paraPrId: 3, charPrId: 2, pageBreak });
}

export function bulletParagraph(text: string): string {
  return p(`◦ ${text}`, { paraPrId: 4, charPrId: 0 });
}

export interface TableCellSpec {
  text: string;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
  alert?: boolean;
  colSpan?: number;
}

export interface TableRowSpec {
  cells: TableCellSpec[];
  isHeader?: boolean;
  isSummary?: boolean;
}

/**
 * 열 너비 비율(weights)을 A4 본문 너비(48190 HWPUNIT)에 정확히 1 HWPUNIT 오차 없이 분배합니다.
 */
export function distributeColumnWidths(weights: number[], totalWidth = A4_CONTENT_WIDTH): number[] {
  const sum = weights.reduce((acc, w) => acc + w, 0);
  if (sum <= 0 || weights.length === 0) return [totalWidth];
  const widths = weights.map((w) => Math.floor((w / sum) * totalWidth));
  const assigned = widths.reduce((acc, w) => acc + w, 0);
  widths[widths.length - 1] += totalWidth - assigned;
  return widths;
}

export function buildTableXml(columnWeights: number[], rows: TableRowSpec[]): string {
  const colWidths = distributeColumnWidths(columnWeights);
  const colCnt = colWidths.length;
  const rowCnt = rows.length;
  const tableId = nextId();

  const rowsXml = rows
    .map((row, rowIndex) => {
      const borderFillId = row.isHeader ? 3 : row.isSummary ? 4 : 2;
      let colCursor = 0;

      const cellsXml = row.cells
        .map((cell) => {
          const span = Math.max(1, cell.colSpan ?? 1);
          const cellWidth = colWidths
            .slice(colCursor, colCursor + span)
            .reduce((acc, w) => acc + w, 0);
          const colAddr = colCursor;
          colCursor += span;

          const paraPrId =
            cell.align === 'center' ? 1 : cell.align === 'right' ? 2 : row.isHeader ? 1 : 0;
          const charPrId = cell.alert
            ? 5
            : row.isHeader
              ? 3
              : cell.bold || row.isSummary
                ? 6
                : 0;

          const cellParagraphs = cell.text
            .split('\n')
            .map(
              (line) =>
                `<hp:p id="${nextId()}" paraPrIDRef="${paraPrId}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${charPrId}"><hp:t>${escapeXml(line)}</hp:t></hp:run></hp:p>`,
            )
            .join('');

          return `<hp:tc name="" header="${row.isHeader ? '1' : '0'}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${borderFillId}">
  <hp:subList id="${nextId()}" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
    ${cellParagraphs}
  </hp:subList>
  <hp:cellAddr colAddr="${colAddr}" rowAddr="${rowIndex}"/>
  <hp:cellSpan colSpan="${span}" rowSpan="1"/>
  <hp:cellSz width="${cellWidth}" height="1800"/>
  <hp:cellMargin left="220" right="220" top="140" bottom="140"/>
</hp:tc>`;
        })
        .join('\n');

      return `<hp:tr>\n${cellsXml}\n</hp:tr>`;
    })
    .join('\n');

  return `<hp:p id="${nextId()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
  <hp:run charPrIDRef="0">
    <hp:tbl id="${tableId}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rowCnt}" colCnt="${colCnt}" cellSpacing="0" borderFillIDRef="2" noAdjust="0">
      <hp:sz width="${A4_CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="${rowCnt * 1800}" heightRelTo="ABSOLUTE" protect="0"/>
      <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
      <hp:outMargin left="0" right="0" top="180" bottom="240"/>
      <hp:inMargin left="220" right="220" top="140" bottom="140"/>
      ${rowsXml}
    </hp:tbl>
  </hp:run>
</hp:p>`;
}

/**
 * OWPML section0.xml 문서 래퍼 (A4 용지 및 공문서 표준 여백 정의 포함)
 */
export function wrapSectionXml(bodyXmlBlocks: string[]): string {
  const secPrXml = `<hp:p id="${nextId()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
  <hp:run charPrIDRef="0">
    <hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">
      <hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>
      <hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>
      <hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>
      <hp:pagePr landscape="WIDELY" width="${A4_PAGE_WIDTH}" height="${A4_PAGE_HEIGHT}" gutterType="LEFT_ONLY">
        <hp:margin header="2834" footer="2834" gutter="0" left="${A4_MARGIN_LEFT}" right="${A4_MARGIN_RIGHT}" top="${A4_MARGIN_TOP}" bottom="${A4_MARGIN_BOTTOM}"/>
      </hp:pagePr>
    </hp:secPr>
  </hp:run>
</hp:p>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head">
${secPrXml}
${bodyXmlBlocks.join('\n')}
</hs:sec>
`;
}
