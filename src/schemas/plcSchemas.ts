import { z } from 'zod';

/**
 * Stage 1-A: 연초 운영계획서 JSON 스키마 및 Zod 검증기
 */
export const annualPlanDraftSchema = z.object({
  purpose: z.string().min(1),
  operatingPrinciples: z.array(z.string().min(1)).min(1),
  expectedOutcomes: z.array(z.string().min(1)).min(1),
  monthlyPlans: z
    .array(
      z.object({
        month: z.number().int().min(1).max(12),
        title: z.string().min(1),
        activitySummary: z.string().min(1),
        plannedHours: z.number().min(0.5).max(40),
        plannedBudgetNote: z.string(),
      }),
    )
    .min(1),
});

export type AnnualPlanDraftResponse = z.infer<typeof annualPlanDraftSchema>;

export const annualPlanJsonSchema = {
  type: 'object',
  properties: {
    purpose: {
      type: 'string',
      description: '전문적 학습공동체 운영 목적 (2~4문장, 한국 학교 공문 개조식/행정 문체)',
    },
    operatingPrinciples: {
      type: 'array',
      items: { type: 'string' },
      description: '운영 방침 3~5개 항목',
    },
    expectedOutcomes: {
      type: 'array',
      items: { type: 'string' },
      description: '기대 효과 3~4개 항목',
    },
    monthlyPlans: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          month: { type: 'integer', minimum: 1, maximum: 12 },
          title: { type: 'string' },
          activitySummary: { type: 'string' },
          plannedHours: { type: 'number' },
          plannedBudgetNote: { type: 'string' },
        },
        required: ['month', 'title', 'activitySummary', 'plannedHours', 'plannedBudgetNote'],
      },
      description: '월별 추진 계획 (3월~12월 등 학사 일정에 맞춘 월별 세부 계획)',
    },
  },
  required: ['purpose', 'operatingPrinciples', 'expectedOutcomes', 'monthlyPlans'],
} as const;

/**
 * Stage 1-B: 월별 활동록 행정 문체 정리 JSON 스키마 및 Zod 검증기
 */
export const polishedActivityLogSchema = z.object({
  topic: z.string().min(1),
  formalSummary: z.string().min(1),
  discussionPoints: z.array(z.string().min(1)).min(1),
  actionItems: z.array(z.string().min(1)).min(1),
});

export type PolishedActivityLogResponse = z.infer<typeof polishedActivityLogSchema>;

export const polishedActivityLogJsonSchema = {
  type: 'object',
  properties: {
    topic: {
      type: 'string',
      description: '활동록 공문용 협의 주제 제목',
    },
    formalSummary: {
      type: 'string',
      description: '협의회 주요 활동 개요 (2~3문장, 공문 보고 문체)',
    },
    discussionPoints: {
      type: 'array',
      items: { type: 'string' },
      description: '주요 논의 내용 3~5개 개조식 항목 (실명 언급 금지)',
    },
    actionItems: {
      type: 'array',
      items: { type: 'string' },
      description: '수업 적용 및 차기 실천 과제 2~3개 항목',
    },
  },
  required: ['topic', 'formalSummary', 'discussionPoints', 'actionItems'],
} as const;

/**
 * Stage 2: 영수증 다건 배치 OCR (+ 난독 Zoom 재판독) JSON 스키마 및 Zod 검증기
 */
export const budgetCategoryZod = z.enum([
  'BOOK',
  'REFRESHMENT',
  'MATERIAL',
  'LECTURER',
  'OTHER',
]);

export const ocrConfidenceZod = z.enum(['HIGH', 'MEDIUM', 'LOW_CHECK_NEEDED']);

