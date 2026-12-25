import { Plus, ShieldCheck, Trash2, Users } from 'lucide-react';
import type { LocalMember } from '../../types/plc';

interface MemberMapCardProps {
  members: LocalMember[];
  onAddMember: () => void;
  onUpdateMember: (id: string, patch: Partial<LocalMember>) => void;
  onRemoveMember: (id: string) => void;
}

export function MemberMapCard({
  members,
  onAddMember,
  onUpdateMember,
  onRemoveMember,
}: MemberMapCardProps) {
  return (
    <section className="rounded-2xl border border-[#E2DFD5] bg-white p-5 shadow-2xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Users className="h-4 w-4 text-[#1E4D3B]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[#1C1B18]">
            3. 회원 교사 명단 ({members.length}명)
          </h2>
        </div>
        <button
          type="button"
          onClick={onAddMember}
          className="inline-flex items-center gap-1 rounded-lg border border-[#D6D2C4] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          회원 추가
        </button>
      </div>

      <p className="flex items-center gap-1.5 rounded-lg bg-[#EAF1EE]/70 px-3 py-2 text-[11px] text-[#1E4D3B]">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          <strong>LocalMemberMap:</strong> 교사 실명은 브라우저 로컬에만 저장되며 Gemini API로 전송되지 않고,
          최종 <code>.hwpx</code> 생성 시에만 결합됩니다.
        </span>
      </p>

      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
        {members.map((member) => (
          <div
            key={member.id}
            className="grid grid-cols-12 items-center gap-1.5 rounded-lg border border-[#EEECE4] bg-[#FAF9F5] p-2"
          >
            <select
              aria-label="직책"
              value={member.role}
              onChange={(e) =>
                onUpdateMember(member.id, {
                  role: e.target.value as LocalMember['role'],
                })
              }
              className="col-span-3 rounded border border-[#D6D2C4] bg-white px-1.5 py-1 text-xs"
            >
              <option value="대표교사">대표교사</option>
              <option value="총무">총무</option>
              <option value="회원">회원</option>
            </select>
            <input
              type="text"
              aria-label="교사 성명"
              value={member.name}
              onChange={(e) => onUpdateMember(member.id, { name: e.target.value })}
              placeholder="성명"
              className="col-span-3 rounded border border-[#D6D2C4] bg-white px-2 py-1 text-xs font-medium"
            />
            <input
              type="text"
              aria-label="담당 학년 또는 교과"
              value={member.subjectOrGrade}
              onChange={(e) => onUpdateMember(member.id, { subjectOrGrade: e.target.value })}
              placeholder="학년·교과"
              className="col-span-5 rounded border border-[#D6D2C4] bg-white px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() => onRemoveMember(member.id)}
              aria-label={`${member.name || '회원'} 삭제`}
              className="col-span-1 flex justify-center rounded p-1 text-[#5C5A52] hover:bg-red-50 hover:text-red-700 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
