import JSZip from 'jszip';
import type { BudgetAuditReport, PlcWorkspaceData } from '../../types/plc';
import { buildSettlementCsv } from '../budget/settlementCsvExporter';
import type { HwpxBinaryImage } from './hwpxImageHelper';
import { buildAttendanceSheetSectionXml } from './templates/attendanceSheetSectionXml';
import { buildBudgetSectionXml } from './templates/budgetSectionXml';
import { buildContainerXml, buildManifestXml, buildVersionXml } from './templates/containerXml';
import { buildContentHpf } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';
import { buildLogSectionXml } from './templates/logSectionXml';
import { buildPlanSectionXml } from './templates/planSectionXml';
import { buildReceiptAttachmentSectionXml } from './templates/receiptAttachmentSectionXml';
import { buildReportSectionXml } from './templates/reportSectionXml';
import type { SchoolAggregationReport } from '../coordinator/schoolAggregator';
import { buildSchoolSummarySectionXml } from './templates/schoolSummarySectionXml';
import { sanitizeFilename } from './xmlEscape';

export type PlcDocumentType = 'plan' | 'logs' | 'budget' | 'report' | 'evidence' | 'attendance';

export interface BuiltHwpxFile {
  docType: PlcDocumentType;
  filename: string;
  title: string;
  sectionXml: string;
  embeddedImageCount: number;
  bytes: Uint8Array;
}

const HWPX_MIMETYPE = 'application/hwp+zip';

/**
 * OWPML (KS X 6101) 표준 규격 .hwpx 바이너리 생성기
 * - `mimetype` 파일은 반드시 ZIP 최우선 엔트리 + 무압축(STORE)으로 배치
 * - 활동 사진 및 마스킹 영수증 이미지는 BinData/ 및 content.hpf manifest에 정식 등록
 */
async function packHwpxZip(
  title: string,
  sectionXml: string,
  binImages: HwpxBinaryImage[] = [],
): Promise<Uint8Array> {
  const zip = new JSZip();

  // MANDATORY: mimetype MUST be first and uncompressed (STORE)
  zip.file('mimetype', HWPX_MIMETYPE, { compression: 'STORE' });
  zip.file('version.xml', buildVersionXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/container.xml', buildContainerXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/manifest.xml', buildManifestXml(), { compression: 'DEFLATE' });
  zip.file('Contents/content.hpf', buildContentHpf(title, binImages), { compression: 'DEFLATE' });
  zip.file('Contents/header.xml', buildHeaderXml(), { compression: 'DEFLATE' });
  zip.file('Contents/section0.xml', sectionXml, { compression: 'DEFLATE' });

  for (const img of binImages) {
    zip.file(img.href, img.bytes, { compression: 'STORE' });
  }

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
        embeddedImageCount: 0,
        bytes,
      };
    }
    case 'logs': {
      const title = `${year}학년도 전문적 학습공동체 월별 활동록`;
      const { sectionXml, binImages } = buildLogSectionXml(workspace);
      const bytes = await packHwpxZip(title, sectionXml, binImages);
      return {
        docType,
        filename: `2_월별_활동록_모음_${baseName}.hwpx`,
        title,
        sectionXml,
        embeddedImageCount: binImages.length,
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
        embeddedImageCount: 0,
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
        embeddedImageCount: 0,
        bytes,
      };
    }
    case 'evidence': {
      const title = `${year}학년도 전문적 학습공동체 지출 영수증 증빙철`;
      const { sectionXml, binImages } = buildReceiptAttachmentSectionXml(workspace, audit);
      const bytes = await packHwpxZip(title, sectionXml, binImages);
      return {
        docType,
        filename: `5_영수증_증빙철_${baseName}.hwpx`,
        title,
        sectionXml,
        embeddedImageCount: binImages.length,
        bytes,
      };
    }
    case 'attendance': {
      const title = `${year}학년도 전문적 학습공동체 직무연수 출석부 및 이수현황`;
      const sectionXml = buildAttendanceSheetSectionXml(workspace, audit);
      const bytes = await packHwpxZip(title, sectionXml);
      return {
        docType,
        filename: `6_직무연수_출석부_이수현황_${baseName}.hwpx`,
        title,
        sectionXml,
        embeddedImageCount: 0,
        bytes,
      };
    }
  }
}

export async function buildPlcPackageZip(
  workspace: PlcWorkspaceData,
  audit: BudgetAuditReport,
): Promise<{ filename: string; bytes: Uint8Array; files: BuiltHwpxFile[] }> {
  const docTypes: PlcDocumentType[] = [
    'plan',
    'logs',
    'budget',
    'report',
    'evidence',
    'attendance',
  ];
  const files = await Promise.all(
    docTypes.map((docType) => buildSingleHwpx(docType, workspace, audit)),
  );

  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.filename, file.bytes, { compression: 'STORE' });
  }

  const baseName = sanitizeFilename(workspace.config.communityName || '전학공');
  const csvContent = buildSettlementCsv(workspace, audit);
  zip.file(`7_에듀파인_예산정산서_${baseName}.csv`, csvContent, { compression: 'DEFLATE' });

  const bytes = await zip.generateAsync({ type: 'uint8array' });
  return {
    filename: `PLCStudio_${workspace.config.academicYear}_${baseName}_6종패키지.zip`,
    bytes,
    files,
  };
}

export async function buildSchoolSummaryHwpx(
  report: SchoolAggregationReport,
): Promise<{ filename: string; sectionXml: string; bytes: Uint8Array }> {
  const title = `${report.academicYear}학년도 ${report.schoolName} 전문적 학습공동체 총괄 취합보고서`;
  const sectionXml = buildSchoolSummarySectionXml(report);
  const bytes = await packHwpxZip(title, sectionXml);
  const schoolSafe = sanitizeFilename(report.schoolName || '학교');
  return {
    filename: `학교_전학공_총괄_취합보고서_${report.academicYear}_${schoolSafe}.hwpx`,
    sectionXml,
    bytes,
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
