import { GoogleGenAI } from '@google/genai';
import {
  polishedActivityLogJsonSchema,
  polishedActivityLogSchema,
  type PolishedActivityLogResponse,
} from '../../schemas/plcSchemas';
import type { PlcConfig } from '../../types/plc';
import {
  PRIMARY_MODEL,
  runStructuredInteraction,
  type SupportedAudioMimeType,
} from './geminiClient';
import { polishActivityLogMemo } from './plcPipeline';

function normalizeAudioMimeType(fileType: string, fileName = ''): SupportedAudioMimeType {
  const lower = `${fileType} ${fileName}`.toLowerCase();
  if (lower.includes('wav')) return 'audio/wav';
  if (lower.includes('webm')) return 'audio/webm';
  if (lower.includes('ogg')) return 'audio/ogg';
  if (lower.includes('m4a') || lower.includes('mp4')) return 'audio/mp4';
  if (lower.includes('aac')) return 'audio/aac';
  return 'audio/mp3';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.split(',')[1] ?? '');
    };
    reader.onerror = () => reject(new Error('오디오 파일을 읽는 중 오류가 발생했습니다.'));
    reader.readAsDataURL(blob);
  });
}

export interface AudioToLogResult {
  transcriptPreview: string;
  polished: PolishedActivityLogResponse;
  engineUsed: 'gemini-transcribe-1' | 'gemini-3.5-flash-lite-audio';
}

/**
 * P2: 협의회 음성 녹음 → 화자 비식별 월별 활동록 자동 생성 파이프라인
 * 1) 1차로 전용 음성인식 모델 `gemini-transcribe-1` (v1beta, smart mode, ko-KR)로 한국어 전사
 * 2) 권한/포맷 제약 시 `gemini-3.5-flash-lite` 멀티모달 오디오 입력으로 자동 폴백
 * 3) 최종 활동록은 교사 실명 비식별 원칙을 준수하는 공문 개조식으로 정리
 */
export async function transcribeAudioToActivityLog(
  apiKey: string,
  config: PlcConfig,
  audioBlob: Blob,
  meta: {
    fileName?: string;
    sessionNumber: number;
    date: string;
    durationHours: number;
    attendeeCount: number;
    hintTopic?: string;
  },
  onStatus?: (msg: string) => void,
): Promise<AudioToLogResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('음성 활동록 변환에는 Google AI Studio API 키가 필요합니다.');
  }

  // 인라인 오디오 최대 ~15MB 가드
  if (audioBlob.size > 16 * 1024 * 1024) {
    throw new Error(
      '음성 파일 용량이 16MB를 초과합니다. 15분 이내(또는 MP3/M4A 압축) 녹음 파일을 사용해 주세요.',
    );
  }

  const mimeType = normalizeAudioMimeType(audioBlob.type, meta.fileName);
  onStatus?.('음성 녹음 파일을 인코딩하는 중...');
  const base64Audio = await blobToBase64(audioBlob);

  // 1차 시도: gemini-transcribe-1 (v1beta 전용 전사 모델)
  try {
    onStatus?.('Stage 2-Audio: gemini-transcribe-1 (v1beta)로 한국어 협의 녹음 전사 중...');
    const betaClient = new GoogleGenAI({
      apiKey: trimmedKey,
      httpOptions: { apiVersion: 'v1beta' },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const transcribeResp = await betaClient.interactions.create({
      model: 'gemini-transcribe-1',
      store: false,
      input: [{ type: 'audio', data: base64Audio, mime_type: mimeType }],
      generation_config: {
        transcription_config: {
          mode: 'smart',
          language_codes: ['ko-KR'],
          custom_vocabulary: [
            '전문적 학습공동체',
            '전학공',
            '과정중심평가',
            '에듀테크',
            '수업나눔',
            '경상북도교육청',
            config.communityName,
          ].filter(Boolean),
        },
      },
    } as any);

    const transcript = (transcribeResp.output_text ?? '').trim();
    if (transcript.length >= 10) {
      onStatus?.('전사 완료! 교사 실명을 비식별화하여 공문 활동록으로 정리 중...');
      const polished = await polishActivityLogMemo(
        trimmedKey,
        config,
        {
          sessionNumber: meta.sessionNumber,
          date: meta.date,
          durationHours: meta.durationHours,
          attendeeCount: meta.attendeeCount,
          topic: meta.hintTopic || '',
          rawMemo: `[협의회 음성 전사본]\n${transcript}`,
        },
        onStatus,
      );
      return {
        transcriptPreview: transcript.slice(0, 600),
        polished,
        engineUsed: 'gemini-transcribe-1',
      };
    }
  } catch {
    onStatus?.('전용 전사 모델 폴백 → gemini-3.5-flash-lite 멀티모달 오디오 분석 중...');
  }

  // 2차 폴백: gemini-3.5-flash-lite 직접 오디오 이해 + 구조화 JSON 출력
  const { data } = await runStructuredInteraction<PolishedActivityLogResponse>({
    apiKey: trimmedKey,
    model: PRIMARY_MODEL,
    input: [
      {
        type: 'text',
        text: `아래 오디오는 대한민국 학교 전문적 학습공동체(전학공) 제${meta.sessionNumber}회차 협의회 녹음입니다.
오디오 내용을 정확히 청취하여 공식 월별 활동록(개조식 '~함.', '~임.') JSON으로 정리해 주세요.
필수 원칙: 발화자나 교사 개인 실명은 절대 포함하지 말고(비식별 처리), 실제 협의된 내용만 사실적으로 요약하세요.
- 공동체명: ${config.communityName}
- 연구 주제: ${config.researchTopic}
- 일시/인원: ${meta.date}, ${meta.durationHours}시간, 참석 ${meta.attendeeCount}명
- 참고 주제: ${meta.hintTopic || '(오디오에서 핵심 주제 도출)'}`,
      },
      {
        type: 'audio',
        data: base64Audio,
        mime_type: mimeType,
      },
    ],
    jsonSchema: polishedActivityLogJsonSchema as unknown as Record<string, unknown>,
    thinkingLevel: 'medium',
    onStatus,
  });

  const validated = polishedActivityLogSchema.parse(data);
  return {
    transcriptPreview: `[멀티모달 오디오 직접 분석 요약] ${validated.formalSummary}`,
    polished: validated,
    engineUsed: 'gemini-3.5-flash-lite-audio',
  };
}
