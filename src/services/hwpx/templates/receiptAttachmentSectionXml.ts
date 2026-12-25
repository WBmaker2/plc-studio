import {
  BUDGET_CATEGORY_LABELS,
  type BudgetAuditReport,
  type PlcWorkspaceData,
} from '../../../types/plc';
import { formatKRW } from '../../budget/plcBudgetEngine';
import { registerHwpxImage, type HwpxBinaryImage } from '../hwpxImageHelper';
import {
  buildApprovalBoxXml,
  buildTableXml,
  buildTwoColumnImageGridXml,
  headingParagraph,
  p,
  resetHwpxIdCounter,
  titleParagraph,
  wrapSectionXml,
  type TableRowSpec,
} from './hwpxPrimitives';

/**
 * 5_영수증_증빙철.hwpx 섹션 빌더
 * 마스킹 완료된 영수증 이미지를 BinData/로 임베딩하여 A4 2열 증빙 대지로 자동 배치합니다.
 */
export function buildReceiptAttachmentSectionXml(
  workspace: PlcWorkspaceData,
  audit: BudgetAuditReport,
): { sectionXml: string; binImages: HwpxBinaryImage[] } {
  resetHwpxIdCounter();
  const binImages: HwpxBinaryImage[] = [];
  const { config, receipts } = workspace;
  const sortedReceipts = [...receipts].sort((a, b) =>
    a.receiptDate.localeCompare(b.receiptDate),
  );

  const blocks: string[] = [];

  if (config.includeApprovalBox) {
    blocks.push(buildApprovalBoxXml(config.approvalRoles));
  }

  blocks.push(
    titleParagraph(
      `${config.academicYear}학년도 전문적 학습공동체 지출 영수증 증빙철`,
      `${config.schoolName || 'OO학교'} · ${config.communityName || '전문적 학습공동체'} (총 ${sortedReceipts.length}건 / 집행액 ${formatKRW(audit.totalSpent)})`,
    ),
  );

  blocks.push(
    p(
      '※ 본 증빙철의 모든 영수증 이미지는 개인정보·법인카드 정보 보호를 위해 카드번호·승인번호·결제자 영역이 로컬 마스킹 처리되었습니다.',
      { paraPrId: 0, charPrId: 4 },
    ),
  );

  const attachedCards: Array<{ image: HwpxBinaryImage; title: string; caption: string }> = [];
  const noImageReceipts: typeof sortedReceipts = [];

  sortedReceipts.forEach((r, idx) => {
    const rAudit = audit.receiptAudits[r.id];
    const perPersonNote =
      r.budgetCategory === 'REFRESHMENT' && rAudit?.perPersonAmount !== null
        ? ` / 1인당 ${formatKRW(rAudit.perPersonAmount)}`
        : '';

    if (r.maskedImageDataUrl) {
      const img = registerHwpxImage(binImages, r.maskedImageDataUrl, {
        widthPx: 900,
        heightPx: 1200,
        maxWidthHwp: 21000,
        maxHeightHwp: 22000,
      });
      if (img) {
        attachedCards.push({
          image: img,
          title: `[증빙 #${idx + 1}] ${r.receiptDate} · ${BUDGET_CATEGORY_LABELS[r.budgetCategory]}`,
          caption: `${r.merchantName} | ${formatKRW(r.totalAmount)}${perPersonNote}`,
        });
        return;
      }
    }
    noImageReceipts.push(r);
  });

  if (attachedCards.length > 0) {
    blocks.push(headingParagraph(`1. 마스킹 영수증 이미지 증빙 대지 (${attachedCards.length}건)`));
    // A4 1페이지당 4매(2×2) 기준으로 페이지 나누기
    for (let i = 0; i < attachedCards.length; i += 4) {
      if (i > 0) {
        blocks.push(
          p(`영수증 증빙 대지 (계속 — ${i + 1}~${Math.min(i + 4, attachedCards.length)}번)`, {
            paraPrId: 0,
            charPrId: 4,
            pageBreak: true,
          }),
        );
      }
      blocks.push(buildTwoColumnImageGridXml(attachedCards.slice(i, i + 4), 24500));
    }
  } else {
    blocks.push(headingParagraph('1. 마스킹 영수증 이미지 증빙 대지'));
    blocks.push(
      p(
        '현재 첨부된 마스킹 영수증 사진이 없습니다. 탭 3 [영수증 마스킹 업로드 & 배치 OCR]에서 영수증 사진을 첨부하면 이 페이지에 자동 배치됩니다.',
      ),
    );
  }

  if (noImageReceipts.length > 0) {
    blocks.push(
      headingParagraph(
        `2. 수동 입력·이미지 미첨부 지출 내역 (${noImageReceipts.length}건 — 별도 종이 영수증 첨부)`,
        attachedCards.length > 0,
      ),
    );
    const rows: TableRowSpec[] = [
      {
        isHeader: true,
        cells: [
          { text: 'No', align: 'center' },
          { text: '집행일자', align: 'center' },
          { text: '예산목', align: 'center' },
          { text: '상호명', align: 'center' },
          { text: '집행액', align: 'center' },
          { text: '비고', align: 'center' },
        ],
      },
      ...noImageReceipts.map((r, idx): TableRowSpec => ({
        cells: [
          { text: String(idx + 1), align: 'center' },
          { text: r.receiptDate, align: 'center' },
          { text: BUDGET_CATEGORY_LABELS[r.budgetCategory], align: 'center' },
          { text: r.merchantName },
          { text: formatKRW(r.totalAmount), align: 'right', bold: true },
          { text: r.memo || '종이 영수증 별첨' },
        ],
      })),
    ];
    blocks.push(buildTableXml([8, 15, 16, 23, 16, 22], rows));
  }

  blocks.push(p('끝.', { paraPrId: 1, charPrId: 6 }));
  return { sectionXml: wrapSectionXml(blocks), binImages };
}
