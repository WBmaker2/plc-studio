import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { createSampleWorkspace } from '../data/sampleWorkspace';
import { auditPlcBudget } from '../services/budget/plcBudgetEngine';
import {
  buildPlcPackageZip,
  buildSingleHwpx,
  type PlcDocumentType,
} from '../services/hwpx/plcHwpxBuilder';
import { A4_CONTENT_WIDTH } from '../services/hwpx/templates/hwpxPrimitives';

// 1x1 최소 유효 JPEG Data URL (BinData 임베딩 테스트용)
const TINY_JPEG_DATA_URL =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

/**
 * ZIP Local File Header(PK\x03\x04)에서 첫 번째 엔트리의 파일명과 압축 방식(0=STORE)을 바이너리 레벨로 직접 검사
 */
function inspectFirstZipEntry(bytes: Uint8Array): {
  signatureValid: boolean;
  compressionMethod: number;
  filename: string;
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sig = view.getUint32(0, true);
  const compressionMethod = view.getUint16(8, true);
  const nameLen = view.getUint16(26, true);
  const filename = new TextDecoder('utf-8').decode(bytes.subarray(30, 30 + nameLen));
  return {
    signatureValid: sig === 0x04034b50,
    compressionMethod,
    filename,
  };
}

/**
 * section0.xml 내 모든 <hp:tbl>의 각 행(<hp:tr>) 셀 너비 합이 A4 본문 가용 너비(48190 HWPUNIT)와 정확히 일치하는지 검증
 */
function assertAllTableRowWidthsMatch(sectionXml: string): void {
  const rowMatches = sectionXml.match(/<hp:tr>[\s\S]*?<\/hp:tr>/g) ?? [];
  expect(rowMatches.length).toBeGreaterThan(0);

  for (const rowXml of rowMatches) {
    const widths = Array.from(rowXml.matchAll(/<hp:cellSz width="(\d+)"/g)).map((m) =>
      Number(m[1]),
    );
    const sum = widths.reduce((acc, w) => acc + w, 0);
    expect(sum).toBe(A4_CONTENT_WIDTH);
  }
}

