import { useEffect, useId, useRef, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  KeyRound,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { triggerDownloadBytes } from '../services/hwpx/plcHwpxBuilder';
import { sanitizeFilename } from '../services/hwpx/xmlEscape';

interface BackupRestoreModalProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  communityName: string;
  academicYear: number;
  onSaveApiKey: (key: string) => void;
  onExportBackupJson: () => string;
  onImportBackupJson: (jsonText: string) => void;
  onLoadSampleData: () => void;
  onResetToBlank: () => void;
}

export function BackupRestoreModal({
  open,
  onClose,
  apiKey,
  communityName,
  academicYear,
  onSaveApiKey,
  onExportBackupJson,
  onImportBackupJson,
  onLoadSampleData,
  onResetToBlank,
}: BackupRestoreModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const apiKeyId = useId();
  const [draftKey, setDraftKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setDraftKey(apiKey);
  }, [apiKey, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setStatusMessage(null);
      setConfirmReset(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback click-outside light dismiss for browsers without closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleSaveKeySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveApiKey(draftKey);
    setStatusMessage({
      type: 'success',
      text: draftKey.trim()
        ? 'Gemini API 키가 이 브라우저 로컬에 저장되었습니다.'
        : '저장된 API 키가 제거되었습니다.',
    });
  };

  const handleDownloadBackup = () => {
    const json = onExportBackupJson();
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `PLCStudio_백업_${academicYear}_${sanitizeFilename(communityName)}_${dateStamp}.json`;
    triggerDownloadBytes(json, filename, 'application/json;charset=utf-8');
    setStatusMessage({
      type: 'success',
      text: `백업 파일(${filename})을 다운로드했습니다. (API 키는 백업 파일에 포함되지 않습니다)`,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportBackupJson(text);
      setStatusMessage({
        type: 'success',
        text: `백업 파일(${file.name})을 성공적으로 복원했습니다.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '백업 파일 복원에 실패했습니다.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, unknown>)}
    >
      <div className="w-[min(92vw,680px)] rounded-2xl border border-[#E2DFD5] bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#EEECE4] px-6 py-4 bg-[#FAF9F5]">
          <h1 id={titleId} className="text-base font-bold text-[#1C1B18]">
            API 키 설정 및 연간 데이터 백업·복원
          </h1>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="닫기"
            className="rounded-lg p-1.5 text-[#5C5A52] hover:bg-[#EEECE4] hover:text-[#1C1B18] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[75dvh] overflow-y-auto p-6 space-y-6">
          {statusMessage && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl px-4 py-3 text-xs font-medium ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                  : 'bg-red-50 text-red-900 border border-red-200'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {/* Section 1: BYOK Gemini API Key */}
          <form onSubmit={handleSaveKeySubmit} className="space-y-3 rounded-xl border border-[#E2DFD5] p-4 bg-[#FDFCF9]">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#1E4D3B]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#1C1B18]">
                Google AI Studio API 키 (BYOK · gemini-3.5-flash-lite)
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-[#5C5A52]">
              무료 API 키를 입력하면 연초 계획서 생성, 활동록 행정 문체 정리, 다건 영수증 배치 OCR·Zoom 재판독,
              연말 결과보고서 1M 종합을 바로 사용할 수 있습니다. 키는 이 브라우저에만 저장되며 JSON 백업에는 포함되지 않습니다.
            </p>

            <div className="space-y-1.5">
              <label htmlFor={apiKeyId} className="block text-xs font-semibold text-[#1C1B18]">
                Gemini API 키
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    id={apiKeyId}
                    name="geminiApiKey"
                    type={showKey ? 'text' : 'password'}
                    value={draftKey}
                    onChange={(e) => setDraftKey(e.target.value)}
                    placeholder="AIzaSy..."
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="w-full rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 pr-10 text-sm text-[#1C1B18]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((prev) => !prev)}
                    aria-pressed={showKey}
                    aria-label={showKey ? 'API 키 숨기기' : 'API 키 보기'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#5C5A52] hover:text-[#1C1B18] cursor-pointer"
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <button
                  type="submit"
                  className="shrink-0 rounded-lg bg-[#1E4D3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B2D] cursor-pointer"
                >
                  키 저장
                </button>
              </div>
              <div className="flex items-center justify-between pt-1 text-[11px] text-[#5C5A52]">
                <span className="inline-flex items-center gap-1 text-[#1E4D3B]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  회원 교사 실명 및 원본 영수증 카드번호는 API로 전송되지 않습니다.
                </span>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-medium text-[#1E4D3B] hover:text-[#163B2D]"
                >
                  키 발급받기 ↗
                </a>
              </div>
            </div>
          </form>

          {/* Section 2: JSON Backup & Restore */}
          <div className="space-y-3 rounded-xl border border-[#E2DFD5] p-4">
            <h2 className="text-sm font-bold text-[#1C1B18]">
              1년 누적 데이터 JSON 백업 / 복원 (유실 방지)
            </h2>
            <p className="text-xs leading-relaxed text-[#5C5A52]">
              1년간 브라우저 IndexedDB에 누적한 계획서·월별 활동록·압축 활동 사진·영수증 정산 내역을
              단일 JSON 파일로 저장해 PC 교체나 학기 이동 시 안전하게 복원할 수 있습니다.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1B18] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#33312B] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                전체 데이터 JSON 백업
              </button>

              <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer">
                <Upload className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
                <span>JSON 백업 불러오기</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Section 3: Sample & Reset */}
          <div className="space-y-3 rounded-xl border border-[#E2DFD5] p-4">
            <h2 className="text-sm font-bold text-[#1C1B18]">샘플 데이터 체험 및 초기화</h2>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onLoadSampleData();
                  setStatusMessage({
                    type: 'success',
                    text: '100만 원 지원금 · 6회차 활동 · 12건 영수증(집행률 84.2%) 샘플 데이터를 불러왔습니다.',
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E4D3B]/30 bg-[#EAF1EE] px-3.5 py-2 text-xs font-semibold text-[#1E4D3B] hover:bg-[#DDE9E3] cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                샘플 전학공 데이터 불러오기
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  빈 워크스페이스로 초기화
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5">
                  <span className="text-xs font-medium text-red-800">
                    모든 기록을 비울까요?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetToBlank();
                      setConfirmReset(false);
                      setStatusMessage({
                        type: 'success',
                        text: '새 빈 워크스페이스로 초기화했습니다.',
                      });
                    }}
                    className="rounded bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-800 cursor-pointer"
                  >
                    초기화 확인
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-800 cursor-pointer"
                  >
                    취소
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
