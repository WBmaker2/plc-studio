import { useId, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  Clock,
  FileAudio,
  FileDown,
  Loader2,
  MapPin,
  Mic,
  Plus,
  Receipt,
  Sparkles,
  Square,
  Trash2,
  Users,
} from 'lucide-react';
import { transcribeAudioToActivityLog } from '../../services/gemini/audioLogPipeline';
import { polishActivityLogMemo } from '../../services/gemini/plcPipeline';
import { compressActivityPhoto } from '../../services/privacy/receiptCanvasMasker';
import type {
  ActivityPhoto,
  ActivitySessionLog,
  BudgetAuditReport,
  ParsedReceipt,
  PlcConfig,
} from '../../types/plc';
import { MemberHoursCard } from '../budget/MemberHoursCard';

interface ActivityLogsTabProps {
  config: PlcConfig;
  logs: ActivitySessionLog[];
  receipts: ParsedReceipt[];
  audit: BudgetAuditReport;
  apiKey: string;
  onAddLog: (log: ActivitySessionLog) => void;
  onUpdateLog: (id: string, updater: (prev: ActivitySessionLog) => ActivitySessionLog) => void;
  onDeleteLog: (id: string) => void;
  onDownloadLogsHwpx: () => void;
  onDownloadAttendanceHwpx: () => void;
  onOpenApiKeyModal: () => void;
}

function calcHoursBetween(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 2;
  const diffMin = eh * 60 + em - (sh * 60 + sm);
  if (diffMin <= 0) return 1;
  return Math.round((diffMin / 60) * 10) / 10;
}

