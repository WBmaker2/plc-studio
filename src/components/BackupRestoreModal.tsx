import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowRightCircle,
  Download,
  Eye,
  EyeOff,
  FolderKanban,
  FolderPlus,
  KeyRound,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { triggerDownloadBytes } from '../services/hwpx/plcHwpxBuilder';
import { sanitizeFilename } from '../services/hwpx/xmlEscape';
import { markBackupTimestampNow } from '../services/storage/plcDb';
import type { WorkspaceSummaryMeta } from '../types/plc';
import { StorageHealthBanner } from './StorageHealthBanner';

interface BackupRestoreModalProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  isApiKeySessionOnly: boolean;
  activeWorkspaceId?: string;
  workspacesMeta: WorkspaceSummaryMeta[];
  communityName: string;
  academicYear: number;
  onSaveApiKey: (key: string, options?: { persist?: boolean }) => void;
  onSwitchWorkspace: (id: string) => Promise<void>;
  onCreateNewWorkspace: (name?: string) => Promise<void>;
  onRolloverToNextYear: () => Promise<void>;
  onDeleteWorkspace: (id: string) => Promise<void>;
  onExportBackupJson: () => string;
  onExportAnonymizedTemplateJson: () => string;
  onImportBackupJson: (jsonText: string) => void;
  onLoadSampleData: () => void;
  onResetToBlank: () => void;
}