export const parsedReceiptOcrItemSchema = z.object({
  receiptId: z.string().min(1),
  receiptDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD 형식이어야 합니다.'),
  merchantName: z.string().min(1),
  budgetCategory: budgetCategoryZod,
  items: z.array(
    z.object({
      name: z.string().min(1),
      quantity: z.number().int().min(1),
      unitPrice: z.number().int().min(0),
      lineTotal: z.number().int().min(0),
    }),
  ),
  totalAmount: z.number().int().min(0),
  ocrConfidence: ocrConfidenceZod,
  notes: z.string().optional(),
});

export const receiptOcrBatchSchema = z.object({
  receipts: z.array(parsedReceiptOcrItemSchema),
});

export type ReceiptOcrBatchResponse = z.infer<typeof receiptOcrBatchSchema>;

export const receiptOcrBatchJsonSchema = {
  type: 'object',
  properties: {
    receipts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          receiptId: { type: 'string' },
          receiptDate: {
            type: 'string',
            description: '결제일자 YYYY-MM-DD 형식 (불명확하면 추정일자 기재 후 LOW_CHECK_NEEDED)',
          },
          merchantName: { type: 'string', description: '상호명' },
          budgetCategory: {
            type: 'string',
            enum: ['BOOK', 'REFRESHMENT', 'MATERIAL', 'LECTURER', 'OTHER'],
          },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                quantity: { type: 'integer' },
                unitPrice: { type: 'integer' },
                lineTotal: { type: 'integer' },
              },
              required: ['name', 'quantity', 'unitPrice', 'lineTotal'],
            },
          },
          totalAmount: {
            type: 'integer',
            description: '영수증 최종 합계 금액(정수, 원)',
          },
          ocrConfidence: {
            type: 'string',
            enum: ['HIGH', 'MEDIUM', 'LOW_CHECK_NEEDED'],
          },
          notes: {
            type: 'string',
            description: '판독 참고사항 또는 검산 불일치 사유',
          },
        },
        required: [
          'receiptId',
          'receiptDate',
          'merchantName',
          'budgetCategory',
          'items',
          'totalAmount',
          'ocrConfidence',
        ],
      },
    },
  },
  required: ['receipts'],
} as const;

/**
 * Stage 3: 연말 운영 결과보고서 1M 종합 JSON 스키마 및 Zod 검증기
 */
export const finalReportSchema = z.object({
  executiveSummary: z.string().min(1),
  keyAchievements: z.array(z.string().min(1)).min(1),
  classroomApplicationCases: z
    .array(
      z.object({
        title: z.string().min(1),
        description: z.string().min(1),
        impact: z.string().min(1),
      }),
    )
    .min(1),
  budgetExecutionReview: z.string().min(1),
  reflectionsAndChallenges: z.array(z.string().min(1)).min(1),
  nextYearSuggestions: z.array(z.string().min(1)).min(1),
  codeExecutionVerificationNote: z.string().optional(),
});

export type FinalReportResponse = z.infer<typeof finalReportSchema>;

export const finalReportJsonSchema = {
  type: 'object',
  properties: {
    executiveSummary: {
      type: 'string',
      description: '연간 전문적 학습공동체 운영 총평 (3~5문장)',
    },
    keyAchievements: {
      type: 'array',
      items: { type: 'string' },
      description: '연간 주요 운영 성과 4~6개 개조식 항목',
    },
    classroomApplicationCases: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          impact: { type: 'string' },
        },
        required: ['title', 'description', 'impact'],
      },
      description: '수업·평가 실천 사례 2~4건',
    },
    budgetExecutionReview: {
      type: 'string',
      description: '지원금 예산 집행 총평 (총 집행률, 목별 균형, 협의비 규정 준수 여부 포함)',
    },
    reflectionsAndChallenges: {
      type: 'array',
      items: { type: 'string' },
      description: '운영 성찰 및 아쉬운 점 2~4개',
    },
    nextYearSuggestions: {
      type: 'array',
      items: { type: 'string' },
      description: '차년도 발전 방안 및 제언 3~4개',
    },
    codeExecutionVerificationNote: {
      type: 'string',
      description: 'Code Execution으로 교차 검산한 총 이수시간·총 집행액·집행률·협의비 비중 요약',
    },
  },
  required: [
    'executiveSummary',
    'keyAchievements',
    'classroomApplicationCases',
    'budgetExecutionReview',
    'reflectionsAndChallenges',
    'nextYearSuggestions',
  ],
} as const;

