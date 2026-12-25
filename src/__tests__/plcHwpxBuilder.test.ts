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

describe('plcHwpxBuilder', () => {
  it('4종 .hwpx 문서 모두 mimetype 무압축(STORE) 최우선 배치, 표 열 너비(48190), XML 이스케이프를 만족한다', async () => {
    const sample = createSampleWorkspace();
    // XML 특수문자 이스케이프 테스트용 문자열 주입
    sample.config.communityName = 'AI & 에듀테크 <수업> "연구회"';
    sample.receipts[0]!.merchantName = '교보 & 문고 <광화문>';

    const audit = auditPlcBudget(sample.config.budgetRules, sample.logs, sample.receipts);
    const docTypes: PlcDocumentType[] = ['plan', 'logs', 'budget', 'report'];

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

      // 3) section0.xml 특수문자 이스케이프 및 표 너비 합산 검증
      const sectionXml = (await zip.file('Contents/section0.xml')?.async('string')) ?? '';
      expect(sectionXml).toContain('AI &amp; 에듀테크 &lt;수업&gt; &quot;연구회&quot;');
      expect(sectionXml).not.toContain('<수업>');
      assertAllTableRowWidthsMatch(sectionXml);
    }
  });

  it('계획서와 활동록 .hwpx에 로컬 회원 실명이 결합되며, 활동록 2회차부터 페이지 나누기(pageBreak="1")가 적용된다', async () => {
    const sample = createSampleWorkspace();
    const audit = auditPlcBudget(sample.config.budgetRules, sample.logs, sample.receipts);

    const planHwpx = await buildSingleHwpx('plan', sample, audit);
    expect(planHwpx.sectionXml).toContain('김민지');
    expect(planHwpx.sectionXml).toContain('이준호');

    const logsHwpx = await buildSingleHwpx('logs', sample, audit);
    expect(logsHwpx.sectionXml).toContain('김민지');
    expect(logsHwpx.sectionXml).toContain('pageBreak="1"');
  });

  it('4종 전체 일괄 ZIP 패키지에 4개 .hwpx와 1개 에듀파인 CSV가 모두 정상 포함된다', async () => {
    const sample = createSampleWorkspace();
    const audit = auditPlcBudget(sample.config.budgetRules, sample.logs, sample.receipts);

    const pkg = await buildPlcPackageZip(sample, audit);
    const outerZip = await JSZip.loadAsync(pkg.bytes);
    const fileNames = Object.keys(outerZip.files);

    expect(fileNames.filter((n) => n.endsWith('.hwpx'))).toHaveLength(4);
    expect(fileNames.filter((n) => n.endsWith('.csv'))).toHaveLength(1);

    // 각 내부 .hwpx도 무결한 HWPX ZIP인지 검증
    for (const hwpxName of fileNames.filter((n) => n.endsWith('.hwpx'))) {
      const innerBytes = await outerZip.file(hwpxName)!.async('uint8array');
      const firstEntry = inspectFirstZipEntry(innerBytes);
      expect(firstEntry.filename).toBe('mimetype');
      expect(firstEntry.compressionMethod).toBe(0);
    }
  });
});
