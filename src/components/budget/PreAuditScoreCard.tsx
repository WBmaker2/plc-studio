import { AlertTriangle, CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import type { PreAuditReport } from '../../services/budget/preAuditChecker';

interface PreAuditScoreCardProps {
  preAudit: PreAuditReport;
}

const GRADE_STYLES: Record<PreAuditReport['grade'], string> = {
  A: 'bg-emerald-700 text-white',
  B: 'bg-[#1E4D3B] text-white',
  C: 'bg-amber-600 text-white',
  D: 'bg-red-700 text-white',
};

export function PreAuditScoreCard({ preAudit }: PreAuditScoreCardProps) {
  return (
    <section className="rounded-2xl border border-[#E2DFD5] bg-white p-5 shadow-2xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-extrabold shadow-xs ${GRADE_STYLES[preAudit.grade]}`}
            aria-label={`정산 사전 감사 등급 ${preAudit.grade}`}
          >
            {preAudit.grade}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#1C1B18]">
                정산 반려 사전 감사 점수 ({preAudit.score} / 100점)
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF9F5] border border-[#E2DFD5] px-2 py-0.5 text-[11px] font-semibold text-[#5C5A52] tabular-nums">
                <ShieldCheck className="h-3 w-3 text-[#1E4D3B]" aria-hidden="true" />
                영수증 이미지 첨부 {preAudit.attachedEvidenceCount}/{preAudit.totalReceiptCount}건 (
                {preAudit.evidenceCoveragePercent.toFixed(0)}%)
              </span>
            </div>
            <p className="text-xs text-[#5C5A52] mt-0.5">{preAudit.summary}</p>
          </div>
        </div>
      </div>

      {preAudit.findings.length > 0 ? (
        <ul className="space-y-1.5 border-t border-[#EEECE4] pt-3 text-xs">
          {preAudit.findings.map((f) => (
            <li key={f.id} className="flex items-start gap-2">
              {f.severity === 'critical' ? (
                <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              ) : f.severity === 'warning' ? (
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <Info className="h-3.5 w-3.5 text-[#1E4D3B] shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span className="text-[#1C1B18]">
                <strong className="font-semibold">{f.title}</strong>
                <span className="text-[#5C5A52]"> — {f.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex items-center gap-2 border-t border-[#EEECE4] pt-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          <span>일자 괴리·증빙 누락·예산 규정 위반 없이 정산 제출 준비가 완벽합니다.</span>
        </div>
      )}
    </section>
  );
}
