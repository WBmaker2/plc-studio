import { useId, useState } from 'react';
import {
  FileDown,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  applyPresetToBudgetRules,
  EDUCATION_OFFICE_PRESETS,
  getPresetById,
} from '../../data/budgetPresets';
import { formatKRW } from '../../services/budget/plcBudgetEngine';
import {
  generateAnnualPlanDraft,
  regenerateMonthlyPlansOnly,
} from '../../services/gemini/plcPipeline';
import {
  BUDGET_CATEGORIES,
  BUDGET_CATEGORY_LABELS,
  type BudgetCategory,
  type EducationOfficePresetId,
  type LocalMember,
  type MonthlyPlanItem,
  type PlcConfig,
} from '../../types/plc';

interface AnnualPlanTabProps {
  config: PlcConfig;
  apiKey: string;
  onUpdateConfig: (updater: (prev: PlcConfig) => PlcConfig) => void;
  onDownloadPlanHwpx: () => void;
  onOpenApiKeyModal: () => void;
}

export function AnnualPlanTab({
  config,
  apiKey,
  onUpdateConfig,
  onDownloadPlanHwpx,
  onOpenApiKeyModal,
}: AnnualPlanTabProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegeneratingMonthly, setIsRegeneratingMonthly] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const baseId = useId();
  const activePreset = getPresetById(config.budgetRules.officePresetId);

  const totalAllocated = BUDGET_CATEGORIES.reduce(
    (sum, cat) => sum + (config.budgetRules.categoryAllocations[cat] ?? 0),
    0,
  );
  const allocationDiff = config.budgetRules.totalGrant - totalAllocated;

  const handleGeneratePlan = async () => {
    if (!apiKey.trim()) {
      setErrorMsg('Gemini API 키가 필요합니다. 상단 [API 키] 버튼에서 무료 키를 입력해 주세요.');
      return;
    }
    if (!config.researchTopic.trim()) {
      setErrorMsg('연구 주제를 먼저 입력해 주세요.');
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);
    setStatusMsg('Stage 1: 연초 운영계획서 생성 요청 중...');

    try {
      const draft = await generateAnnualPlanDraft(apiKey, config, (msg) => setStatusMsg(msg));
      onUpdateConfig((prev) => ({
        ...prev,
        annualPlan: {
          ...draft,
          generatedAt: new Date().toISOString(),
        },
      }));
      setStatusMsg('연초 운영계획서 공문 초안이 생성되었습니다. 오른쪽에서 자유롭게 다듬으세요.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '계획서 생성 중 오류가 발생했습니다.');
      setStatusMsg(null);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRegenerateMonthlyOnly = async () => {
    if (!apiKey.trim()) {
      setErrorMsg('월별 계획표 부분 재생성에는 Gemini API 키가 필요합니다.');
      return;
    }
    setIsRegeneratingMonthly(true);
    setErrorMsg(null);
    setStatusMsg('월별 추진 계획표만 목표 시수에 맞춰 재생성 중...');
    try {
      const monthlyPlans = await regenerateMonthlyPlansOnly(apiKey, config, (msg) =>
        setStatusMsg(msg),
      );
      onUpdateConfig((prev) => ({
        ...prev,
        annualPlan: {
          ...prev.annualPlan,
          monthlyPlans,
          generatedAt: new Date().toISOString(),
        },
      }));
      setStatusMsg('월별 추진 계획표가 새롭게 편성되었습니다.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '월별 계획 재생성에 실패했습니다.');
      setStatusMsg(null);
    } finally {
      setIsRegeneratingMonthly(false);
    }
  };

  const handleSelectPreset = (presetId: EducationOfficePresetId, recalcAllocations: boolean) => {
    onUpdateConfig((prev) => ({
      ...prev,
      budgetRules: applyPresetToBudgetRules(presetId, prev.budgetRules, recalcAllocations),
    }));
  };

  const handleAddMember = () => {
    const newMember: LocalMember = {
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: '',
      role: '회원',
      subjectOrGrade: '',
      note: '',
    };
    onUpdateConfig((prev) => ({
      ...prev,
      members: [...prev.members, newMember],
    }));
  };

  const handleUpdateMember = (id: string, patch: Partial<LocalMember>) => {
    onUpdateConfig((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const handleRemoveMember = (id: string) => {
    onUpdateConfig((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== id),
    }));
  };

  const handleAllocationChange = (category: BudgetCategory, value: number) => {
    const safe = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
    onUpdateConfig((prev) => ({
      ...prev,
      budgetRules: {
        ...prev.budgetRules,
        categoryAllocations: {
          ...prev.budgetRules.categoryAllocations,
          [category]: safe,
        },
      },
    }));
  };

  const handleAddMonthlyPlan = () => {
    const existingMonths = config.annualPlan.monthlyPlans.map((m) => m.month);
    const nextMonth = Math.min(12, Math.max(3, (existingMonths[existingMonths.length - 1] ?? 2) + 1));
    const newItem: MonthlyPlanItem = {
      month: nextMonth,
      title: '',
      activitySummary: '',
      plannedHours: 2,
      plannedBudgetNote: '',
    };
    onUpdateConfig((prev) => ({
      ...prev,
      annualPlan: {
        ...prev.annualPlan,
        monthlyPlans: [...prev.annualPlan.monthlyPlans, newItem],
      },
    }));
  };

  const handleUpdateMonthlyPlan = (idx: number, patch: Partial<MonthlyPlanItem>) => {
    onUpdateConfig((prev) => ({
      ...prev,
      annualPlan: {
        ...prev.annualPlan,
        monthlyPlans: prev.annualPlan.monthlyPlans.map((item, i) =>
          i === idx ? { ...item, ...patch } : item,
        ),
      },
    }));
  };

  const handleRemoveMonthlyPlan = (idx: number) => {
    onUpdateConfig((prev) => ({
      ...prev,
      annualPlan: {
        ...prev.annualPlan,
        monthlyPlans: prev.annualPlan.monthlyPlans.filter((_, i) => i !== idx),
      },
    }));
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Configuration, Local Member Map & Budget Rules */}
      <div className="no-print lg:col-span-5 space-y-5">
        {/* Card 1: Basic Info */}
        <section className="rounded-2xl border border-[#E2DFD5] bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1C1B18]">1. 전학공 기본 정보</h2>
            <span className="text-[11px] font-medium text-[#5C5A52]">계획서·결과보고서 공통 연동</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor={`${baseId}-school`} className="block text-xs font-semibold text-[#5C5A52] mb-1">
                학교명
              </label>
              <input
                id={`${baseId}-school`}
                type="text"
                value={config.schoolName}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({ ...prev, schoolName: e.target.value }))
                }
                placeholder="예: 한빛초등학교"
                className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-sm text-[#1C1B18]"
              />
            </div>
            <div>
              <label htmlFor={`${baseId}-year`} className="block text-xs font-semibold text-[#5C5A52] mb-1">
                학년도
              </label>
              <input
                id={`${baseId}-year`}
                type="number"
                value={config.academicYear}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    academicYear: Number(e.target.value) || new Date().getFullYear(),
                  }))
                }
                className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-sm text-[#1C1B18] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor={`${baseId}-name`} className="block text-xs font-semibold text-[#5C5A52] mb-1">
              공동체명
            </label>
            <input
              id={`${baseId}-name`}
              type="text"
              value={config.communityName}
              onChange={(e) =>
                onUpdateConfig((prev) => ({ ...prev, communityName: e.target.value }))
              }
              placeholder="예: 배움나눔 AI·에듀테크 수업연구회"
              className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-sm text-[#1C1B18]"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-topic`} className="block text-xs font-semibold text-[#5C5A52] mb-1">
              연간 연구 주제
            </label>
            <textarea
              id={`${baseId}-topic`}
              rows={2}
              value={config.researchTopic}
              onChange={(e) =>
                onUpdateConfig((prev) => ({ ...prev, researchTopic: e.target.value }))
              }
              placeholder="예: 학생 주도성 신장을 위한 과정중심평가 및 에듀테크 융합 수업 모델 개발"
              className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-sm text-[#1C1B18]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${baseId}-period`} className="block text-xs font-semibold text-[#5C5A52] mb-1">
                운영 기간
              </label>
              <input
                id={`${baseId}-period`}
                type="text"
                value={config.operatingPeriod}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({ ...prev, operatingPeriod: e.target.value }))
                }
                className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-xs text-[#1C1B18]"
              />
            </div>
            <div>
              <label htmlFor={`${baseId}-sched`} className="block text-xs font-semibold text-[#5C5A52] mb-1">
                정기 협의 일정
              </label>
              <input
                id={`${baseId}-sched`}
                type="text"
                value={config.meetingSchedule}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({ ...prev, meetingSchedule: e.target.value }))
                }
                className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-xs text-[#1C1B18]"
              />
            </div>
          </div>

          <div>
            <label htmlFor={`${baseId}-memo`} className="block text-xs font-semibold text-[#5C5A52] mb-1">
              대표교사 기획 메모 (AI 초안 생성 참고)
            </label>
            <textarea
              id={`${baseId}-memo`}
              rows={2}
              value={config.leaderMemo}
              onChange={(e) =>
                onUpdateConfig((prev) => ({ ...prev, leaderMemo: e.target.value }))
              }
              placeholder="강조하고 싶은 활동(공개수업, 외부강사 연수, 사례집 발간 등)을 적으세요."
              className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-xs text-[#1C1B18]"
            />
          </div>
        </section>

        {/* Card 2: Budget Rules, Education Office Presets & Training Hours */}
        <section className="rounded-2xl border border-[#E2DFD5] bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1C1B18]">2. 시도교육청 지침 · 예산 · 연수 기준</h2>
            <span className="text-[11px] font-semibold text-[#1E4D3B]">1원 단위 실시간 검산</span>
          </div>

          {/* Education Office Preset Selector */}
          <div className="rounded-xl border border-[#1E4D3B]/20 bg-[#F4F8F6] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={`${baseId}-preset`} className="text-xs font-bold text-[#1E4D3B]">
                시도교육청 지침 프리셋
              </label>
              <button
                type="button"
                onClick={() =>
                  handleSelectPreset(config.budgetRules.officePresetId ?? 'GYEONGBUK_15', true)
                }
                className="rounded-md bg-[#1E4D3B] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#163B2D] cursor-pointer"
              >
                권장 목별 비율 자동 배분
              </button>
            </div>
            <select
              id={`${baseId}-preset`}
              value={config.budgetRules.officePresetId ?? 'GYEONGBUK_15'}
              onChange={(e) =>
                handleSelectPreset(e.target.value as EducationOfficePresetId, false)
              }
              className="w-full rounded-lg border border-[#D6D2C4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1B18]"
            >
              {EDUCATION_OFFICE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] leading-relaxed text-[#5C5A52]">
              {activePreset.description}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor={`${baseId}-grant`} className="block text-xs font-semibold text-[#5C5A52] mb-1">
                총 지원금 (원)
              </label>
              <input
                id={`${baseId}-grant`}
                type="number"
                step={10000}
                min={0}
                value={config.budgetRules.totalGrant}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    budgetRules: {
                      ...prev.budgetRules,
                      totalGrant: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                    },
                  }))
                }
                className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-sm font-semibold text-[#1C1B18] tabular-nums"
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-perperson`} className="block text-xs font-semibold text-[#5C5A52] mb-1">
                1인당 협의비 상한 (원)
              </label>
              <input
                id={`${baseId}-perperson`}
                type="number"
                step={500}
                min={0}
                value={config.budgetRules.maxRefreshmentPerPerson}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    budgetRules: {
                      ...prev.budgetRules,
                      officePresetId: 'CUSTOM',
                      maxRefreshmentPerPerson: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                    },
                  }))
                }
                className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-sm font-semibold text-amber-800 tabular-nums"
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-ratio`} className="block text-xs font-semibold text-[#5C5A52] mb-1">
                협의비 최대 비중 (%)
              </label>
              <input
                id={`${baseId}-ratio`}
                type="number"
                min={0}
                max={100}
                value={config.budgetRules.maxRefreshmentRatioPercent}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    budgetRules: {
                      ...prev.budgetRules,
                      officePresetId: 'CUSTOM',
                      maxRefreshmentRatioPercent: Math.min(
                        100,
                        Math.max(0, Number(e.target.value) || 0),
                      ),
                    },
                  }))
                }
                className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-sm font-semibold text-amber-800 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 border-t border-[#EEECE4] pt-3">
            <div>
              <label htmlFor={`${baseId}-trhours`} className="block text-[11px] font-semibold text-[#5C5A52] mb-1">
                직무연수 편성 시수 (시간)
              </label>
              <input
                id={`${baseId}-trhours`}
                type="number"
                min={1}
                max={120}
                value={config.budgetRules.targetTrainingHours ?? 15}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    budgetRules: {
                      ...prev.budgetRules,
                      targetTrainingHours: Math.max(1, Number(e.target.value) || 15),
                    },
                  }))
                }
                className="w-full rounded-lg border border-[#D6D2C4] px-2.5 py-1.5 text-xs font-bold text-[#1E4D3B] tabular-nums"
              />
            </div>
            <div>
              <label htmlFor={`${baseId}-minatt`} className="block text-[11px] font-semibold text-[#5C5A52] mb-1">
                이수 최소 출석률 (%)
              </label>
              <input
                id={`${baseId}-minatt`}
                type="number"
                min={1}
                max={100}
                value={config.budgetRules.minAttendanceRatePercent ?? 80}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    budgetRules: {
                      ...prev.budgetRules,
                      minAttendanceRatePercent: Math.min(100, Math.max(1, Number(e.target.value) || 80)),
                    },
                  }))
                }
                className="w-full rounded-lg border border-[#D6D2C4] px-2.5 py-1.5 text-xs font-bold text-[#1E4D3B] tabular-nums"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1C1B18] cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.includeApprovalBox ?? true}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({
                      ...prev,
                      includeApprovalBox: e.target.checked,
                    }))
                  }
                  className="accent-[#1E4D3B]"
                />
                <span>.hwpx 결재란 포함</span>
              </label>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#EEECE4] pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#5C5A52]">목별 배정액 (원)</span>
              <span
                className={`tabular-nums font-semibold ${
                  allocationDiff === 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                합계 {formatKRW(totalAllocated)}{' '}
                {allocationDiff === 0
                  ? '(지원금과 일치)'
                  : allocationDiff > 0
                    ? `(미배정 ${formatKRW(allocationDiff)})`
                    : `(초과배정 ${formatKRW(Math.abs(allocationDiff))})`}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {BUDGET_CATEGORIES.map((cat) => (
                <div key={cat} className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF9F5] px-3 py-1.5 border border-[#EEECE4]">
                  <label htmlFor={`${baseId}-alloc-${cat}`} className="text-xs font-medium text-[#1C1B18] shrink-0">
                    {BUDGET_CATEGORY_LABELS[cat]}
                  </label>
                  <input
                    id={`${baseId}-alloc-${cat}`}
                    type="number"
                    step={10000}
                    min={0}
                    value={config.budgetRules.categoryAllocations[cat]}
                    onChange={(e) => handleAllocationChange(cat, Number(e.target.value))}
                    className="w-28 rounded border border-[#D6D2C4] bg-white px-2 py-1 text-right text-xs font-semibold text-[#1C1B18] tabular-nums"
                  />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Card 3: Local Member Map (Never sent to Gemini) */}
        <section className="rounded-2xl border border-[#E2DFD5] bg-white p-5 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-[#1E4D3B]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#1C1B18]">
                3. 회원 교사 명단 ({config.members.length}명)
              </h2>
            </div>
            <button
              type="button"
              onClick={handleAddMember}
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
            {config.members.map((member) => (
              <div
                key={member.id}
                className="grid grid-cols-12 items-center gap-1.5 rounded-lg border border-[#EEECE4] bg-[#FAF9F5] p-2"
              >
                <select
                  aria-label="직책"
                  value={member.role}
                  onChange={(e) =>
                    handleUpdateMember(member.id, {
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
                  onChange={(e) => handleUpdateMember(member.id, { name: e.target.value })}
                  placeholder="성명"
                  className="col-span-3 rounded border border-[#D6D2C4] bg-white px-2 py-1 text-xs font-medium"
                />
                <input
                  type="text"
                  aria-label="담당 학년 또는 교과"
                  value={member.subjectOrGrade}
                  onChange={(e) =>
                    handleUpdateMember(member.id, { subjectOrGrade: e.target.value })
                  }
                  placeholder="학년·교과"
                  className="col-span-5 rounded border border-[#D6D2C4] bg-white px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveMember(member.id)}
                  aria-label={`${member.name || '회원'} 삭제`}
                  className="col-span-1 flex justify-center rounded p-1 text-[#5C5A52] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Right: Official Annual Plan Document Editor & Preview */}
      <div className="lg:col-span-7 space-y-4">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2DFD5] bg-white px-5 py-3.5 shadow-2xs">
          <button
            type="button"
            onClick={handleGeneratePlan}
            disabled={isGenerating}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1E4D3B] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#163B2D] disabled:opacity-60 cursor-pointer"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isGenerating
                ? 'Gemini 운영계획서 생성 중…'
                : 'Gemini 운영계획서 초안 생성 (Stage 1)'}
            </span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDownloadPlanHwpx}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
              1_운영계획서.hwpx
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 text-[#5C5A52]" aria-hidden="true" />
              A4 인쇄
            </button>
          </div>
        </div>

        {(statusMsg || errorMsg) && (
          <div
            role={errorMsg ? 'alert' : 'status'}
            aria-live="polite"
            className={`no-print flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-xs font-medium ${
              errorMsg
                ? 'border border-red-200 bg-red-50 text-red-900'
                : 'border border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <span>{errorMsg ?? statusMsg}</span>
            {errorMsg && !apiKey.trim() && (
              <button
                type="button"
                onClick={onOpenApiKeyModal}
                className="rounded bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
              >
                API 키 설정
              </button>
            )}
          </div>
        )}

        {/* Official Document Sheet */}
        <article className="print-sheet rounded-2xl border border-[#E2DFD5] bg-white p-6 sm:p-8 shadow-2xs space-y-6">
          <div className="border-b-2 border-[#1E4D3B] pb-4 text-center">
            <p className="text-xs font-semibold tracking-wide text-[#5C5A52]">
              {config.schoolName || 'OO학교'} · {config.categoryType}
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1C1B18]">
              {config.academicYear}학년도 전문적 학습공동체 운영계획서
            </h2>
            <p className="mt-1 text-sm font-medium text-[#1E4D3B]">
              [{config.communityName || '공동체명 미입력'}]
            </p>
          </div>

          {/* 1. 운영 목적 */}
          <div className="space-y-2">
            <label htmlFor={`${baseId}-purpose`} className="block text-sm font-bold text-[#1C1B18]">
              1. 운영 목적
            </label>
            <textarea
              id={`${baseId}-purpose`}
              rows={3}
              value={config.annualPlan.purpose}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  annualPlan: { ...prev.annualPlan, purpose: e.target.value },
                }))
              }
              placeholder="운영 목적을 입력하거나 상단 [Gemini 운영계획서 초안 생성] 버튼을 눌러주세요."
              className="w-full rounded-xl border border-[#E2DFD5] bg-[#FDFCF9] p-3 text-sm leading-relaxed text-[#1C1B18]"
            />
          </div>

          {/* 2. 운영 방침 */}
          <div className="space-y-2">
            <label htmlFor={`${baseId}-principles`} className="block text-sm font-bold text-[#1C1B18]">
              2. 운영 방침 <span className="text-xs font-normal text-[#5C5A52]">(줄바꿈으로 항목 구분)</span>
            </label>
            <textarea
              id={`${baseId}-principles`}
              rows={4}
              value={config.annualPlan.operatingPrinciples.join('\n')}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  annualPlan: {
                    ...prev.annualPlan,
                    operatingPrinciples: e.target.value.split('\n').filter((line) => line.trim() !== ''),
                  },
                }))
              }
              placeholder="운영 방침 항목을 한 줄에 하나씩 입력하세요."
              className="w-full rounded-xl border border-[#E2DFD5] bg-[#FDFCF9] p-3 text-sm leading-relaxed text-[#1C1B18]"
            />
          </div>

          {/* 3. 월별 추진 계획 표 */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id={`${baseId}-monthly-heading`} className="text-sm font-bold text-[#1C1B18]">
                3. 월별 추진 계획
              </h3>
              <div className="no-print flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRegeneratingMonthly}
                  onClick={handleRegenerateMonthlyOnly}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1E4D3B]/30 bg-[#EAF1EE] px-2.5 py-1 text-xs font-semibold text-[#1E4D3B] hover:bg-[#DDE9E3] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isRegeneratingMonthly ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  월별 계획만 재생성
                </button>
                <button
                  type="button"
                  onClick={handleAddMonthlyPlan}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D6D2C4] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  행 추가
                </button>
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-labelledby={`${baseId}-monthly-heading`}
              className="table-wrapper rounded-xl border border-[#E2DFD5]"
            >
              <table className="text-xs">
                <thead className="bg-[#EAF1EE] text-[#1C1B18]">
                  <tr>
                    <th scope="col" className="px-2.5 py-2.5 text-center font-bold w-16">월</th>
                    <th scope="col" className="px-2.5 py-2.5 text-left font-bold">추진 주제 및 세부 활동</th>
                    <th scope="col" className="px-2.5 py-2.5 text-center font-bold w-20">시수</th>
                    <th scope="col" className="px-2.5 py-2.5 text-left font-bold w-32">예산 계획</th>
                    <th scope="col" className="no-print px-2 py-2.5 w-9" aria-label="삭제" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEECE4]">
                  {config.annualPlan.monthlyPlans.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#5C5A52]">
                        등록된 월별 추진 계획이 없습니다. AI 초안을 생성하거나 행을 추가해 주세요.
                      </td>
                    </tr>
                  ) : (
                    config.annualPlan.monthlyPlans.map((item, idx) => (
                      <tr key={`${item.month}-${idx}`} className="bg-white align-top">
                        <td className="px-2 py-2 text-center">
                          <input
                            type="number"
                            min={1}
                            max={12}
                            aria-label={`${idx + 1}번째 계획 월`}
                            value={item.month}
                            onChange={(e) =>
                              handleUpdateMonthlyPlan(idx, {
                                month: Math.min(12, Math.max(1, Number(e.target.value) || 3)),
                              })
                            }
                            className="w-12 rounded border border-[#E2DFD5] px-1.5 py-1 text-center font-bold tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-2 space-y-1">
                          <input
                            type="text"
                            aria-label={`${item.month}월 추진 주제`}
                            value={item.title}
                            onChange={(e) =>
                              handleUpdateMonthlyPlan(idx, { title: e.target.value })
                            }
                            placeholder="추진 주제"
                            className="w-full rounded border border-[#E2DFD5] px-2 py-1 font-semibold text-[#1C1B18]"
                          />
                          <textarea
                            rows={2}
                            aria-label={`${item.month}월 세부 활동 내용`}
                            value={item.activitySummary}
                            onChange={(e) =>
                              handleUpdateMonthlyPlan(idx, { activitySummary: e.target.value })
                            }
                            placeholder="세부 활동 내용"
                            className="w-full rounded border border-[#EEECE4] bg-[#FAF9F5] px-2 py-1 text-[#5C5A52]"
                          />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <input
                            type="number"
                            step={0.5}
                            min={0.5}
                            aria-label={`${item.month}월 예정 시수`}
                            value={item.plannedHours}
                            onChange={(e) =>
                              handleUpdateMonthlyPlan(idx, {
                                plannedHours: Number(e.target.value) || 1,
                              })
                            }
                            className="w-14 rounded border border-[#E2DFD5] px-1.5 py-1 text-center tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            aria-label={`${item.month}월 예산 계획`}
                            value={item.plannedBudgetNote}
                            onChange={(e) =>
                              handleUpdateMonthlyPlan(idx, { plannedBudgetNote: e.target.value })
                            }
                            placeholder="도서, 협의비 등"
                            className="w-full rounded border border-[#E2DFD5] px-2 py-1"
                          />
                        </td>
                        <td className="no-print px-1.5 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveMonthlyPlan(idx)}
                            aria-label={`${item.month}월 계획 삭제`}
                            className="rounded p-1 text-[#5C5A52] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. 기대 효과 */}
          <div className="space-y-2">
            <label htmlFor={`${baseId}-outcomes`} className="block text-sm font-bold text-[#1C1B18]">
              4. 기대 효과 <span className="text-xs font-normal text-[#5C5A52]">(줄바꿈으로 항목 구분)</span>
            </label>
            <textarea
              id={`${baseId}-outcomes`}
              rows={3}
              value={config.annualPlan.expectedOutcomes.join('\n')}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  annualPlan: {
                    ...prev.annualPlan,
                    expectedOutcomes: e.target.value.split('\n').filter((line) => line.trim() !== ''),
                  },
                }))
              }
              placeholder="기대 효과를 한 줄에 하나씩 입력하세요."
              className="w-full rounded-xl border border-[#E2DFD5] bg-[#FDFCF9] p-3 text-sm leading-relaxed text-[#1C1B18]"
            />
          </div>
        </article>
      </div>
    </div>
  );
}
