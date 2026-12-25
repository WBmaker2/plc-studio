import type { BudgetCategory, BudgetRuleLimits, EducationOfficePresetId } from '../types/plc';

export interface EducationOfficePreset {
  id: EducationOfficePresetId;
  name: string;
  shortLabel: string;
  description: string;
  guidelineNote: string;
  maxRefreshmentPerPerson: number;
  maxRefreshmentRatioPercent: number;
  targetTrainingHours: number;
  minAttendanceRatePercent: number;
  maxSingleReceiptRatioPercent: number;
  /** 목별 권장 배분 비율 (합계 100%) */
  allocationRatios: Record<BudgetCategory, number>;
}

export const EDUCATION_OFFICE_PRESETS: EducationOfficePreset[] = [
  {
    id: 'GYEONGBUK_15',
    name: '경상북도교육청 (표준 · 15시간 직무연수 연계)',
    shortLabel: '경북교육청 15h (기본)',
    description:
      '수업나눔 사전·사후 협의회 다과/간식비 적정 편성, 일회성 예산 몰아쓰기 지양, 15시간 편성 기준 80%(12시간) 이상 출석 시 이수 인정.',
    guidelineNote:
      '경상북도교육청 전문적 학습공동체 운영 계획 기준: 도서·수업자료·강사료·수업나눔 협의비 균형 집행, 80% 이상 출석 및 회의록·증빙철 필수 구비.',
    maxRefreshmentPerPerson: 5_000,
    maxRefreshmentRatioPercent: 35,
    targetTrainingHours: 15,
    minAttendanceRatePercent: 80,
    maxSingleReceiptRatioPercent: 50,
    allocationRatios: {
      BOOK: 32,
      REFRESHMENT: 26,
      MATERIAL: 25,
      LECTURER: 10,
      OTHER: 7,
    },
  },
  {
    id: 'GYEONGBUK_30',
    name: '경상북도교육청 (심화 · 30시간 직무연수 연계)',
    shortLabel: '경북교육청 30h (심화)',
    description:
      '연간 30시간 이상 집중 연구회용. 80%(24시간) 이상 출석 시 2학점 직무연수 이수, 협의비 30% 이내 관리 및 일회성 몰아쓰기 방지.',
    guidelineNote:
      '경상북도교육청 30시간 특수분야 직무연수 연계형: 연간 12~15회 정기 협의회 및 수업 나눔 운영 기준.',
    maxRefreshmentPerPerson: 5_000,
    maxRefreshmentRatioPercent: 30,
    targetTrainingHours: 30,
    minAttendanceRatePercent: 80,
    maxSingleReceiptRatioPercent: 45,
    allocationRatios: {
      BOOK: 30,
      REFRESHMENT: 25,
      MATERIAL: 25,
      LECTURER: 15,
      OTHER: 5,
    },
  },
  {
    id: 'GYEONGGI',
    name: '경기도교육청 (학교 안 전문적 학습공동체 표준)',
    shortLabel: '경기도교육청 표준',
    description: '1인 1회 협의비 5,000원, 총액 대비 협의비 40% 이하, 15시간(80% 출석) 기준.',
    guidelineNote: '도서·실습 재료 중심 집행 및 협의비 40% 이하 준수 기준.',
    maxRefreshmentPerPerson: 5_000,
    maxRefreshmentRatioPercent: 40,
    targetTrainingHours: 15,
    minAttendanceRatePercent: 80,
    maxSingleReceiptRatioPercent: 50,
    allocationRatios: {
      BOOK: 30,
      REFRESHMENT: 30,
      MATERIAL: 25,
      LECTURER: 10,
      OTHER: 5,
    },
  },
  {
    id: 'SEOUL',
    name: '서울특별시교육청 (다과비 엄격 관리형)',
    shortLabel: '서울시교육청 엄격형',
    description: '1인 1회 다과비 4,000원, 총액 대비 협의비 30% 이하, 15시간(80% 출석) 기준.',
    guidelineNote: '직접 교육·연구 활동비(도서·강사·자료) 비중을 70% 이상으로 유지하는 기준.',
    maxRefreshmentPerPerson: 4_000,
    maxRefreshmentRatioPercent: 30,
    targetTrainingHours: 15,
    minAttendanceRatePercent: 80,
    maxSingleReceiptRatioPercent: 50,
    allocationRatios: {
      BOOK: 35,
      REFRESHMENT: 25,
      MATERIAL: 25,
      LECTURER: 10,
      OTHER: 5,
    },
  },
  {
    id: 'INCHEON',
    name: '인천광역시교육청 (수업나눔 중심형)',
    shortLabel: '인천시교육청 표준',
    description: '1인 1회 협의비 5,000원, 총액 대비 협의비 35% 이하, 15시간(80% 출석) 기준.',
    guidelineNote: '수업 연구·공개수업 나눔 재료비 및 도서비 중심 편성 기준.',
    maxRefreshmentPerPerson: 5_000,
    maxRefreshmentRatioPercent: 35,
    targetTrainingHours: 15,
    minAttendanceRatePercent: 80,
    maxSingleReceiptRatioPercent: 50,
    allocationRatios: {
      BOOK: 30,
      REFRESHMENT: 25,
      MATERIAL: 30,
      LECTURER: 10,
      OTHER: 5,
    },
  },
  {
    id: 'CUSTOM',
    name: '학교 자체 지침 (직접 입력)',
    shortLabel: '학교 자체 설정',
    description: '학교 내부 예산 편성 지침에 맞춰 모든 상한액·비율·목표 시수를 자유롭게 설정합니다.',
    guidelineNote: '단위학교 예산 집행 지침에 따라 직접 설정된 기준이 적용됩니다.',
    maxRefreshmentPerPerson: 5_000,
    maxRefreshmentRatioPercent: 40,
    targetTrainingHours: 15,
    minAttendanceRatePercent: 80,
    maxSingleReceiptRatioPercent: 50,
    allocationRatios: {
      BOOK: 30,
      REFRESHMENT: 30,
      MATERIAL: 25,
      LECTURER: 10,
      OTHER: 5,
    },
  },
];

