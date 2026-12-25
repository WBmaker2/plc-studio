import JSZip from 'jszip';
import type { BudgetAuditReport, PlcWorkspaceData } from '../../types/plc';
import { buildSettlementCsv } from '../budget/settlementCsvExporter';
import { buildBudgetSectionXml } from './templates/budgetSectionXml';
import { buildContainerXml, buildManifestXml, buildVersionXml } from './templates/containerXml';
import { buildContentHpf } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';
import { buildLogSectionXml } from './templates/logSectionXml';
import { buildPlanSectionXml } from './templates/planSectionXml';
import { buildReportSectionXml } from './templates/reportSectionXml';
import { sanitizeFilename } from './xmlEscape';

export type PlcDocumentType = 'plan' | 'logs' | 'budget' | 'report';

export interface BuiltHwpxFile {
  docType: PlcDocumentType;
  filename: string;
  title: string;
  sectionXml: string;
  bytes: Uint8Array;
}

const HWPX_MIMETYPE = 'application/hwp+zip';

/**
 * OWPML (KS X 6101) 표준 규격 .hwpx 바이너리 생성기
 * - `mimetype` 파일은 반드시 ZIP 최우선 엔트리 + 무압축(STORE)으로 배치
 */
async function packHwpxZip(title: string, sectionXml: string): Promise<Uint8Array> {
  const zip = new JSZip();

  // MANDATORY: mimetype MUST be first and uncompressed (STORE)
  zip.file('mimetype', HWPX_MIMETYPE, { compression: 'STORE' });
  zip.file('version.xml', buildVersionXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/container.xml', buildContainerXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/manifest.xml', buildManifestXml(), { compression: 'DEFLATE' });
  zip.file('Contents/content.hpf', buildContentHpf(title), { compression: 'DEFLATE' });
  zip.file('Contents/header.xml', buildHeaderXml(), { compression: 'DEFLATE' });
  zip.file('Contents/section0.xml', sectionXml, { compression: 'DEFLATE' });

  return zip.generateAsync({
    type: 'uint8array',
    mimeType: HWPX_MIMETYPE,
    compressionOptions: { level: 6 },
  });
}

export async function buildSingleHwpx(
  docType: PlcDocumentType,
  workspace: PlcWorkspaceData,
  audit: BudgetAuditReport,
): Promise<BuiltHwpxFile> {
  const year = workspace.config.academicYear;
  const baseName = sanitizeFilename(workspace.config.communityName || '전학공');

  switch (docType) {
    case 'plan': {
      const title = `${year}학년도 전문적 학습공동체 운영계획서`;
      const sectionXml = buildPlanSectionXml(workspace);
      const bytes = await packHwpxZip(title, sectionXml);
      return {
        docType,
        filename: `1_전학공_운영계획서_${baseName}.hwpx`,
        title,
        sectionXml,
        bytes,
      };
    }
    case 'logs': {
      const title = `${year}학년도 전문적 학습공동체 월별 활동록`;
      const sectionXml = buildLogSectionXml(workspace);
      const bytes = await packHwpxZip(title, sectionXml);
      return {
        docType,
        filename: `2_월별_활동록_모음_${baseName}.hwpx`,
        title,
        sectionXml,
        bytes,
      };
    }
    case 'budget': {
      const title = `${year}학년도 전문적 학습공동체 지원금 예산 정산서`;
      const sectionXml = buildBudgetSectionXml(workspace, audit);
      const bytes = await packHwpxZip(title, sectionXml);
      return {
        docType,
        filename: `3_지원금_예산정산서_${baseName}.hwpx`,
        title,
        sectionXml,
        bytes,
      };
    }
    case 'report': {
      const title = `${year}학년도 전문적 학습공동체 운영 결과보고서`;
      const sectionXml = buildReportSectionXml(workspace, audit);
      const bytes = await packHwpxZip(title, sectionXml);
      return {
        docType,
        filename: `4_연말_운영결과보고서_${baseName}.hwpx`,
        title,
        sectionXml,
        bytes,
      };
    }
  }
}

export async function buildPlcPackageZip(
  workspace: PlcWorkspaceData,
  audit: BudgetAuditReport,
): Promise<{ filename: string; bytes: Uint8Array; files: BuiltHwpxFile[] }> {
  const docTypes: PlcDocumentType[] = ['plan', 'logs', 'budget', 'report'];
  const files = await Promise.all(
    docTypes.map((docType) => buildSingleHwpx(docType, workspace, audit)),
  );

  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.filename, file.bytes, { compression: 'STORE' });
  }

  const baseName = sanitizeFilename(workspace.config.communityName || '전학공');
  const csvContent = buildSettlementCsv(workspace, audit);
  zip.file(`5_에듀파인_예산정산서_${baseName}.csv`, csvContent, { compression: 'DEFLATE' });

  const bytes = await zip.generateAsync({ type: 'uint8array' });
  return {
    filename: `PLCStudio_${workspace.config.academicYear}_${baseName}_4종패키지.zip`,
    bytes,
    files,
  };
}

export function triggerDownloadBytes(
  data: Uint8Array | string,
  filename: string,
  mimeType: string,
): void {
  let blobPart: BlobPart;
  if (typeof data === 'string') {
    blobPart = data;
  } else {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    blobPart = copy.buffer;
  }
  const blob = new Blob([blobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
