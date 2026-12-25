import type {
  ActivitySessionLog,
  BudgetAuditReport,
  ParsedReceipt,
} from '../../types/plc';

export type PreAuditGrade = 'A' | 'B' | 'C' | 'D';

export interface PreAuditFinding {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  category: 'BUDGET' | 'DATE_DRIFT' | 'EVIDENCE' | 'TRAINING';
  title: string;
  detail: string;
}

export interface PreAuditReport {
  score: number; // 0..100
  grade: PreAuditGrade;
  summary: string;
  evidenceCoveragePercent: number;
  attachedEvidenceCount: number;
  totalReceiptCount: number;
  findings: PreAuditFinding[];
}

function diffDaysBetweenIsoDates(dateA: string, dateB: string): number | null {
  const tA = Date.parse(dateA);
  const tB = Date.parse(dateB);
  if (Number.isNaN(tA) || Number.isNaN(tB)) return null;
  return Math.round(Math.abs(tA - tB) / (1000 * 60 * 60 * 24));
}

/**
 * 정산 반려 사전 감사 엔진 (Pre-Audit)
 * - 예산 규정 위반(1인당 협의비, 비중, 총액 초과)
 * - 활동록-협의비 영수증 일자 괴리(±3일 초과) 및 회의록 미연동 협의비 검출
 * - 마스킹 영수증 이미지 증빙 첨부율
 * - 직무연수 이수 기준(80% 출석/시수) 미달 교원 점검
 */
export function runPreAuditCheck(
  logs: ActivitySessionLog[],
  receipts: ParsedReceipt[],
  audit: BudgetAuditReport,
): PreAuditReport {
  const findings: PreAuditFinding[] = [];
  const logById = new Map(logs.map((l) => [l.id, l]));
  let penalty = 0;

  // 1) 예산 규정 오류 및 경고
  if (audit.errorCount > 0) {
    penalty += Math.min(45, audit.errorCount * 20);
    findings.push({
      id: 'budget-errors',
      severity: 'critical',
      category: 'BUDGET',
      title: `예산·협의비 필수 규정 위반 ${audit.errorCount}건`,
      detail: '1인당 협의비 상한 초과, 협의비 비중 초과 또는 총 지원금 초과 건이 있으면 정산이 반려됩니다.',
    });
  }

  if (audit.warningCount > 0) {
    penalty += Math.min(18, audit.warningCount * 5);
    findings.push({
      id: 'budget-warnings',
      severity: 'warning',
      category: 'BUDGET',
      title: `예산·OCR 확인 필요 항목 ${audit.warningCount}건`,
      detail: '목별 배정액 초과, 품목 합계 불일치, 일회성 몰아쓰기 주의 또는 OCR 저신뢰도 건을 점검하세요.',
    });
  }

  // 2) 협의비 영수증 ↔ 활동록(회의록) 연동 및 일자 괴리 점검
  for (const r of receipts) {
    if (r.budgetCategory !== 'REFRESHMENT') continue;

    if (!r.sessionId) {
      penalty += 8;
      findings.push({
        id: `unlinked-ref-${r.id}`,
        severity: 'warning',
        category: 'DATE_DRIFT',
        title: `[${r.merchantName}] 협의비에 활동록(회의록) 미연동`,
        detail: `${r.receiptDate} 집행된 협의비 영수증에 대응하는 활동록을 연동해야 감사 증빙이 완결됩니다.`,
      });
      continue;
    }

    const linkedLog = logById.get(r.sessionId);
    if (linkedLog) {
      const gapDays = diffDaysBetweenIsoDates(r.receiptDate, linkedLog.date);
      if (gapDays !== null && gapDays > 3) {
        penalty += 10;
        findings.push({
          id: `date-drift-${r.id}`,
          severity: 'warning',
          category: 'DATE_DRIFT',
          title: `[${r.merchantName}] 협의비 결제일(${r.receiptDate}) ↔ 활동일(${linkedLog.date}) ${gapDays}일 차이`,
          detail: '수업나눔 사전·사후 협의회 다과비는 활동일 당일(또는 인접일) 결제가 원칙입니다. 연동 회차나 결제일자를 확인하세요.',
        });
      }
    }
  }

  // 3) 영수증 이미지 증빙 첨부율
  const totalReceiptCount = receipts.length;
  const attachedEvidenceCount = receipts.filter((r) => Boolean(r.maskedImageDataUrl)).length;
  const evidenceCoveragePercent =
    totalReceiptCount > 0
      ? Math.round((attachedEvidenceCount / totalReceiptCount) * 1000) / 10
      : 100;

  if (totalReceiptCount > 0 && attachedEvidenceCount < totalReceiptCount) {
    const missing = totalReceiptCount - attachedEvidenceCount;
    penalty += Math.min(12, Math.ceil((missing / totalReceiptCount) * 12));
    findings.push({
      id: 'missing-evidence-images',
      severity: 'info',
      category: 'EVIDENCE',
      title: `영수증 이미지 미첨부 ${missing}건 (첨부율 ${evidenceCoveragePercent.toFixed(0)}%)`,
      detail: '종이 영수증을 별첨할 수 있으나, 마스킹 업로드해 두면 5_영수증_증빙철.hwpx에 자동 수록됩니다.',
    });
  }

  // 4) 직무연수 이수 기준(80% 출석/목표 시수) 미달 교원 안내
  const unqualifiedMembers = audit.memberHours.filter((m) => !m.isQualified);
  if (audit.memberHours.length > 0 && unqualifiedMembers.length > 0) {
    penalty += Math.min(10, unqualifiedMembers.length * 3);
    const names = unqualifiedMembers.map((m) => `${m.name}(${m.accumulatedHours}h)`).join(', ');
    findings.push({
      id: 'training-shortfall',
      severity: 'info',
      category: 'TRAINING',
      title: `직무연수 이수 기준(${audit.targetTrainingHours}h · ${audit.minAttendanceRatePercent}%) 미달 ${unqualifiedMembers.length}명`,
      detail: `추가 협의회 참여 필요: ${names}`,
    });
  }

  const score = Math.max(0, Math.min(100, 100 - penalty));
  const grade: PreAuditGrade =
    audit.errorCount > 0
      ? score >= 60
        ? 'C'
        : 'D'
      : score >= 90
        ? 'A'
        : score >= 75
          ? 'B'
          : score >= 60
            ? 'C'
            : 'D';

  const summary =
    grade === 'A'
      ? '정산 및 감사 제출 준비가 매우 우수합니다.'
      : grade === 'B'
        ? '필수 규정은 적합하나 일부 증빙·시수 확인 항목을 보완하면 완벽합니다.'
        : grade === 'C'
          ? '정산 반려 가능성이 있는 주의/위반 항목을 수정한 뒤 제출하세요.'
          : '필수 예산·협의비 규정 위반이 다수 감지되어 즉시 수정이 필요합니다.';

  return {
    score,
    grade,
    summary,
    evidenceCoveragePercent,
    attachedEvidenceCount,
    totalReceiptCount,
    findings,
  };
}
