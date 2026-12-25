export interface RenderedPdfPage {
  pageNumber: number;
  fileName: string;
  previewDataUrl: string;
}

/**
 * 교보문고·예스24·에듀테크몰 등의 PDF 전자영수증/거래명세서를 브라우저 로컬 Canvas로 렌더링합니다.
 * pdfjs-dist는 동적 import로만 로드되어 초기 번들에 영향을 주지 않습니다.
 */
export async function renderPdfReceiptToImages(
  file: File,
  maxPages = 3,
): Promise<RenderedPdfPage[]> {
  const [pdfjs, workerUrlMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  pdfjs.GlobalWorkerOptions.workerSrc = workerUrlMod.default;

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const pageLimit = Math.min(pdf.numPages, maxPages);
  const results: RenderedPdfPage[] = [];
  const baseName = file.name.replace(/\.pdf$/i, '');

  for (let pageNum = 1; pageNum <= pageLimit; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.8 });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('PDF 렌더링용 Canvas 컨텍스트를 초기화할 수 없습니다.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    const previewDataUrl = canvas.toDataURL('image/jpeg', 0.88);
    results.push({
      pageNumber: pageNum,
      fileName: pageLimit > 1 ? `${baseName}_p${pageNum}.jpg` : `${baseName}.jpg`,
      previewDataUrl,
    });
  }

  return results;
}
