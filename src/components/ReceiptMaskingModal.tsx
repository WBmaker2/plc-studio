import { useEffect, useId, useRef, useState } from 'react';
import {
  ImagePlus,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ocrReceiptBatch } from '../services/gemini/plcPipeline';
import {
  getDefaultReceiptMasks,
  readFileAsDataUrl,
  RECEIPT_MASK_PRESETS,
  renderMaskedReceiptImage,
  type ReceiptMaskPresetId,
} from '../services/privacy/receiptCanvasMasker';
import type { ActivitySessionLog, MaskRect, ParsedReceipt } from '../types/plc';

interface PendingReceiptFile {
  id: string;
  fileName: string;
  previewDataUrl: string;
  sessionId: string;
  masks: MaskRect[];
}

interface ReceiptMaskingModalProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  logs: ActivitySessionLog[];
  onAddReceipts: (receipts: ParsedReceipt[]) => void;
  onOpenApiKeyModal: () => void;
}

export function ReceiptMaskingModal({
  open,
  onClose,
  apiKey,
  logs,
  onAddReceipts,
  onOpenApiKeyModal,
}: ReceiptMaskingModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const stageRef = useRef<HTMLDivElement>(null);

  const [queue, setQueue] = useState<PendingReceiptFile[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setErrorText(null);
      setProgressText('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const selectedItem = queue.find((q) => q.id === selectedId) ?? queue[0] ?? null;

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const defaultSessionId = logs[logs.length - 1]?.id ?? '';
    const loaded: PendingReceiptFile[] = [];

    try {
      setErrorText(null);
      for (const file of files) {
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        if (isPdf) {
          setProgressText(`PDF 전자영수증(${file.name})을 로컬 Canvas 이미지로 변환 중...`);
          const { renderPdfReceiptToImages } = await import(
            '../services/privacy/pdfReceiptRenderer'
          );
          const pages = await renderPdfReceiptToImages(file, 3);
          for (const page of pages) {
            loaded.push({
              id: `rcpt-pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              fileName: page.fileName,
              previewDataUrl: page.previewDataUrl,
              sessionId: defaultSessionId,
              masks: getDefaultReceiptMasks('online_invoice'),
            });
          }
        } else {
          const dataUrl = await readFileAsDataUrl(file);
          loaded.push({
            id: `rcpt-up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            fileName: file.name,
            previewDataUrl: dataUrl,
            sessionId: defaultSessionId,
            masks: getDefaultReceiptMasks('card_slip'),
          });
        }
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : '영수증/PDF 파일을 불러오는 중 오류가 발생했습니다.',
      );
    } finally {
      setProgressText('');
    }

    setQueue((prev) => [...prev, ...loaded]);
    if (!selectedId && loaded[0]) {
      setSelectedId(loaded[0].id);
    }
    e.target.value = '';
  };

  const getNormalizedCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!selectedItem) return;
    const pt = getNormalizedCoords(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragStart(pt);
    setDragCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart) return;
    const pt = getNormalizedCoords(e);
    if (pt) setDragCurrent(pt);
  };

  const handlePointerUp = () => {
    if (!dragStart || !dragCurrent || !selectedItem) {
      setDragStart(null);
      setDragCurrent(null);
      return;
    }
    const x = Math.min(dragStart.x, dragCurrent.x);
    const y = Math.min(dragStart.y, dragCurrent.y);
    const width = Math.abs(dragCurrent.x - dragStart.x);
    const height = Math.abs(dragCurrent.y - dragStart.y);

    if (width >= 0.03 && height >= 0.02) {
      setQueue((prev) =>
        prev.map((item) =>
          item.id === selectedItem.id
            ? { ...item, masks: [...item.masks, { x, y, width, height }] }
            : item,
        ),
      );
    }
    setDragStart(null);
    setDragCurrent(null);
  };

  const removeMaskAt = (itemId: string, maskIdx: number) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, masks: item.masks.filter((_, idx) => idx !== maskIdx) }
          : item,
      ),
    );
  };

  const applyMaskPreset = (itemId: string, presetId: ReceiptMaskPresetId) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, masks: getDefaultReceiptMasks(presetId) } : item,
      ),
    );
  };

  const updateItemSession = (itemId: string, sessionId: string) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, sessionId } : item)),
    );
  };

  const removeQueueItem = (itemId: string) => {
    setQueue((prev) => {
      const next = prev.filter((item) => item.id !== itemId);
      if (selectedId === itemId) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleRunMaskedOcr = async (manualOnly: boolean) => {
    if (queue.length === 0) return;
    if (!manualOnly && !apiKey.trim()) {
      setErrorText('Gemini API 키가 설정되지 않았습니다. 먼저 API 키를 입력하거나 [마스킹만 적용해 수동 입력]을 선택해 주세요.');
      return;
    }

    setIsProcessing(true);
    setErrorText(null);

    try {
      setProgressText('로컬 Canvas에서 카드번호·결제자 가림막 픽셀을 영구 마스킹하고 1600px로 압축 중...');
      const maskedResults = await Promise.all(
        queue.map(async (item) => {
          const rendered = await renderMaskedReceiptImage(item.previewDataUrl, item.masks);
          const session = logs.find((l) => l.id === item.sessionId);
          return {
            item,
            rendered,
            sessionLabel: session
              ? `${session.sessionNumber}회차 (${session.date}, 참석 ${session.attendeeCount}명)`
              : '연동 활동 미지정',
          };
        }),
      );

      if (manualOnly) {
        const manualReceipts: ParsedReceipt[] = maskedResults.map(({ item, rendered }) => ({
          id: `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sessionId: item.sessionId || undefined,
          receiptDate: new Date().toISOString().slice(0, 10),
          merchantName: item.fileName.replace(/\.[^.]+$/, '') || '직접 입력 영수증',
          budgetCategory: 'OTHER',
          items: [{ name: '세부 품목 입력', quantity: 1, unitPrice: 0, lineTotal: 0 }],
          totalAmount: 0,
          ocrConfidence: 'LOW_CHECK_NEEDED',
          maskedImageDataUrl: rendered.dataUrl,
          memo: '로컬 마스킹 완료 (금액 직접 입력 필요)',
          verified: false,
          createdAt: new Date().toISOString(),
        }));
        onAddReceipts(manualReceipts);
        setQueue([]);
        setSelectedId(null);
        dialogRef.current?.close();
        return;
      }

      const ocrBatch = await ocrReceiptBatch(
        apiKey,
        maskedResults.map(({ item, rendered, sessionLabel }) => ({
          receiptId: item.id,
          sessionLabel,
          maskedBase64Jpeg: rendered.base64Jpeg,
        })),
        (msg) => setProgressText(msg),
      );

      const byId = new Map(ocrBatch.receipts.map((r) => [r.receiptId, r]));
      const createdReceipts: ParsedReceipt[] = maskedResults.map(({ item, rendered }) => {
        const parsed = byId.get(item.id);
        return {
          id: `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sessionId: item.sessionId || undefined,
          receiptDate: parsed?.receiptDate ?? new Date().toISOString().slice(0, 10),
          merchantName: parsed?.merchantName ?? item.fileName,
          budgetCategory: parsed?.budgetCategory ?? 'OTHER',
          items: parsed?.items ?? [],
          totalAmount: parsed?.totalAmount ?? 0,
          ocrConfidence: parsed?.ocrConfidence ?? 'LOW_CHECK_NEEDED',
          maskedImageDataUrl: rendered.dataUrl,
          memo: parsed?.notes ?? '',
          verified: parsed?.ocrConfidence === 'HIGH',
          createdAt: new Date().toISOString(),
        };
      });

      onAddReceipts(createdReceipts);
      setQueue([]);
      setSelectedId(null);
      dialogRef.current?.close();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : '영수증 처리 중 오류가 발생했습니다.');
    } finally {
      setIsProcessing(false);
      setProgressText('');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      style={{ maxWidth: 'min(95vw, 960px)' }}
    >
      <div className="w-[min(95vw,960px)] rounded-2xl border border-[#E2DFD5] bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#EEECE4] px-6 py-4 bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#1E4D3B]" aria-hidden="true" />
            <h1 id={titleId} className="text-base font-bold text-[#1C1B18]">
              영수증 카드번호 로컬 마스킹 &amp; 다건 배치 OCR
            </h1>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="닫기"
            disabled={isProcessing}
            className="rounded-lg p-1.5 text-[#5C5A52] hover:bg-[#EEECE4] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[78dvh] overflow-y-auto p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
            <div className="flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#1E4D3B] mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                <strong>결제정보 보호 원칙:</strong> 업로드한 영수증 위에 마우스로 드래그해 카드번호·승인번호·결제자 성명을 가리세요.
                로컬 HTML5 Canvas가 해당 픽셀을 <strong>완전히 검게 덮어쓴 뒤</strong>에만 Gemini로 전송합니다.
              </p>
            </div>
            <label className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-[#1E4D3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163B2D] cursor-pointer">
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>영수증 사진 / PDF 추가</span>
              <input
                type="file"
                accept="image/*,application/pdf,.pdf"
                multiple
                onChange={handleFilesSelected}
                className="sr-only"
              />
            </label>
          </div>

          {errorText && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
            >
              <span>{errorText}</span>
              {!apiKey.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    dialogRef.current?.close();
                    onOpenApiKeyModal();
                  }}
                  className="rounded-md bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                >
                  API 키 입력하기
                </button>
              )}
            </div>
          )}

          {queue.length === 0 ? (
            <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#D6D2C4] bg-[#FAF9F5] py-14 text-center hover:border-[#1E4D3B] cursor-pointer transition">
              <ImagePlus className="h-9 w-9 text-[#5C5A52]" aria-hidden="true" />
              <span className="text-sm font-semibold text-[#1C1B18]">
                영수증 사진 또는 PDF 전자영수증·거래명세서를 선택하세요 (다건 가능)
              </span>
              <span className="text-xs text-[#5C5A52]">
                PDF도 로컬 Canvas로 변환해 카드번호·주문자 영역을 안전하게 마스킹한 뒤 OCR 판독합니다.
              </span>
              <input
                type="file"
                accept="image/*,application/pdf,.pdf"
                multiple
                onChange={handleFilesSelected}
                className="sr-only"
              />
            </label>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left queue list */}
              <div className="lg:col-span-4 space-y-2">
                <div className="text-xs font-semibold text-[#5C5A52]">
                  업로드 대기열 ({queue.length}장)
                </div>
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {queue.map((item, idx) => {
                    const isSelected = selectedItem?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl border p-2.5 transition ${
                          isSelected
                            ? 'border-[#1E4D3B] bg-[#EAF1EE]/50'
                            : 'border-[#E2DFD5] bg-white hover:bg-[#FAF9F5]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedId(item.id)}
                            className="flex flex-1 items-center gap-2.5 text-left min-w-0 cursor-pointer"
                          >
                            <img
                              src={item.previewDataUrl}
                              alt={item.fileName}
                              className="h-12 w-10 shrink-0 rounded object-cover border border-[#E2DFD5]"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#1C1B18]">
                                {idx + 1}. {item.fileName}
                              </p>
                              <p className="text-[11px] text-[#5C5A52]">
                                가림막 {item.masks.length}개 적용됨
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeQueueItem(item.id)}
                            aria-label={`${item.fileName} 제거`}
                            className="rounded p-1 text-[#5C5A52] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="mt-2">
                          <label className="sr-only" htmlFor={`session-${item.id}`}>
                            연동 활동 선택
                          </label>
                          <select
                            id={`session-${item.id}`}
                            value={item.sessionId}
                            onChange={(e) => updateItemSession(item.id, e.target.value)}
                            className="w-full rounded-md border border-[#D6D2C4] bg-white px-2 py-1 text-[11px] text-[#1C1B18]"
                          >
                            <option value="">연동 활동록 없음 (직접 인원 지정)</option>
                            {logs.map((log) => (
                              <option key={log.id} value={log.id}>
                                {log.sessionNumber}회차 ({log.date}, {log.attendeeCount}명)
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right interactive masking canvas */}
              {selectedItem && (
                <div className="lg:col-span-8 space-y-2.5">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1C1B18]">
                        이미지 위를 드래그해 추가 마스킹 · 영수증 유형별 프리셋 선택
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {RECEIPT_MASK_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.description}
                          onClick={() => applyMaskPreset(selectedItem.id, preset.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D6D2C4] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1C1B18] hover:border-[#1E4D3B] hover:bg-[#EAF1EE]/50 cursor-pointer"
                        >
                          {preset.id === 'card_slip' && (
                            <RotateCcw className="h-3 w-3 text-[#1E4D3B]" aria-hidden="true" />
                          )}
                          <span>{preset.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-center rounded-xl border border-[#E2DFD5] bg-[#1C1B18]/5 p-3">
                    <div
                      ref={stageRef}
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      className="relative inline-block max-h-[380px] select-none touch-none cursor-crosshair overflow-hidden rounded-lg shadow-sm"
                    >
                      <img
                        src={selectedItem.previewDataUrl}
                        alt="영수증 마스킹 편집 미리보기"
                        draggable={false}
                        className="block max-h-[380px] w-auto object-contain"
                      />

                      {selectedItem.masks.map((mask, idx) => (
                        <div
                          key={`${mask.x}-${mask.y}-${idx}`}
                          style={{
                            left: `${mask.x * 100}%`,
                            top: `${mask.y * 100}%`,
                            width: `${mask.width * 100}%`,
                            height: `${mask.height * 100}%`,
                          }}
                          className="absolute flex items-center justify-center bg-black/95 border border-emerald-400/70 text-[10px] font-semibold text-white"
                        >
                          <span className="pointer-events-none truncate px-1">
                            결제정보 마스킹됨
                          </span>
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              removeMaskAt(selectedItem.id, idx);
                            }}
                            aria-label={`가림막 ${idx + 1} 삭제`}
                            className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] text-white shadow cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      ))}

                      {dragStart && dragCurrent && (
                        <div
                          style={{
                            left: `${Math.min(dragStart.x, dragCurrent.x) * 100}%`,
                            top: `${Math.min(dragStart.y, dragCurrent.y) * 100}%`,
                            width: `${Math.abs(dragCurrent.x - dragStart.x) * 100}%`,
                            height: `${Math.abs(dragCurrent.y - dragStart.y) * 100}%`,
                          }}
                          className="pointer-events-none absolute border-2 border-dashed border-emerald-400 bg-black/60"
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEECE4] pt-4">
            <div className="text-xs text-[#5C5A52]">
              {isProcessing ? (
                <span className="inline-flex items-center gap-2 font-medium text-[#1E4D3B]">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {progressText}
                </span>
              ) : (
                <span>최대 1600px 자동 압축 · 3~5장씩 배치 OCR 처리</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={queue.length === 0 || isProcessing}
                onClick={() => handleRunMaskedOcr(true)}
                className="rounded-lg border border-[#D6D2C4] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] disabled:opacity-50 cursor-pointer"
              >
                마스킹만 적용해 수동 입력
              </button>
              <button
                type="button"
                disabled={queue.length === 0 || isProcessing}
                onClick={() => handleRunMaskedOcr(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4D3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B2D] disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>마스킹 적용 &amp; Gemini 배치 OCR ({queue.length}장)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
