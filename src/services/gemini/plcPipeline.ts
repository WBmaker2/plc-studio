import { getPresetById } from '../../data/budgetPresets';
import {
  annualPlanDraftSchema,
  annualPlanJsonSchema,
  finalReportJsonSchema,
  finalReportSchema,
  polishedActivityLogJsonSchema,
  polishedActivityLogSchema,
  receiptOcrBatchJsonSchema,
  receiptOcrBatchSchema,
  type AnnualPlanDraftResponse,
  type FinalReportResponse,
  type PolishedActivityLogResponse,
  type ReceiptOcrBatchResponse,
} from '../../schemas/plcSchemas';
import {
  BUDGET_CATEGORY_LABELS,
  type ActivitySessionLog,
  type BudgetAuditReport,
  type MonthlyPlanItem,
  type PlcConfig,
} from '../../types/plc';
import {
  PRIMARY_MODEL,
  runStructuredInteraction,
  type InteractionInputItem,
} from './geminiClient';

/**
 * 교사 실명은 절대 API에 포함하지 않고 인원 수와 역할 구성만 비식별 요약합니다.
 */
function buildAnonymizedMemberSummary(config: PlcConfig): string {
  const total = config.members.length;
  const roleMap = new Map<string, number>();
  for (const m of config.members) {
    roleMap.set(m.role, (roleMap.get(m.role) ?? 0) + 1);
  }
  const roleParts = Array.from(roleMap.entries()).map(([role, count]) => `${role} ${count}명`);
  const subjects = config.members
    .map((m) => m.subjectOrGrade.trim())
    .filter(Boolean);
  return `총 ${total}명 (${roleParts.join(', ')}${subjects.length > 0 ? ` / 담당 영역: ${subjects.join(', ')}` : ''})`;
}

/**
 * Stage 1-A: 연초 운영계획서 초안 생성 (thinking_level: medium + stream + JSON Schema)
 */
export async function generateAnnualPlanDraft(
  apiKey: string,
  config: PlcConfig,
  onStatus?: (msg: string) => void,
): Promise<AnnualPlanDraftResponse> {
  const preset = getPresetById(config.budgetRules.officePresetId);
  onStatus?.(`Stage 1: ${preset.shortLabel} 기준 연초 운영계획서 생성 중 (스트리밍)...`);

  const budgetSummary = Object.entries(config.budgetRules.categoryAllocations)
    .map(
      ([k, v]) =>
        `${BUDGET_CATEGORY_LABELS[k as keyof typeof BUDGET_CATEGORY_LABELS]} ${v.toLocaleString('ko-KR')}원`,
    )
    .join(', ');

  const targetHours = config.budgetRules.targetTrainingHours ?? 15;
  const minAttendance = config.budgetRules.minAttendanceRatePercent ?? 80;

  const prompt = `당신은 대한민국 초·중·고등학교 전문적 학습공동체(전학공) 행정 문서 작성 전문가입니다.
아래 기본 정보와 교육청 지침을 바탕으로 학교 내부결재·교육청 보고용 「전문적 학습공동체 운영계획서」 초안을 작성해 주세요.
(주의: 교사 개인 실명은 작성하지 말고 공문 개조식 행정 문체 '~함.', '~임.'으로 작성하세요.)

- 적용 교육청 지침: ${preset.name} (${preset.guidelineNote})
- 학교명: ${config.schoolName || 'OO학교'}
- 학년도: ${config.academicYear}학년도
- 공동체명: ${config.communityName || '전문적 학습공동체'}
- 공동체 유형: ${config.categoryType}
- 연구 주제: ${config.researchTopic}
- 운영 기간: ${config.operatingPeriod}
- 정기 협의 일정: ${config.meetingSchedule}
- 회원 구성(비식별): ${buildAnonymizedMemberSummary(config)}
- 직무연수 목표 시수 / 출석 이수 기준: 총 ${targetHours}시간 편성, ${minAttendance}% 이상 출석 시 이수
- 총 지원금: ${config.budgetRules.totalGrant.toLocaleString('ko-KR')}원 (${budgetSummary})
- 예산 규정: 1인 1회 협의비 상한 ${config.budgetRules.maxRefreshmentPerPerson.toLocaleString('ko-KR')}원, 총 지원금 대비 협의비 비중 ${config.budgetRules.maxRefreshmentRatioPercent}% 이하, 일회성 예산 몰아쓰기 지양
- 대표교사 추가 메모: ${config.leaderMemo || '없음'}

월별 추진 계획은 학사 일정(3월~12월)에 맞춰 총 예정 시수가 최소 ${targetHours}시간 이상이 되도록 구체적으로 편성해 주세요.`;

  const { data } = await runStructuredInteraction<AnnualPlanDraftResponse>({
    apiKey,
    model: PRIMARY_MODEL,
    input: prompt,
    jsonSchema: annualPlanJsonSchema as unknown as Record<string, unknown>,
    thinkingLevel: 'medium',
    stream: true,
    onStatus,
    onStreamProgress: (chars) =>
      onStatus?.(`Stage 1: 연초 운영계획서 실시간 작성 중 (${chars.toLocaleString('ko-KR')}자 수신)...`),
  });

  return annualPlanDraftSchema.parse(data);
}