export function ActivityLogsTab({
  config,
  logs,
  receipts,
  audit,
  apiKey,
  onAddLog,
  onUpdateLog,
  onDeleteLog,
  onDownloadLogsHwpx,
  onDownloadAttendanceHwpx,
  onOpenApiKeyModal,
}: ActivityLogsTabProps) {
  const formId = useId();
  const [selectedLogId, setSelectedLogId] = useState<string | null>(logs[logs.length - 1]?.id ?? null);
  const [polishingId, setPolishingId] = useState<string | null>(null);
  const [transcribingId, setTranscribingId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedLog = logs.find((l) => l.id === selectedLogId) ?? logs[logs.length - 1] ?? null;

  const receiptCountBySession = new Map<string, number>();
  for (const r of receipts) {
    if (r.sessionId) {
      receiptCountBySession.set(r.sessionId, (receiptCountBySession.get(r.sessionId) ?? 0) + 1);
    }
  }

  const handleCreateNewLog = () => {
    const nextSessionNum =
      logs.length > 0 ? Math.max(...logs.map((l) => l.sessionNumber)) + 1 : 1;
    const nowIso = new Date().toISOString();
    const newLog: ActivitySessionLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      sessionNumber: nextSessionNum,
      date: new Date().toISOString().slice(0, 10),
      startTime: '15:00',
      endTime: '17:00',
      durationHours: 2,
      location: '본관 협의실',
      attendeeCount: config.members.length || 4,
      attendeeIds: config.members.map((m) => m.id),
      topic: `${nextSessionNum}회차 정기 협의회`,
      rawMemo: '',
      formalSummary: '',
      discussionPoints: [],
      actionItems: [],
      photos: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onAddLog(newLog);
    setSelectedLogId(newLog.id);
    setStatusMessage(`제${nextSessionNum}회차 활동록을 추가했습니다. 짧은 메모를 입력해 보세요.`);
    setErrorMessage(null);
  };

  const handlePolishWithGemini = async (log: ActivitySessionLog) => {
    if (!apiKey.trim()) {
      setErrorMessage('Gemini API 키가 필요합니다. 상단 [API 키] 버튼에서 키를 입력해 주세요.');
      return;
    }
    if (!log.rawMemo.trim() && !log.topic.trim()) {
      setErrorMessage('다듬을 협의 메모 또는 주제를 먼저 입력해 주세요.');
      return;
    }

    setPolishingId(log.id);
    setErrorMessage(null);
    setStatusMessage('Stage 1: 짧은 협의 메모를 학교 공문 행정 문체로 정리 중...');

    try {
      const polished = await polishActivityLogMemo(
        apiKey,
        config,
        {
          sessionNumber: log.sessionNumber,
          date: log.date,
          durationHours: log.durationHours,
          attendeeCount: log.attendeeCount,
          topic: log.topic,
          rawMemo: log.rawMemo || log.topic,
        },
        (msg) => setStatusMessage(msg),
      );

      onUpdateLog(log.id, (prev) => ({
        ...prev,
        topic: polished.topic,
        formalSummary: polished.formalSummary,
        discussionPoints: polished.discussionPoints,
        actionItems: polished.actionItems,
        updatedAt: new Date().toISOString(),
      }));
      setStatusMessage(`제${log.sessionNumber}회차 활동록이 행정 문체로 정리되었습니다.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '활동록 정리에 실패했습니다.');
      setStatusMessage(null);
    } finally {
      setPolishingId(null);
    }
  };

  const handleProcessAudioBlob = async (
    log: ActivitySessionLog,
    blob: Blob,
    fileName?: string,
  ) => {
    if (!apiKey.trim()) {
      setErrorMessage('협의회 음성 → 활동록 변환에는 Gemini API 키가 필요합니다.');
      return;
    }

    setTranscribingId(log.id);
    setErrorMessage(null);
    setStatusMessage('협의회 녹음 음성을 전사하고 비식별 활동록으로 정리 중...');

    try {
      const result = await transcribeAudioToActivityLog(
        apiKey,
        config,
        blob,
        {
          fileName,
          sessionNumber: log.sessionNumber,
          date: log.date,
          durationHours: log.durationHours,
          attendeeCount: log.attendeeCount,
          hintTopic: log.topic,
        },
        (msg) => setStatusMessage(msg),
      );

      onUpdateLog(log.id, (prev) => ({
        ...prev,
        rawMemo: prev.rawMemo
          ? `${prev.rawMemo}\n\n[음성 전사 요약]\n${result.transcriptPreview}`
          : `[음성 전사 요약]\n${result.transcriptPreview}`,
        topic: result.polished.topic,
        formalSummary: result.polished.formalSummary,
        discussionPoints: result.polished.discussionPoints,
        actionItems: result.polished.actionItems,
        updatedAt: new Date().toISOString(),
      }));
      setStatusMessage(
        `제${log.sessionNumber}회차 음성 녹음이 공문 활동록으로 자동 정리되었습니다 (${result.engineUsed}).`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '음성 활동록 변환에 실패했습니다.');
      setStatusMessage(null);
    } finally {
      setTranscribingId(null);
    }
  };

  const handleAudioFileUpload = async (
    log: ActivitySessionLog,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    await handleProcessAudioBlob(log, file, file.name);
  };

  const handleToggleRecording = async (log: ActivitySessionLog) => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('이 브라우저에서는 마이크 녹음을 지원하지 않습니다. 녹음 파일 업로드를 이용해 주세요.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size > 0) {
          void handleProcessAudioBlob(log, blob, `recording_session_${log.sessionNumber}.webm`);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setErrorMessage(null);
      setStatusMessage('마이크 녹음 중입니다... 협의 요약을 말씀하신 뒤 [녹음 중지 & 변환]을 눌러주세요.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? `마이크 권한 오류: ${err.message}` : '마이크를 시작할 수 없습니다.',
      );
    }
  };

  const handleToggleAttendee = (log: ActivitySessionLog, memberId: string) => {
    const exists = log.attendeeIds.includes(memberId);
    const nextIds = exists
      ? log.attendeeIds.filter((id) => id !== memberId)
      : [...log.attendeeIds, memberId];
    onUpdateLog(log.id, (prev) => ({
      ...prev,
      attendeeIds: nextIds,
      attendeeCount: nextIds.length > 0 ? nextIds.length : prev.attendeeCount,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleAddPhotos = async (logId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    try {
      const compressed: ActivityPhoto[] = [];
      for (const file of files) {
        const res = await compressActivityPhoto(file);
        compressed.push({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          dataUrl: res.dataUrl,
          caption: file.name.replace(/\.[^.]+$/, ''),
          width: res.width,
          height: res.height,
        });
      }
      onUpdateLog(logId, (prev) => ({
        ...prev,
        photos: [...prev.photos, ...compressed],
        updatedAt: new Date().toISOString(),
      }));
      setStatusMessage(`활동 사진 ${compressed.length}장을 로컬 압축하여 저장했습니다.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '사진 압축에 실패했습니다.');
    } finally {
      e.target.value = '';
    }
  };

  const totalHours = Math.round(logs.reduce((s, l) => s + l.durationHours, 0) * 10) / 10;

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2DFD5] bg-white px-5 py-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-bold text-[#1C1B18] text-sm">월별 활동록 타임라인</span>
          <span className="rounded-full bg-[#EAF1EE] px-2.5 py-1 font-semibold text-[#1E4D3B] tabular-nums">
            누적 {logs.length}회 · {totalHours}시간
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCreateNewLog}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4D3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163B2D] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            활동 기록 추가
          </button>
          <button
            type="button"
            onClick={onDownloadLogsHwpx}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
            2_월별_활동록_모음.hwpx
          </button>
          <button
            type="button"
            onClick={onDownloadAttendanceHwpx}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
            6_출석부_이수현황.hwpx
          </button>
        </div>
      </div>

      {(statusMessage || errorMessage) && (
        <div
          role={errorMessage ? 'alert' : 'status'}
          aria-live="polite"
          className={`no-print flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-xs font-medium ${
            errorMessage
              ? 'border border-red-200 bg-red-50 text-red-900'
              : 'border border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <span>{errorMessage ?? statusMessage}</span>
          {errorMessage && !apiKey.trim() && (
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Timeline Sidebar */}
        <aside className="no-print lg:col-span-4 space-y-2.5">
          {logs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D6D2C4] bg-white p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-[#1C1B18]">아직 등록된 활동록이 없습니다</p>
              <p className="text-xs text-[#5C5A52]">
                매월 2분만 짧은 메모를 쌓아두면 연말 결과보고서가 원클릭으로 완성됩니다.
              </p>
              <button
                type="button"
                onClick={handleCreateNewLog}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4D3B] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                첫 활동록 작성하기
              </button>
            </div>
          ) : (
            logs.map((log) => {
              const isSelected = selectedLog?.id === log.id;
              const linkedReceiptCount = receiptCountBySession.get(log.id) ?? 0;
              return (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setSelectedLogId(log.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-[#1E4D3B] bg-white ring-2 ring-[#1E4D3B]/15 shadow-xs'
                      : 'border-[#E2DFD5] bg-white/80 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-md bg-[#EAF1EE] px-2 py-0.5 text-[11px] font-bold text-[#1E4D3B]">
                      제{log.sessionNumber}회차
                    </span>
                    <span className="text-[11px] text-[#5C5A52] tabular-nums">{log.date}</span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm font-bold text-[#1C1B18]">
                    {log.topic || '(협의 주제 미입력)'}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5C5A52] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {log.durationHours}시간
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {log.attendeeCount}명
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Receipt className="h-3 w-3" aria-hidden="true" />
                      영수증 {linkedReceiptCount}건
                    </span>
                    {log.photos.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Camera className="h-3 w-3" aria-hidden="true" />
                        사진 {log.photos.length}장
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Right Selected Session Editor */}
        <div className="lg:col-span-8">
          {selectedLog ? (
            <article className="print-sheet rounded-2xl border border-[#E2DFD5] bg-white p-6 shadow-2xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEECE4] pb-4">
                <div>
                  <span className="text-xs font-bold text-[#1E4D3B]">
                    제{selectedLog.sessionNumber}회차 활동록 편집
                  </span>
                  <h2 className="text-lg font-bold text-[#1C1B18] mt-0.5">
                    {selectedLog.topic || '정기 협의회'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteLog(selectedLog.id);
                    setSelectedLogId(null);
                  }}
                  className="no-print inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  이 회차 삭제
                </button>
              </div>

              {/* Meta grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div>
                  <label htmlFor={`${formId}-num`} className="block text-[11px] font-semibold text-[#5C5A52] mb-1">
                    회차
                  </label>
                  <input
                    id={`${formId}-num`}
                    type="number"
                    min={1}
                    value={selectedLog.sessionNumber}
                    onChange={(e) =>
                      onUpdateLog(selectedLog.id, (prev) => ({
                        ...prev,
                        sessionNumber: Math.max(1, Math.trunc(Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-full rounded-lg border border-[#D6D2C4] px-2.5 py-1.5 text-sm font-bold tabular-nums"
                  />
                </div>
                <div className="col-span-2 sm:col-span-2">
                  <label htmlFor={`${formId}-date`} className="block text-[11px] font-semibold text-[#5C5A52] mb-1">
                    <Calendar className="inline h-3 w-3 mr-1" aria-hidden="true" />
                    활동 일자
                  </label>
                  <input
                    id={`${formId}-date`}
                    type="date"
                    value={selectedLog.date}
                    onChange={(e) =>
                      onUpdateLog(selectedLog.id, (prev) => ({
                        ...prev,
                        date: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-[#D6D2C4] px-2.5 py-1.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor={`${formId}-start`} className="block text-[11px] font-semibold text-[#5C5A52] mb-1">
                    시작
                  </label>
                  <input
                    id={`${formId}-start`}
                    type="time"
                    value={selectedLog.startTime}
                    onChange={(e) =>
                      onUpdateLog(selectedLog.id, (prev) => ({
                        ...prev,
                        startTime: e.target.value,
                        durationHours: calcHoursBetween(e.target.value, prev.endTime),
                      }))
                    }
                    className="w-full rounded-lg border border-[#D6D2C4] px-2 py-1.5 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor={`${formId}-end`} className="block text-[11px] font-semibold text-[#5C5A52] mb-1">
                    종료
                  </label>
                  <input
                    id={`${formId}-end`}
                    type="time"
                    value={selectedLog.endTime}
                    onChange={(e) =>
                      onUpdateLog(selectedLog.id, (prev) => ({
                        ...prev,
                        endTime: e.target.value,
                        durationHours: calcHoursBetween(prev.startTime, e.target.value),
                      }))
                    }
                    className="w-full rounded-lg border border-[#D6D2C4] px-2 py-1.5 text-xs tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor={`${formId}-loc`} className="block text-[11px] font-semibold text-[#5C5A52] mb-1">
                    <MapPin className="inline h-3 w-3 mr-1" aria-hidden="true" />
                    활동 장소
                  </label>
                  <input
                    id={`${formId}-loc`}
                    type="text"
                    value={selectedLog.location}
                    onChange={(e) =>
                      onUpdateLog(selectedLog.id, (prev) => ({
                        ...prev,
                        location: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-[#D6D2C4] px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor={`${formId}-hours`} className="block text-[11px] font-semibold text-[#5C5A52] mb-1">
                    인정 이수시간 (시간)
                  </label>
                  <input
                    id={`${formId}-hours`}
                    type="number"
                    step={0.5}
                    min={0.5}
                    value={selectedLog.durationHours}
                    onChange={(e) =>
                      onUpdateLog(selectedLog.id, (prev) => ({
                        ...prev,
                        durationHours: Math.max(0.5, Number(e.target.value) || 0.5),
                      }))
                    }
                    className="w-full rounded-lg border border-[#D6D2C4] px-2.5 py-1.5 text-sm font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor={`${formId}-att`} className="block text-[11px] font-semibold text-[#5C5A52] mb-1">
                    참석 인원 (협의비 1인당 계산 기준)
                  </label>
                  <input
                    id={`${formId}-att`}
                    type="number"
                    min={1}
                    value={selectedLog.attendeeCount}
                    onChange={(e) =>
                      onUpdateLog(selectedLog.id, (prev) => ({
                        ...prev,
                        attendeeCount: Math.max(1, Math.trunc(Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-full rounded-lg border border-[#D6D2C4] px-2.5 py-1.5 text-sm font-bold text-[#1E4D3B] tabular-nums"
                  />
                </div>
              </div>

              {/* Local Member attendance checkboxes */}
              {config.members.length > 0 && (
                <fieldset className="rounded-xl border border-[#EEECE4] bg-[#FAF9F5] p-3">
                  <legend className="px-1 text-[11px] font-semibold text-[#5C5A52]">
                    참석 교원 체크 (로컬 명단 · .hwpx 활동록에만 결합)
                  </legend>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {config.members.map((m) => {
                      const checked = selectedLog.attendeeIds.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs cursor-pointer transition ${
                            checked
                              ? 'border-[#1E4D3B] bg-[#EAF1EE] font-semibold text-[#1E4D3B]'
                              : 'border-[#D6D2C4] bg-white text-[#5C5A52]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleAttendee(selectedLog, m.id)}
                            className="accent-[#1E4D3B]"
                          />
                          <span>{m.name || `(${m.role})`}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              {/* Quick raw memo + Audio-to-Log + Stage 1-B polish CTA */}
              <div className="rounded-xl border border-[#1E4D3B]/25 bg-[#F4F8F6] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor={`${formId}-rawmemo`} className="text-xs font-bold text-[#1E4D3B]">
                    간단 협의 메모 또는 음성 녹음 → 공문 활동록 자동 정리
                  </label>
                  <div className="no-print flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={transcribingId === selectedLog.id}
                      onClick={() => handleToggleRecording(selectedLog)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                        isRecording
                          ? 'bg-red-700 text-white animate-pulse'
                          : 'border border-[#1E4D3B]/30 bg-white text-[#1E4D3B] hover:bg-[#EAF1EE]'
                      }`}
                    >
                      {isRecording ? (
                        <>
                          <Square className="h-3 w-3" aria-hidden="true" />
                          <span>녹음 중지 &amp; 변환</span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>음성 녹음</span>
                        </>
                      )}
                    </button>

                    <label className="inline-flex items-center gap-1 rounded-lg border border-[#1E4D3B]/30 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1E4D3B] hover:bg-[#EAF1EE] cursor-pointer">
                      {transcribingId === selectedLog.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <FileAudio className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>녹음 파일 업로드</span>
                      <input
                        type="file"
                        accept="audio/*"
                        disabled={transcribingId === selectedLog.id}
                        onChange={(e) => handleAudioFileUpload(selectedLog, e)}
                        className="sr-only"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={polishingId === selectedLog.id || transcribingId === selectedLog.id}
                      onClick={() => handlePolishWithGemini(selectedLog)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4D3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163B2D] disabled:opacity-60 cursor-pointer"
                    >
                      {polishingId === selectedLog.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>메모 행정 문체 정리</span>
                    </button>
                  </div>
                </div>
                <textarea
                  id={`${formId}-rawmemo`}
                  rows={2}
                  value={selectedLog.rawMemo}
                  onChange={(e) =>
                    onUpdateLog(selectedLog.id, (prev) => ({
                      ...prev,
                      rawMemo: e.target.value,
                    }))
                  }
                  placeholder="예: 전원 참석. 과정중심평가 도서 2장 발제하고 5학년 과학 루브릭 같이 수정함. 다음 달 공개수업 적용 예정."
                  className="w-full rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs text-[#1C1B18]"
                />
              </div>

              {/* Polished official fields */}
              <div className="space-y-3">
                <div>
                  <label htmlFor={`${formId}-topic`} className="block text-xs font-bold text-[#1C1B18] mb-1">
                    협의 주제 (공문 제목)
                  </label>
                  <input
                    id={`${formId}-topic`}
                    type="text"
                    value={selectedLog.topic}
                    onChange={(e) =>
                      onUpdateLog(selectedLog.id, (prev) => ({
                        ...prev,
                        topic: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-sm font-semibold text-[#1C1B18]"
                  />
                </div>

                <div>
                  <label htmlFor={`${formId}-summary`} className="block text-xs font-bold text-[#1C1B18] mb-1">
                    활동 개요
                  </label>
                  <textarea
                    id={`${formId}-summary`}
                    rows={3}
                    value={selectedLog.formalSummary}
                    onChange={(e) =>
                      onUpdateLog(selectedLog.id, (prev) => ({
                        ...prev,
                        formalSummary: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-sm leading-relaxed text-[#1C1B18]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`${formId}-points`} className="block text-xs font-bold text-[#1C1B18] mb-1">
                      주요 논의 내용 <span className="font-normal text-[#5C5A52]">(줄바꿈 구분)</span>
                    </label>
                    <textarea
                      id={`${formId}-points`}
                      rows={4}
                      value={selectedLog.discussionPoints.join('\n')}
                      onChange={(e) =>
                        onUpdateLog(selectedLog.id, (prev) => ({
                          ...prev,
                          discussionPoints: e.target.value
                            .split('\n')
                            .filter((line) => line.trim() !== ''),
                        }))
                      }
                      className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-xs leading-relaxed text-[#1C1B18]"
                    />
                  </div>

                  <div>
                    <label htmlFor={`${formId}-actions`} className="block text-xs font-bold text-[#1C1B18] mb-1">
                      수업 적용 및 실천 과제 <span className="font-normal text-[#5C5A52]">(줄바꿈 구분)</span>
                    </label>
                    <textarea
                      id={`${formId}-actions`}
                      rows={4}
                      value={selectedLog.actionItems.join('\n')}
                      onChange={(e) =>
                        onUpdateLog(selectedLog.id, (prev) => ({
                          ...prev,
                          actionItems: e.target.value
                            .split('\n')
                            .filter((line) => line.trim() !== ''),
                        }))
                      }
                      className="w-full rounded-lg border border-[#D6D2C4] px-3 py-2 text-xs leading-relaxed text-[#1C1B18]"
                    />
                  </div>
                </div>
              </div>

              {/* Activity Photos Local Archive */}
              <div className="space-y-2.5 border-t border-[#EEECE4] pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#1C1B18]">
                    활동 증빙 사진 로컬 보관 ({selectedLog.photos.length}장)
                  </h3>
                  <label className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] cursor-pointer">
                    <Camera className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
                    <span>사진 첨부 (자동 압축)</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => handleAddPhotos(selectedLog.id, e)}
                      className="sr-only"
                    />
                  </label>
                </div>

                {selectedLog.photos.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {selectedLog.photos.map((photo) => (
                      <div
                        key={photo.id}
                        className="overflow-hidden rounded-xl border border-[#E2DFD5] bg-[#FAF9F5]"
                      >
                        <div className="relative aspect-[4/3] bg-black/5">
                          <img
                            src={photo.dataUrl}
                            alt={photo.caption || '활동 사진'}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateLog(selectedLog.id, (prev) => ({
                                ...prev,
                                photos: prev.photos.filter((p) => p.id !== photo.id),
                              }))
                            }
                            aria-label="사진 삭제"
                            className="no-print absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-white hover:bg-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                        <div className="p-2">
                          <input
                            type="text"
                            value={photo.caption}
                            onChange={(e) =>
                              onUpdateLog(selectedLog.id, (prev) => ({
                                ...prev,
                                photos: prev.photos.map((p) =>
                                  p.id === photo.id ? { ...p, caption: e.target.value } : p,
                                ),
                              }))
                            }
                            placeholder="사진 설명 입력"
                            className="w-full rounded border border-[#E2DFD5] bg-white px-2 py-1 text-[11px]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ) : (
            <div className="rounded-2xl border border-[#E2DFD5] bg-white p-12 text-center text-sm text-[#5C5A52]">
              왼쪽 타임라인에서 회차를 선택하거나 새 활동 기록을 추가해 주세요.
            </div>
          )}
        </div>
      </div>

      {/* Member Cumulative Training Hours & 80% Attendance Ledger */}
      <MemberHoursCard audit={audit} />
    </div>
  );
}