/**
 * 전체 워크스페이스 JSON 백업/복원 검증 스키마
 */
export const workspaceBackupSchema = z.object({
  id: z.string().optional(),
  version: z.string(),
  updatedAt: z.string(),
  config: z.object({
    schoolName: z.string(),
    academicYear: z.number().int(),
    communityName: z.string(),
    researchTopic: z.string(),
    categoryType: z.string(),
    operatingPeriod: z.string(),
    meetingSchedule: z.string(),
    leaderMemo: z.string(),
    includeApprovalBox: z.boolean().optional(),
    approvalRoles: z.array(z.string()).optional(),
    members: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        role: z.enum(['대표교사', '총무', '회원']),
        subjectOrGrade: z.string(),
        note: z.string().optional(),
      }),
    ),
    budgetRules: z.object({
      officePresetId: z
        .enum(['GYEONGBUK_15', 'GYEONGBUK_30', 'GYEONGGI', 'SEOUL', 'INCHEON', 'CUSTOM'])
        .optional(),
      totalGrant: z.number().min(0),
      categoryAllocations: z.object({
        BOOK: z.number().min(0),
        REFRESHMENT: z.number().min(0),
        MATERIAL: z.number().min(0),
        LECTURER: z.number().min(0),
        OTHER: z.number().min(0),
      }),
      maxRefreshmentPerPerson: z.number().min(0),
      maxRefreshmentRatioPercent: z.number().min(0).max(100),
      targetTrainingHours: z.number().min(1).max(200).optional(),
      minAttendanceRatePercent: z.number().min(1).max(100).optional(),
      maxSingleReceiptRatioPercent: z.number().min(10).max(100).optional(),
    }),
    annualPlan: z.object({
      purpose: z.string(),
      operatingPrinciples: z.array(z.string()),
      expectedOutcomes: z.array(z.string()),
      monthlyPlans: z.array(
        z.object({
          month: z.number().int(),
          title: z.string(),
          activitySummary: z.string(),
          plannedHours: z.number(),
          plannedBudgetNote: z.string(),
        }),
      ),
      generatedAt: z.string().optional(),
    }),
  }),
  logs: z.array(
    z.object({
      id: z.string(),
      sessionNumber: z.number().int(),
      date: z.string(),
      startTime: z.string(),
      endTime: z.string(),
      durationHours: z.number(),
      location: z.string(),
      attendeeCount: z.number().int(),
      attendeeIds: z.array(z.string()),
      topic: z.string(),
      rawMemo: z.string(),
      formalSummary: z.string(),
      discussionPoints: z.array(z.string()),
      actionItems: z.array(z.string()),
      photos: z.array(
        z.object({
          id: z.string(),
          dataUrl: z.string(),
          caption: z.string(),
          width: z.number(),
          height: z.number(),
        }),
      ),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
  receipts: z.array(
    z.object({
      id: z.string(),
      sessionId: z.string().optional(),
      receiptDate: z.string(),
      merchantName: z.string(),
      budgetCategory: budgetCategoryZod,
      items: z.array(
        z.object({
          name: z.string(),
          quantity: z.number(),
          unitPrice: z.number(),
          lineTotal: z.number(),
        }),
      ),
      totalAmount: z.number(),
      attendeeCountOverride: z.number().optional(),
      ocrConfidence: ocrConfidenceZod,
      zoomedByCodeExecution: z.boolean().optional(),
      maskedImageDataUrl: z.string().optional(),
      memo: z.string().optional(),
      verified: z.boolean(),
      createdAt: z.string(),
    }),
  ),
  finalReport: finalReportSchema
    .extend({
      generatedAt: z.string().optional(),
    })
    .nullable(),
});