/**
 * Stage 1-A 부분 재생성: 월별 추진 계획표만 새로 설계
 */
export async function regenerateMonthlyPlansOnly(
  apiKey: string,
  config: PlcConfig,
  onStatus?: (msg: string) => void,
): Promise<MonthlyPlanItem[]> {
  onStatus?.('Stage 1: 월별 추진 계획표만 목표 시수에 맞춰 재생성 중...');
  const targetHours = config.budgetRules.targetTrainingHours ?? 15;

  const { data } = await runStructuredInteraction<{ monthlyPlans: MonthlyPlanItem[] }>({
    apiKey,
    model: PRIMARY_MODEL,
    input: `전문적 학습공동체 "${config.communityName}" (연구 주제: ${config.researchTopic})의 월별 추진 계획표만 새롭게 설계해 주세요.
- 운영 기간: ${config.operatingPeriod}
- 목표 총 시수: ${targetHours}시간 이상
- 기존 운영 목적: ${config.annualPlan.purpose || '(없음)'}
3월~12월 중 학사 일정에 맞는 6~8개 핵심 월별 계획을 JSON으로 반환하세요.`,
    jsonSchema: {
      type: 'object',
      properties: {
        monthlyPlans: annualPlanJsonSchema.properties.monthlyPlans,
      },
      required: ['monthlyPlans'],
    },
    thinkingLevel: 'medium',
    stream: true,
    onStatus,
    onStreamProgress: (chars) =>
      onStatus?.(`월별 추진 계획 실시간 작성 중 (${chars.toLocaleString('ko-KR')}자)...`),
  });

  return annualPlanDraftSchema.shape.monthlyPlans.parse(data.monthlyPlans);
}

/**
 * Stage 1-B: 짧은 협의 메모 → 공문 행정 문체 월별 활동록 자동 정리 (thinking_level: medium + stream)
 */
export async function polishActivityLogMemo(
  apiKey: string,
  config: PlcConfig,
  draftInput: {
    sessionNumber: number;
    date: string;
    durationHours: number;
    attendeeCount: number;
    topic: string;
    rawMemo: string;
  },
  onStatus?: (msg: string) => void,
): Promise<PolishedActivityLogResponse> {
  onStatus?.('Stage 1: 월별 활동록을 학교 공문 행정 문체로 다듬는 중...');

  const prompt = `당신은 대한민국 학교 전문적 학습공동체(전학공) 활동록 정리 전문가입니다.
대표교사가 기록한 협의 메모(또는 전사본)를 공식 월별 활동록 문체(개조식 '~함.', '~임.')로 깔끔하게 정리해 주세요.
단, 교사 개인 실명은 절대 생성하거나 포함하지 말고(비식별 원칙), 메모에 없는 허위 사실을 과장하지 마세요.

- 공동체명: ${config.communityName}
- 연간 연구 주제: ${config.researchTopic}
- 회차 / 일시: 제${draftInput.sessionNumber}회 (${draftInput.date}, ${draftInput.durationHours}시간, 참석 ${draftInput.attendeeCount}명)
- 입력 주제: ${draftInput.topic || '(메모 기반 적절한 공문 제목 도출)'}
- 원시 협의 메모:
${draftInput.rawMemo}`;

  const { data } = await runStructuredInteraction<PolishedActivityLogResponse>({
    apiKey,
    model: PRIMARY_MODEL,
    input: prompt,
    jsonSchema: polishedActivityLogJsonSchema as unknown as Record<string, unknown>,
    thinkingLevel: 'medium',
    stream: true,
    onStatus,
    onStreamProgress: (chars) =>
      onStatus?.(`활동록 행정 문체 정리 중 (${chars.toLocaleString('ko-KR')}자)...`),
  });

  return polishedActivityLogSchema.parse(data);
}

export interface ReceiptBatchInput {
  receiptId: string;
  sessionLabel: string;
  maskedBase64Jpeg: string;
}

/**
 * Stage 2-A: 마스킹된 영수증 다건 고속 배치 OCR (3~5장 배치, thinking_level: minimal)
 */
