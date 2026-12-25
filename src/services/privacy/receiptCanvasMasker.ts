import type { MaskRect } from '../../types/plc';

export interface MaskedImageResult {
  dataUrl: string;
  base64Jpeg: string;
  width: number;
  height: number;
  byteSize: number;
}

/**
 * 한국 법인카드·학교카드 영수증의 하단부(카드번호·승인번호·결제자 성명)에 대한 기본 가림막 영역.
 * 사용자가 모달에서 자유롭게 위치/크기를 조정하거나 새 가림막을 추가/삭제할 수 있습니다.
 */
export function getDefaultReceiptMasks(): MaskRect[] {
  return [
    {
      x: 0.05,
      y: 0.72,
      width: 0.9,
      height: 0.14,
    },
  ];
}

function loadImageFromFile(file: File | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`이미지를 불러올 수 없습니다: ${String(err)}`));
    };
    img.src = objectUrl;
  });
}

function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지 디코딩에 실패했습니다.'));
    img.src = dataUrl;
  });
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

/**
 * 영수증 원본을 최대 1600px로 축소하고, 지정된 정규화 사각형 영역을 불투명 흑색 가림막으로
 * 픽셀 수준에서 덮어씌운 뒤 JPEG(품질 자동 조절)로 반환합니다.
 * 원본 이미지나 카드번호 픽셀은 API로 전송되지 않습니다.
 */
export async function renderMaskedReceiptImage(
  source: File | Blob | string,
  masks: MaskRect[],
  options: { maxDimension?: number; initialQuality?: number; maxBytes?: number } = {},
): Promise<MaskedImageResult> {
  const maxDimension = options.maxDimension ?? 1600;
  const maxBytes = options.maxBytes ?? 450_000; // 배치 3~5장 < 2MB 보장
  const img =
    typeof source === 'string'
      ? await loadImageFromDataUrl(source)
      : await loadImageFromFile(source);

  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('브라우저 Canvas 2D 컨텍스트를 초기화할 수 없습니다.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  // 민감 영역 픽셀 영구 덮어쓰기 (카드번호 · 승인번호 · 결제자 성명 차단)
  for (const rect of masks) {
    const rx = Math.max(0, Math.round(rect.x * width));
    const ry = Math.max(0, Math.round(rect.y * height));
    const rw = Math.max(4, Math.round(rect.width * width));
    const rh = Math.max(4, Math.round(rect.height * height));

    ctx.fillStyle = '#111111';
    ctx.fillRect(rx, ry, rw, rh);

    ctx.fillStyle = '#E5E7EB';
    const fontSize = Math.max(11, Math.min(18, Math.round(rh * 0.35)));
    ctx.font = `600 ${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('결제정보 마스킹됨', rx + rw / 2, ry + rh / 2);
  }

  let quality = options.initialQuality ?? 0.84;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  let base64Jpeg = dataUrl.split(',')[1] ?? '';
  let byteSize = estimateBase64Bytes(base64Jpeg);

  while (byteSize > maxBytes && quality > 0.45) {
    quality = Math.max(0.45, quality - 0.1);
    dataUrl = canvas.toDataURL('image/jpeg', quality);
    base64Jpeg = dataUrl.split(',')[1] ?? '';
    byteSize = estimateBase64Bytes(base64Jpeg);
  }

  return {
    dataUrl,
    base64Jpeg,
    width,
    height,
    byteSize,
  };
}

/**
 * 활동 사진을 IndexedDB 로컬 보관에 적합한 해상도(최대 1280px)로 압축합니다.
 */
export async function compressActivityPhoto(
  file: File,
  maxDimension = 1280,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageFromFile(file);
  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D 컨텍스트를 초기화할 수 없습니다.');
  }

  ctx.drawImage(img, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  return { dataUrl, width, height };
}

/**
 * 로컬 미리보기용 파일 -> Data URL 변환
 */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('파일을 읽는 중 오류가 발생했습니다.'));
    reader.readAsDataURL(file);
  });
}