export function getPresetById(id?: EducationOfficePresetId): EducationOfficePreset {
  return (
    EDUCATION_OFFICE_PRESETS.find((p) => p.id === id) ?? EDUCATION_OFFICE_PRESETS[0]!
  );
}

/**
 * 선택한 시도교육청 프리셋을 현재 총 지원금 규모에 맞춰 1만 원 단위로 깔끔하게 배분합니다.
 */
export function applyPresetToBudgetRules(
  presetId: EducationOfficePresetId,
  currentRules: BudgetRuleLimits,
  recalculateAllocations = false,
): BudgetRuleLimits {
  const preset = getPresetById(presetId);
  const nextRules: BudgetRuleLimits = {
    ...currentRules,
    officePresetId: preset.id,
    maxRefreshmentPerPerson: preset.maxRefreshmentPerPerson,
    maxRefreshmentRatioPercent: preset.maxRefreshmentRatioPercent,
    targetTrainingHours: preset.targetTrainingHours,
    minAttendanceRatePercent: preset.minAttendanceRatePercent,
    maxSingleReceiptRatioPercent: preset.maxSingleReceiptRatioPercent,
  };

  if (recalculateAllocations && currentRules.totalGrant > 0) {
    const grant = currentRules.totalGrant;
    const roundUnit = grant >= 100_000 ? 10_000 : 1_000;
    const book = Math.round((grant * (preset.allocationRatios.BOOK / 100)) / roundUnit) * roundUnit;
    const refreshment =
      Math.round((grant * (preset.allocationRatios.REFRESHMENT / 100)) / roundUnit) * roundUnit;
    const material =
      Math.round((grant * (preset.allocationRatios.MATERIAL / 100)) / roundUnit) * roundUnit;
    const lecturer =
      Math.round((grant * (preset.allocationRatios.LECTURER / 100)) / roundUnit) * roundUnit;
    const other = Math.max(0, grant - (book + refreshment + material + lecturer));

    nextRules.categoryAllocations = {
      BOOK: book,
      REFRESHMENT: refreshment,
      MATERIAL: material,
      LECTURER: lecturer,
      OTHER: other,
    };
  }

  return nextRules;
}