export async function ocrReceiptBatch(
  apiKey: string,
  batch: ReceiptBatchInput[],
  onStatus?: (msg: string) => void,
): Promise<ReceiptOcrBatchResponse> {
  const CHUNK_SIZE = 4;
  const allReceipts: ReceiptOcrBatchResponse['receipts'] = [];

  for (let i = 0; i < batch.length; i += CHUNK_SIZE) {
    const chunk = batch.slice(i, i + CHUNK_SIZE);
    const chunkIndex = Math.floor(i / CHUNK_SIZE) + 1;
    const totalChunks = Math.ceil(batch.length / CHUNK_SIZE);

    onStatus?.(
      `Stage 2: 마스킹 영수증 배치 OCR 판독 중 (${chunkIndex}/${totalChunks}배치, ${chunk.length}장)...`,
    );

    const inputItems: InteractionInputItem[] = [
      {
        type: 'text',
        text: `아래 ${chunk.length}장의 전문적 학습공동체 지출 영수증(카드번호·결제자 마스킹 완료)을 정확히 판독해 JSON으로 추출해줘.
규칙:
- receiptId: 입력에 명시된 ID를 그대로 반환
- receiptDate: YYYY-MM-DD (연도가 생략되어 있으면 올해 기준 추정하되 불명확하면 ocrConfidence를 LOW_CHECK_NEEDED로 표기)
- merchantName: 상호명
- budgetCategory:
  * "BOOK": 서점/도서/전자책
  * "REFRESHMENT": 카페/음료/베이커리/다과/간식/식음료
  * "MATERIAL": 문구/교구/실습재료/수업준비물
  * "LECTURER": 외부강사료/특강수당/연수비
  * "OTHER": 인쇄/제본/기타 운영비
- items: [{ name, quantity, unitPrice, lineTotal }] (모든 금액은 원 단위 정수)
- totalAmount: 영수증 최종 합계 금액(정수, 원)
- ocrConfidence: "HIGH" | "MEDIUM" | "LOW_CHECK_NEEDED" (흐리거나, 숫자 판독이 불확실하거나, 품목 합계와 총액이 다르면 반드시 LOW_CHECK_NEEDED)`,
      },
      ...chunk.flatMap((r): InteractionInputItem[] => [
        { type: 'text', text: `[receiptId: ${r.receiptId} / 연동 활동: ${r.sessionLabel}]` },
        { type: 'image', data: r.maskedBase64Jpeg, mime_type: 'image/jpeg' },
      ]),
    ];

    const { data } = await runStructuredInteraction<ReceiptOcrBatchResponse>({
      apiKey,
      model: PRIMARY_MODEL,
      input: inputItems,
      jsonSchema: receiptOcrBatchJsonSchema as unknown as Record<string, unknown>,
      thinkingLevel: 'minimal',
      onStatus,
    });

    const validated = receiptOcrBatchSchema.parse(data);
    allReceipts.push(...validated.receipts);
  }

  return { receipts: allReceipts };
}

/**
 * Stage 2-B: 난독·불일치 영수증 Code Execution Zoom 정밀 재판독
 */
export async function zoomRereadReceiptWithCodeExecution(
  apiKey: string,
  target: ReceiptBatchInput,
  onStatus?: (msg: string) => void,
): Promise<ReceiptOcrBatchResponse['receipts'][number]> {
  onStatus?.(
    `Stage 2-Zoom: Code Execution으로 난독 영수증(${target.receiptId}) 확대 재판독 및 합계 검산 중...`,
  );

  const inputItems: InteractionInputItem[] = [
    {
      type: 'text',
      text: `이 영수증 이미지는 1차 판독에서 흐리거나 금액 합계가 불확실했습니다.
Python code_execution 도구를 사용해 품목 목록 영역과 최종 합계 영역을 고배율로 크롭(Zoom)·대비 향상(PIL/Pillow)하여 숫자를 다시 읽고, 각 품목의 quantity * unitPrice와 totalAmount 합계를 Python으로 검산한 뒤 정확한 JSON을 반환해 주세요.
receiptId는 반드시 "${target.receiptId}"를 그대로 사용하세요.`,
    },
    { type: 'image', data: target.maskedBase64Jpeg, mime_type: 'image/jpeg' },
  ];

  const { data } = await runStructuredInteraction<ReceiptOcrBatchResponse>({
    apiKey,
    model: PRIMARY_MODEL,
    input: inputItems,
    jsonSchema: receiptOcrBatchJsonSchema as unknown as Record<string, unknown>,
    thinkingLevel: 'medium',
    useCodeExecution: true,
    onStatus,
  });

  const validated = receiptOcrBatchSchema.parse(data);
  const matched =
    validated.receipts.find((r) => r.receiptId === target.receiptId) ?? validated.receipts[0];
  if (!matched) {
    throw new Error('Zoom 재판독 결과에서 영수증 항목을 찾을 수 없습니다.');
  }
  return matched;
}

