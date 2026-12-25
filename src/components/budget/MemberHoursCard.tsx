import { useId } from 'react';
import { Award, CheckCircle2, Clock } from 'lucide-react';
import type { BudgetAuditReport } from '../../types/plc';

interface MemberHoursCardProps {
  audit: BudgetAuditReport;
  compact?: boolean;
}

export function MemberHoursCard({ audit, compact = false }: MemberHoursCardProps) {
  const titleId = useId();

  if (audit.memberHours.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-[#E2DFD5] bg-white p-5 shadow-2xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-[#1E4D3B]" aria-hidden="true" />
          <h3 id={titleId} className="text-sm font-bold text-[#1C1B18]">
            회원별 누적 이수시간 &amp; 직무연수 이수 판정
          </h3>
        </div>
        <span className="rounded-full bg-[#EAF1EE] px-2.5 py-1 text-[11px] font-semibold text-[#1E4D3B] tabular-nums">
          기준: {audit.targetTrainingHours}시간 편성 · {audit.minAttendanceRatePercent}% 이상 출석 (
          {audit.qualifiedMemberCount}/{audit.memberHours.length}명 충족)
        </span>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby={titleId}
        className="table-wrapper rounded-xl border border-[#EEECE4]"
      >
        <table className="text-xs">
          <thead className="bg-[#FAF9F5] text-[#5C5A52]">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-bold">회원 (직책)</th>
              {!compact && <th scope="col" className="px-3 py-2 text-left font-bold">담당</th>}
              <th scope="col" className="px-3 py-2 text-center font-bold">출석 현황</th>
              <th scope="col" className="px-3 py-2 text-right font-bold">누적 시수</th>
              <th scope="col" className="px-3 py-2 text-center font-bold">이수 판정</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEECE4] tabular-nums">
            {audit.memberHours.map((m) => (
              <tr key={m.memberId} className="bg-white">
                <td className="px-3 py-2 font-semibold text-[#1C1B18]">
                  {m.name}{' '}
                  <span className="text-[11px] font-normal text-[#5C5A52]">({m.role})</span>
                </td>
                {!compact && <td className="px-3 py-2 text-[#5C5A52]">{m.subjectOrGrade}</td>}
                <td className="px-3 py-2 text-center text-[#1C1B18]">
                  {m.attendedSessions}/{m.totalSessions}회 ({m.attendanceRatePercent.toFixed(0)}%)
                </td>
                <td className="px-3 py-2 text-right font-bold text-[#1E4D3B]">
                  {m.accumulatedHours}시간
                </td>
                <td className="px-3 py-2 text-center">
                  {m.isQualified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      이수 충족
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {m.requiredHoursForCredit}h 중 {m.accumulatedHours}h
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
