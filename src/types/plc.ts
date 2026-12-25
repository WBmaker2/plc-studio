export type BudgetCategory = 'BOOK' | 'REFRESHMENT' | 'MATERIAL' | 'LECTURER' | 'OTHER';

export const BUDGET_CATEGORIES: BudgetCategory[] = [
  'BOOK',
  'REFRESHMENT',
  'MATERIAL',
  'LECTURER',
  'OTHER',
];

export const BUDGET_CATEGORY_LABELS: Record<BudgetCategory, string> = {
  BOOK: '도서구입비',
  REFRESHMENT: '협의비(다과비)',
  MATERIAL: '수업·연구재료비',
  LECTURER: '외부강사비',
  OTHER: '기타 운영비',
};

export const BUDGET_CATEGORY_COLORS: Record<BudgetCategory, string> = {
  BOOK: '#1E4D3B',
  REFRESHMENT: '#D97706',
  MATERIAL: '#2563EB',
  LECTURER: '#7C3AED',
  OTHER: '#6B7280',
};

export type OcrConfidence = 'HIGH' | 'MEDIUM' | 'LOW_CHECK_NEEDED';

export type WorkspaceTabId = 'plan' | 'logs' | 'budget' | 'report';

/**
 * 교사 실명 명단: 브라우저 로컬(IndexedDB)에만 저장되며 Gemini API로 절대 전송되지 않습니다.
 * 최종 .hwpx 생성 시에만 로컬에서 결합됩니다.
 */
export interface LocalMember {
  id: string;
  name: string;
  role: '대표교사' | '총무' | '회원';
  subjectOrGrade: string;
  note?: string;
}

export interface BudgetRuleLimits {
  /** 총 지원금 (원) */
  totalGrant: number;
  /** 목별 배정액 (원) */
  categoryAllocations: Record<BudgetCategory, number>;
  /** 1인 1회 협의비/다과비 상한액 (원, 예: 5,000원) */
  maxRefreshmentPerPerson: number;
  /** 총 지원금 대비 협의비 최대 허용 비율 (%, 예: 40%) */
  maxRefreshmentRatioPercent: number;
}

export interface MonthlyPlanItem {
  month: number;
  title: string;
  activitySummary: string;
  plannedHours: number;
  plannedBudgetNote: string;
}

export interface AnnualPlanDraft {
  purpose: string;
  operatingPrinciples: string[];
  expectedOutcomes: string[];
  monthlyPlans: MonthlyPlanItem[];
  generatedAt?: string;
}

export interface PlcConfig {
  schoolName: string;
  academicYear: number;
  communityName: string;
  researchTopic: string;
  categoryType: string;
  operatingPeriod: string;
  meetingSchedule: string;
  leaderMemo: string;
  members: LocalMember[];
  budgetRules: BudgetRuleLimits;
  annualPlan: AnnualPlanDraft;
}

export interface ActivityPhoto {
  id: string;
  dataUrl: string;
  caption: string;
  width: number;
  height: number;
}

export interface ActivitySessionLog {
  id: string;
  sessionNumber: number;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationHours: number;
  location: string;
  attendeeCount: number;
  /** LocalMember IDs (실명 결합은 로컬 출력 시에만 수행) */
  attendeeIds: string[];
  topic: string;
  rawMemo: string;
  formalSummary: string;
  discussionPoints: string[];
  actionItems: string[];
  photos: ActivityPhoto[];
  createdAt: string;
  updatedAt: string;
}

export interface ReceiptItem {
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface MaskRect {
  /** 0..1 정규화 좌표 */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ParsedReceipt {
  id: string;
  /** 연동된 월별 활동록 ID (참석 인원 기준 1인당 협의비 계산에 사용) */
  sessionId?: string;
  receiptDate: string; // YYYY-MM-DD
  merchantName: string;
  budgetCategory: BudgetCategory;
  items: ReceiptItem[];
  totalAmount: number;
  /** 연동 활동이 없거나 별도 참석 인원을 지정할 때 사용 */
  attendeeCountOverride?: number;
  ocrConfidence: OcrConfidence;
  zoomedByCodeExecution?: boolean;
  /** 카드번호·결제자 마스킹 후 로컬 압축된 JPEG Data URL */
  maskedImageDataUrl?: string;
  memo?: string;
  verified: boolean;
  createdAt: string;
}

export interface ClassroomCase {
  title: string;
  description: string;
  impact: string;
}

export interface PlcFinalReport {
  executiveSummary: string;
  keyAchievements: string[];
  classroomApplicationCases: ClassroomCase[];
  budgetExecutionReview: string;
  reflectionsAndChallenges: string[];
  nextYearSuggestions: string[];
  codeExecutionVerificationNote?: string;
  generatedAt?: string;
}

export interface PlcWorkspaceData {
  version: string;
  updatedAt: string;
  config: PlcConfig;
  logs: ActivitySessionLog[];
  receipts: ParsedReceipt[];
  finalReport: PlcFinalReport | null;
}

export type BudgetViolationCode =
  | 'REFRESHMENT_PER_PERSON_EXCEEDED'
  | 'REFRESHMENT_RATIO_EXCEEDED'
  | 'TOTAL_BUDGET_EXCEEDED'
  | 'CATEGORY_BUDGET_EXCEEDED'
  | 'RECEIPT_ITEM_SUM_MISMATCH'
  | 'MISSING_ATTENDEE_COUNT'
  | 'OCR_LOW_CONFIDENCE';

export type ViolationSeverity = 'error' | 'warning';

export interface BudgetViolation {
  code: BudgetViolationCode;
  severity: ViolationSeverity;
  receiptId?: string;
  category?: BudgetCategory;
  message: string;
  detail: string;
}

export interface CategoryBudgetSummary {
  category: BudgetCategory;
  label: string;
  allocated: number;
  spent: number;
  remaining: number;
  executionRatePercent: number;
  receiptCount: number;
  isOverBudget: boolean;
}

export interface ReceiptAuditResult {
  receiptId: string;
  sessionLabel: string;
  attendeeCount: number | null;
  itemsSum: number;
  itemsMatchTotal: boolean;
  perPersonAmount: number | null;
  isRefreshmentPerPersonExceeded: boolean;
  violations: BudgetViolation[];
}

export interface BudgetAuditReport {
  totalGrant: number;
  totalAllocated: number;
  totalSpent: number;
  totalRemaining: number;
  executionRatePercent: number;
  refreshmentSpent: number;
  refreshmentRatioPercent: number;
  maxRefreshmentRatioPercent: number;
  maxRefreshmentPerPerson: number;
  isRefreshmentRatioExceeded: boolean;
  isTotalBudgetExceeded: boolean;
  categorySummaries: CategoryBudgetSummary[];
  receiptAudits: Record<string, ReceiptAuditResult>;
  violations: BudgetViolation[];
  errorCount: number;
  warningCount: number;
  totalSessions: number;
  totalHours: number;
}