/**
 * Stage 3: 1년 누적 활동록 전체 + 예산 정산 검산 요약 → 연말 운영 결과보고서 종합 (1M 컨텍스트 + code_execution)
 */
export async function synthesizeFinalReport(
  apiKey: string,
  config: PlcConfig,
  logs: ActivitySessionLog[],
  audit: BudgetAuditReport,
  thinkingLevel: 'medium' | 'high' = 'medium',
  onStatus?: (msg: string) => void,
): Promise<FinalReportResponse> {
  const preset = getPresetById(config.budgetRules.officePresetId);
  onStatus?.(
    `Stage 3: 1년 누적 활동록 ${logs.length}건 및 정산 검산 데이터 종합 중 (1M + Code Execution · ${thinkingLevel})...`,
  );

  // 비식별화된 연간 컨텍스트 구성 (회원 실명 제외)
  const sanitizedContext = {
    officeGuideline: preset.name,
    schoolName: config.schoolName,
    academicYear: config.academicYear,
    communityName: config.communityName,
    researchTopic: config.researchTopic,
    operatingPeriod: config.operatingPeriod,
    memberSummary: buildAnonymizedMemberSummary(config),
    trainingQualificationSummary: {
      targetTrainingHours: audit.targetTrainingHours,
      minAttendanceRatePercent: audit.minAttendanceRatePercent,
      totalMembers: audit.memberHours.length,
      qualifiedMemberCount: audit.qualifiedMemberCount,
    },
    annualPlanPurpose: config.annualPlan.purpose,
    expectedOutcomes: config.annualPlan.expectedOutcomes,
    activityLogs: logs.map((l) => ({
      sessionNumber: l.sessionNumber,
      date: l.date,
      durationHours: l.durationHours,
      location: l.location,
      attendeeCount: l.attendeeCount,
      topic: l.topic,
      formalSummary: l.formalSummary,
      discussionPoints: l.discussionPoints,
      actionItems: l.actionItems,
    })),
    budgetAuditSummary: {
      totalGrant: audit.totalGrant,
      totalSpent: audit.totalSpent,
      totalRemaining: audit.totalRemaining,
      executionRatePercent: audit.executionRatePercent,
      refreshmentSpent: audit.refreshmentSpent,
      refreshmentRatioPercent: audit.refreshmentRatioPercent,
      maxRefreshmentRatioPercent: audit.maxRefreshmentRatioPercent,
      maxRefreshmentPerPerson: audit.maxRefreshmentPerPerson,
      errorCount: audit.errorCount,
      warningCount: audit.warningCount,
      categories: audit.categorySummaries,
      violations: audit.violations.map((v) => ({
        severity: v.severity,
        message: v.message,
      })),
    },
  };

  const prompt = `당신은 대한민국 학교 전문적 학습공동체(전학공) 연말 결과보고서 작성 총괄 컨설턴트입니다.
아래 1년간 누적된 운영계획서·월별 활동록 전체·예산 정산 검산 데이터를 분석하여 공식 「전문적 학습공동체 운영 결과보고서」 JSON을 작성해 주세요.

필수 지침:
1. 먼저 Python code_execution 도구로 활동록의 총 횟수, 총 누적 이수시간, 평균 참석 인원, 목별 예산 합계, 총 집행률(%), 협의비 비중(%)을 교차 검산하고 그 결과를 codeExecutionVerificationNote 필드에 간결히 기록하세요.
2. 교사 개인 실명은 절대 기재하지 마세요.
3. 실제 누적된 활동록에 근거하여 수업·평가 실천 사례와 연간 성과를 구체적·공문 행정 문체('~함.', '~임.')로 서술하세요.
4. 예산 정산 총평(budgetExecutionReview)에는 정확한 집행액·잔액·집행률과 협의비 규정 준수 여부, 직무연수 이수 기준(${audit.targetTrainingHours}시간 / ${audit.minAttendanceRatePercent}% 이상 출석) 달성 현황을 반영하세요.

[연간 누적 데이터]
${JSON.stringify(sanitizedContext, null, 2)}`;

  const { data } = await runStructuredInteraction<FinalReportResponse>({
    apiKey,
    model: PRIMARY_MODEL,
    input: prompt,
    jsonSchema: finalReportJsonSchema as unknown as Record<string, unknown>,
    thinkingLevel,
    useCodeExecution: true,
    onStatus,
  });

  return finalReportSchema.parse(data);
}