describe('plcHwpxBuilder (5종 .hwpx + BinData 이미지 임베딩 + 결재란)', () => {
  it('5종 .hwpx 문서 모두 mimetype 무압축(STORE) 최우선 배치, 표 열 너비(48190), 결재란, XML 이스케이프를 만족한다', async () => {
    const sample = createSampleWorkspace();
    sample.config.communityName = 'AI & 에듀테크 <수업> "연구회"';
    sample.receipts[0]!.merchantName = '교보 & 문고 <광화문>';
    sample.receipts[0]!.maskedImageDataUrl = TINY_JPEG_DATA_URL;
    sample.logs[0]!.photos = [
      {
        id: 'ph-1',
        dataUrl: TINY_JPEG_DATA_URL,
        caption: '1회차 발대식 협의 장면',
        width: 800,
        height: 600,
      },
    ];

    const audit = auditPlcBudget(
      sample.config.budgetRules,
      sample.logs,
      sample.receipts,
      sample.config.members,
    );
    const docTypes: PlcDocumentType[] = ['plan', 'logs', 'budget', 'report', 'evidence'];

    for (const docType of docTypes) {
      const built = await buildSingleHwpx(docType, sample, audit);

      // 1) 바이너리 ZIP 첫 엔트리: mimetype & compressionMethod === 0 (STORE)
      const firstEntry = inspectFirstZipEntry(built.bytes);
      expect(firstEntry.signatureValid).toBe(true);
      expect(firstEntry.filename).toBe('mimetype');
      expect(firstEntry.compressionMethod).toBe(0);

      // 2) 필수 OWPML 패키지 파일 검증
      const zip = await JSZip.loadAsync(built.bytes);
      expect(await zip.file('mimetype')?.async('string')).toBe('application/hwp+zip');
      expect(zip.file('META-INF/container.xml')).not.toBeNull();
      expect(zip.file('Contents/content.hpf')).not.toBeNull();
      expect(zip.file('Contents/header.xml')).not.toBeNull();
      expect(zip.file('Contents/section0.xml')).not.toBeNull();

      // 3) section0.xml 특수문자 이스케이프, 결재란, 표 너비 합산 검증
      const sectionXml = (await zip.file('Contents/section0.xml')?.async('string')) ?? '';
      expect(sectionXml).toContain('AI &amp; 에듀테크 &lt;수업&gt; &quot;연구회&quot;');
      expect(sectionXml).not.toContain('<수업>');
      expect(sectionXml).toContain('교장');
      assertAllTableRowWidthsMatch(sectionXml);
    }
  });

  it('활동록과 영수증 증빙철 .hwpx에 실제 BinData 이미지와 <hp:pic> 및 content.hpf manifest가 임베딩된다', async () => {
    const sample = createSampleWorkspace();
    sample.logs[0]!.photos = [
      {
        id: 'ph-1',
        dataUrl: TINY_JPEG_DATA_URL,
        caption: '수업 나눔 현장',
        width: 800,
        height: 600,
      },
    ];
    sample.receipts[0]!.maskedImageDataUrl = TINY_JPEG_DATA_URL;
    sample.receipts[1]!.maskedImageDataUrl = TINY_JPEG_DATA_URL;

    const audit = auditPlcBudget(
      sample.config.budgetRules,
      sample.logs,
      sample.receipts,
      sample.config.members,
    );

    const logsHwpx = await buildSingleHwpx('logs', sample, audit);
    expect(logsHwpx.embeddedImageCount).toBe(1);
    const logsZip = await JSZip.loadAsync(logsHwpx.bytes);
    expect(logsZip.file('BinData/img1.jpg')).not.toBeNull();
    expect(await logsZip.file('Contents/content.hpf')?.async('string')).toContain('BinData/img1.jpg');
    expect(logsHwpx.sectionXml).toContain('<hp:pic');
    expect(logsHwpx.sectionXml).toContain('binaryItemIDRef="img1"');
    expect(logsHwpx.sectionXml).toContain('pageBreak="1"');

    const evidenceHwpx = await buildSingleHwpx('evidence', sample, audit);
    expect(evidenceHwpx.embeddedImageCount).toBe(2);
    const evZip = await JSZip.loadAsync(evidenceHwpx.bytes);
    expect(evZip.file('BinData/img1.jpg')).not.toBeNull();
    expect(evZip.file('BinData/img2.jpg')).not.toBeNull();
    expect(evidenceHwpx.sectionXml).toContain('binaryItemIDRef="img2"');
  });

  it('결과보고서 .hwpx에 회원별 누적 이수시간표가 포함되고, 일괄 ZIP에 5개 .hwpx + 1개 CSV가 포함된다', async () => {
    const sample = createSampleWorkspace();
    const audit = auditPlcBudget(
      sample.config.budgetRules,
      sample.logs,
      sample.receipts,
      sample.config.members,
    );

    const reportHwpx = await buildSingleHwpx('report', sample, audit);
    expect(reportHwpx.sectionXml).toContain('회원별 누적 이수시간');
    expect(reportHwpx.sectionXml).toContain('김민지');
    expect(reportHwpx.sectionXml).toContain('이수 충족');

    const pkg = await buildPlcPackageZip(sample, audit);
    const outerZip = await JSZip.loadAsync(pkg.bytes);
    const fileNames = Object.keys(outerZip.files);

    expect(fileNames.filter((n) => n.endsWith('.hwpx'))).toHaveLength(5);
    expect(fileNames.filter((n) => n.endsWith('.csv'))).toHaveLength(1);

    for (const hwpxName of fileNames.filter((n) => n.endsWith('.hwpx'))) {
      const innerBytes = await outerZip.file(hwpxName)!.async('uint8array');
      const firstEntry = inspectFirstZipEntry(innerBytes);
      expect(firstEntry.filename).toBe('mimetype');
      expect(firstEntry.compressionMethod).toBe(0);
    }
  });
});