export function BackupRestoreModal({
  open,
  onClose,
  apiKey,
  isApiKeySessionOnly,
  activeWorkspaceId,
  workspacesMeta,
  communityName,
  academicYear,
  onSaveApiKey,
  onSwitchWorkspace,
  onCreateNewWorkspace,
  onRolloverToNextYear,
  onDeleteWorkspace,
  onExportBackupJson,
  onExportAnonymizedTemplateJson,
  onImportBackupJson,
  onLoadSampleData,
  onResetToBlank,
}: BackupRestoreModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const apiKeyId = useId();
  const sharedPcId = useId();
  const newWsId = useId();
  const [draftKey, setDraftKey] = useState(apiKey);
  const [doNotPersistKey, setDoNotPersistKey] = useState(isApiKeySessionOnly);
  const [newWsName, setNewWsName] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setDraftKey(apiKey);
    setDoNotPersistKey(isApiKeySessionOnly);
  }, [apiKey, isApiKeySessionOnly, open]);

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
    const persist = !doNotPersistKey;
    onSaveApiKey(draftKey, { persist });
    setStatusMessage({
      type: 'success',
      text: !draftKey.trim()
        ? '저장된 API 키가 제거되었습니다.'
        : persist
          ? 'Gemini API 키가 이 브라우저 로컬에 저장되었습니다.'
          : '공용 PC 임시 모드로 적용되었습니다. 브라우저에 저장되지 않으며 탭/창을 닫으면 자동 삭제됩니다.',
    });
  };

  const handleToggleSharedPc = (checked: boolean) => {
    setDoNotPersistKey(checked);
    // 공용 PC 옵션을 켜면 이미 localStorage에 저장돼 있던 키를 즉시 제거하고 메모리에만 유지
    if (checked && apiKey.trim()) {
      onSaveApiKey(apiKey, { persist: false });
      setStatusMessage({
        type: 'success',
        text: '브라우저 저장소(localStorage)에서 API 키를 즉시 삭제했습니다. 현재 탭 메모리에만 임시 유지됩니다.',
      });
    }
  };

  const handleCreateWorkspace = async () => {
    await onCreateNewWorkspace(newWsName || `${academicYear} 새 전학공`);
    setNewWsName('');
    setStatusMessage({
      type: 'success',
      text: '새 전문적 학습공동체 워크스페이스를 생성하고 전환했습니다.',
    });
  };

  const handleRollover = async () => {
    await onRolloverToNextYear();
    setStatusMessage({
      type: 'success',
      text: `${academicYear + 1}학년도 새 워크스페이스로 회원 명단·예산 지침·차년도 제언을 이월했습니다.`,
    });
  };

  const handleDownloadBackup = () => {
    const json = onExportBackupJson();
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `PLCStudio_백업_${academicYear}_${sanitizeFilename(communityName)}_${dateStamp}.json`;
    triggerDownloadBytes(json, filename, 'application/json;charset=utf-8');
    setLastBackupAt(markBackupTimestampNow());
    setStatusMessage({
      type: 'success',
      text: `전체 백업 파일(${filename})을 다운로드했습니다. (API 키 제외)`,
    });
  };

  const handleDownloadTemplate = () => {
    const json = onExportAnonymizedTemplateJson();
    const filename = `PLCStudio_비식별공유템플릿_${academicYear}_${sanitizeFilename(communityName)}.json`;
    triggerDownloadBytes(json, filename, 'application/json;charset=utf-8');
    setStatusMessage({
      type: 'success',
      text: `교사 실명·사진·영수증이 제거된 공유용 템플릿(${filename})을 내보냈습니다.`,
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
        text: `백업/템플릿 파일(${file.name})을 성공적으로 불러왔습니다.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '파일 복원에 실패했습니다.',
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
      <div className="w-[min(92vw,720px)] rounded-2xl border border-[#E2DFD5] bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#EEECE4] px-6 py-4 bg-[#FAF9F5]">
          <h1 id={titleId} className="text-base font-bold text-[#1C1B18]">
            API 키 설정 · 다중 전학공 관리 · 백업/복원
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

        <div className="max-h-[78dvh] overflow-y-auto p-6 space-y-5">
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
          <form
            onSubmit={handleSaveKeySubmit}
            className="space-y-3 rounded-xl border border-[#E2DFD5] p-4 bg-[#FDFCF9]"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#1E4D3B]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#1C1B18]">
                Google AI Studio API 키 (BYOK · gemini-3.5-flash-lite &amp; transcribe-1)
              </h2>
            </div>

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
                  {doNotPersistKey ? '임시 적용' : '키 저장'}
                </button>
                {apiKey.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftKey('');
                      onSaveApiKey('', { persist: false });
                      setStatusMessage({
                        type: 'success',
                        text: 'API 키를 메모리와 브라우저 저장소에서 모두 삭제했습니다.',
                      });
                    }}
                    className="shrink-0 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    키 삭제
                  </button>
                )}
              </div>

              {/* 공용 PC 저장 안 함 체크박스 */}
              <div className="flex items-start gap-2 rounded-lg border border-[#E2DFD5] bg-white px-3 py-2">
                <input
                  id={sharedPcId}
                  name="doNotPersistApiKey"
                  type="checkbox"
                  checked={doNotPersistKey}
                  onChange={(e) => handleToggleSharedPc(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#1E4D3B] cursor-pointer"
                />
                <label
                  htmlFor={sharedPcId}
                  className="text-xs leading-snug text-[#1C1B18] cursor-pointer"
                >
                  <strong className="font-semibold">공용 PC에서 키를 저장하지 않음</strong>{' '}
                  <span className="text-[#5C5A52]">
                    (학교 교무실·수업용 공용 PC 권장 — 브라우저에 저장하지 않고 현재 탭을 닫으면 자동 삭제)
                  </span>
                </label>
              </div>
              <div className="flex items-center justify-between pt-1 text-[11px] text-[#5C5A52]">
                <span className="inline-flex items-center gap-1 text-[#1E4D3B]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  교사 실명 및 원본 영수증 카드번호는 API로 절대 전송되지 않습니다.
                </span>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-medium text-[#1E4D3B]"
                >
                  키 발급받기 ↗
                </a>
              </div>
            </div>
          </form>

          {/* Section 2: Multi-PLC & Multi-Year Manager (P1) */}
          <div className="space-y-3 rounded-xl border border-[#E2DFD5] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-[#1E4D3B]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#1C1B18]">
                  다중 전학공 · 다년도 워크스페이스 관리 ({workspacesMeta.length}개 보관 중)
                </h2>
              </div>
              <button
                type="button"
                onClick={handleRollover}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E4D3B]/30 bg-[#EAF1EE] px-3 py-1.5 text-xs font-semibold text-[#1E4D3B] hover:bg-[#DDE9E3] cursor-pointer"
              >
                <ArrowRightCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {academicYear + 1}학년도로 이월(Rollover)
              </button>
            </div>

            <div className="flex gap-2">
              <label htmlFor={newWsId} className="sr-only">
                새 공동체 이름
              </label>
              <input
                id={newWsId}
                type="text"
                value={newWsName}
                onChange={(e) => setNewWsName(e.target.value)}
                placeholder="새 전학공 이름 (예: 5학년 학년수업연구회)"
                className="flex-1 rounded-lg border border-[#D6D2C4] px-3 py-1.5 text-xs text-[#1C1B18]"
              />
              <button
                type="button"
                onClick={handleCreateWorkspace}
                className="inline-flex items-center gap-1 rounded-lg bg-[#1C1B18] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#33312B] cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                새 전학공 추가
              </button>
            </div>

            {workspacesMeta.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {workspacesMeta.map((ws) => {
                  const isActive = ws.id === activeWorkspaceId;
                  return (
                    <div
                      key={ws.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        isActive
                          ? 'border-[#1E4D3B] bg-[#EAF1EE]/50 font-semibold'
                          : 'border-[#EEECE4] bg-[#FAF9F5]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSwitchWorkspace(ws.id)}
                        className="flex-1 text-left truncate cursor-pointer"
                      >
                        <span className="text-[#1E4D3B] mr-1.5">[{ws.academicYear}]</span>
                        <span className="text-[#1C1B18]">{ws.communityName}</span>
                        <span className="ml-2 text-[11px] font-normal text-[#5C5A52]">
                          ({ws.schoolName} · 활동 {ws.sessionCount}회 · 영수증 {ws.receiptCount}건)
                        </span>
                      </button>
                      {workspacesMeta.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteWorkspace(ws.id)}
                          aria-label={`${ws.communityName} 삭제`}
                          className="rounded p-1 text-[#5C5A52] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 3: JSON Backup, Anonymized Template & Storage Health */}
          <div className="space-y-3 rounded-xl border border-[#E2DFD5] p-4">
            <h2 className="text-sm font-bold text-[#1C1B18]">
              JSON 백업 / 복원 &amp; 동료 교사 공유용 비식별 템플릿
            </h2>
            <StorageHealthBanner lastBackupAtOverride={lastBackupAt} />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1B18] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#33312B] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                전체 데이터 JSON 백업
              </button>

              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E4D3B]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#1E4D3B] hover:bg-[#EAF1EE]/60 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                비식별 공유 템플릿 내보내기
              </button>

              <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer">
                <Upload className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
                <span>JSON 불러오기</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Section 4: Sample & Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2DFD5] p-4">
            <button
              type="button"
              onClick={() => {
                onLoadSampleData();
                setStatusMessage({
                  type: 'success',
                  text: '경상북도교육청 기준 100만 원 · 6회차 · 12건 영수증 샘플 데이터를 불러왔습니다.',
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E4D3B]/30 bg-[#EAF1EE] px-3.5 py-2 text-xs font-semibold text-[#1E4D3B] hover:bg-[#DDE9E3] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              경북교육청 샘플 데이터 불러오기
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                현재 워크스페이스 비우기
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5">
                <span className="text-xs font-medium text-red-800">현재 기록을 비울까요?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetToBlank();
                    setConfirmReset(false);
                    setStatusMessage({
                      type: 'success',
                      text: '현재 워크스페이스를 빈 양식으로 초기화했습니다.',
                    });
                  }}
                  className="rounded bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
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
    </dialog>
  );
}
