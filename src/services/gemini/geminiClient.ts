import { GoogleGenAI } from '@google/genai';

export const PRIMARY_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export type SupportedAudioMimeType =
  | 'audio/mp3'
  | 'audio/mpeg'
  | 'audio/wav'
  | 'audio/webm'
  | 'audio/ogg'
  | 'audio/mp4'
  | 'audio/aac';

export type InteractionInputItem =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mime_type: 'image/jpeg' | 'image/png' | 'image/webp' }
  | { type: 'audio'; data: string; mime_type: SupportedAudioMimeType };

export interface StructuredInteractionOptions {
  apiKey: string;
  input: string | InteractionInputItem[];
  systemInstruction?: string;
  jsonSchema: Record<string, unknown>;
  thinkingLevel: ThinkingLevel;
  useCodeExecution?: boolean;
  stream?: boolean;
  model?: string;
  onStatus?: (message: string) => void;
  onStreamProgress?: (charCount: number) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableRateLimitOrServerError(error: unknown): boolean {
  const text = String(error ?? '');
  return (
    text.includes('429') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('503') ||
    text.includes('500') ||
    text.includes('UNAVAILABLE') ||
    text.includes('rate limit')
  );
}

export function extractJsonFromText(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('모델 응답이 비어 있습니다.');
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('모델 응답에서 유효한 JSON 객체를 파싱할 수 없습니다.');
  }
}

/**
 * @google/genai 최신 Interactions API 래퍼
 * - 구형 generateContent 및 temperature/top_p/top_k 파라미터 미사용
 * - generation_config.thinking_level만 단계별로 제어
 * - stream: true 실시간 진행 상태 콜백 지원
 * - 429/503 발생 시 지수 백오프 재시도 + 폴백 모델 순차 전환
 */
export async function runStructuredInteraction<T>(
  options: StructuredInteractionOptions,
): Promise<{ data: T; rawText: string; modelUsed: string }> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new Error(
      'Google AI Studio API 키가 설정되지 않았습니다. 상단 [API 키]에서 무료 키를 입력해 주세요.',
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  const primaryModel = options.model ?? PRIMARY_MODEL;
  const modelsToTry =
    primaryModel === PRIMARY_MODEL ? [PRIMARY_MODEL, FALLBACK_MODEL] : [primaryModel];

  let lastError: unknown = null;

  for (const model of modelsToTry) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        if (attempt > 1 || model !== primaryModel) {
          options.onStatus?.(`Gemini API 응답 재시도 중 (${model}, ${attempt}/3회차)...`);
        }

        const params: Record<string, unknown> = {
          model,
          input: options.input,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: options.jsonSchema,
          },
          generation_config: {
            thinking_level: options.thinkingLevel,
          },
        };

        if (options.systemInstruction) {
          params.system_instruction = options.systemInstruction;
        }

        if (options.useCodeExecution) {
          params.tools = [{ type: 'code_execution' }];
        }

        let rawText = '';

        if (options.stream && !options.useCodeExecution) {
          params.stream = true;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const stream = (await ai.interactions.create(params as any)) as unknown as AsyncIterable<{
            event_type?: string;
            delta?: { type?: string; text?: string };
            interaction?: { output_text?: string };
          }>;

          for await (const event of stream) {
            if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
              rawText += event.delta.text;
              options.onStreamProgress?.(rawText.length);
            } else if (
              event.event_type === 'interaction.completed' &&
              !rawText &&
              event.interaction?.output_text
            ) {
              rawText = event.interaction.output_text;
            }
          }
        } else {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const interaction = await ai.interactions.create(params as any);
          rawText = interaction.output_text ?? '';
        }

        const parsed = extractJsonFromText(rawText) as T;
        return { data: parsed, rawText, modelUsed: model };
      } catch (err) {
        lastError = err;
        if (isRetryableRateLimitOrServerError(err) && attempt < 3) {
          const delayMs = 900 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 300);
          options.onStatus?.(
            `요청량 제한(429/일시 오류)으로 ${(delayMs / 1000).toFixed(1)}초 후 자동 재시도합니다...`,
          );
          await sleep(delayMs);
          continue;
        }
        if (!isRetryableRateLimitOrServerError(err)) {
          throw err;
        }
      }
    }
  }

  throw new Error(
    `Gemini API 호출에 실패했습니다: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
  );
}
