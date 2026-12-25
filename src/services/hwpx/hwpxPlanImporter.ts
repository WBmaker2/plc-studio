import JSZip from 'jszip';
import type { LocalMember, MonthlyPlanItem, PlcConfig } from '../../types/plc';

export interface ImportedHwpxPlanPatch {
  schoolName?: string;
  academicYear?: number;
  communityName?: string;
  researchTopic?: string;
  operatingPeriod?: string;
  meetingSchedule?: string;
  purpose?: string;
  operatingPrinciples?: string[];
  expectedOutcomes?: string[];
  members?: LocalMember[];
  monthlyPlans?: MonthlyPlanItem[];
  extractedParagraphCount: number;
}

function unescapeXml(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function extractTextFromXmlFragment(xml: string): string {
  const parts = Array.from(xml.matchAll(/<hp:t(?:\s[^>]*)?>([\s\S]*?)<\/hp:t>/g)).map((m) =>
    unescapeXml(m[1] ?? '').trim(),
  );
  return parts.filter(Boolean).join('\n').trim();
}

function extractTables(sectionXml: string): string[][][] {
  const tables: string[][][] = [];
  const tableMatches = sectionXml.match(/<hp:tbl\b[\s\S]*?<\/hp:tbl>/g) ?? [];

  for (const tblXml of tableMatches) {
    const rows: string[][] = [];
    const trMatches = tblXml.match(/<hp:tr>[\s\S]*?<\/hp:tr>/g) ?? [];
    for (const trXml of trMatches) {
      const cells: string[] = [];
      const tcMatches = trXml.match(/<hp:tc\b[\s\S]*?<\/hp:tc>/g) ?? [];
      for (const tcXml of tcMatches) {
        cells.push(extractTextFromXmlFragment(tcXml));
      }
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length > 0) tables.push(rows);
  }
  return tables;
}

function extractTopLevelParagraphs(sectionXml: string): string[] {
  // Remove tables before extracting body paragraphs so cell text doesn't mix with prose
  const withoutTables = sectionXml.replace(/<hp:tbl\b[\s\S]*?<\/hp:tbl>/g, '');
  const pMatches = withoutTables.match(/<hp:p\b[\s\S]*?<\/hp:p>/g) ?? [];
  return pMatches
    .map((pXml) => extractTextFromXmlFragment(pXml))
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0 && line !== '끝.');
}

/**
 * 기존 한컴 한글(.hwpx) 운영계획서 파일을 역파싱하여 기본 정보·회원 명단·월별 추진 계획·목적/방침을 추출합니다.
 */
export async function importPlanFromHwpxBytes(
  bytes: Uint8Array | ArrayBuffer,
): Promise<ImportedHwpxPlanPatch> {
  const zip = await JSZip.loadAsync(bytes);
  const sectionFile =
    zip.file('Contents/section0.xml') ??
    Object.values(zip.files).find((f) => /Contents\/section\d+\.xml$/i.test(f.name));

  if (!sectionFile) {
    throw new Error('유효한 .hwpx 파일이 아닙니다 (Contents/section0.xml을 찾을 수 없습니다).');
  }

  const sectionXml = await sectionFile.async('string');
  const tables = extractTables(sectionXml);
  const paragraphs = extractTopLevelParagraphs(sectionXml);

  const patch: ImportedHwpxPlanPatch = {
    extractedParagraphCount: paragraphs.length,
  };

  // 1) 제목에서 학년도 추출
  for (const line of paragraphs.slice(0, 6)) {
    const yearMatch = line.match(/(20\d{2})\s*학년도/);
    if (yearMatch?.[1]) {
      patch.academicYear = Number(yearMatch[1]);
      break;
    }
  }

  // 2) 표 기반 기본 현황 · 회원 명단 · 월별 추진 계획 파싱
  for (const rows of tables) {
    const flatHeader = (rows[0] ?? []).join(' ');

    // 기본 현황 (키-값 쌍)
    for (const row of rows) {
      for (let c = 0; c < row.length - 1; c++) {
        const key = row[c]!.replace(/\s+/g, '');
        const val = row[c + 1]!.trim();
        if (!val || val === '-') continue;
        if (key === '학교명' && !patch.schoolName) patch.schoolName = val;
        else if (key === '공동체명' && !patch.communityName) patch.communityName = val;
        else if (key === '연구주제' && !patch.researchTopic) patch.researchTopic = val;
        else if (key === '운영기간' && !patch.operatingPeriod) patch.operatingPeriod = val;
        else if (key === '정기협의일정' && !patch.meetingSchedule) patch.meetingSchedule = val;
      }
    }

    // 회원 명단 표 탐지
    if (flatHeader.includes('성명') && (flatHeader.includes('직책') || flatHeader.includes('학년'))) {
      const members: LocalMember[] = [];
      for (const row of rows.slice(1)) {
        if (row.length < 3) continue;
        const nameIdx = row.length >= 4 ? 2 : 1;
        const roleRaw = row.length >= 4 ? row[1]! : '회원';
        const name = (row[nameIdx] ?? '').trim();
        if (!name || name.includes('등록된 회원이 없습니다')) continue;
        const role: LocalMember['role'] = roleRaw.includes('대표')
          ? '대표교사'
          : roleRaw.includes('총무')
            ? '총무'
            : '회원';
        members.push({
          id: `mem-imp-${Date.now()}-${members.length + 1}`,
          name,
          role,
          subjectOrGrade: (row[nameIdx + 1] ?? '').trim(),
          note: (row[nameIdx + 2] ?? '').trim(),
        });
      }
      if (members.length > 0) patch.members = members;
    }

    // 월별 추진 계획 표 탐지
    if (flatHeader.includes('월') && (flatHeader.includes('추진') || flatHeader.includes('활동'))) {
      const monthlyPlans: MonthlyPlanItem[] = [];
      for (const row of rows.slice(1)) {
        const monthMatch = (row[0] ?? '').match(/(\d{1,2})/);
        if (!monthMatch) continue;
        const month = Math.min(12, Math.max(1, Number(monthMatch[1])));
        const title = (row[1] ?? '').trim();
        const activitySummary = (row[2] ?? '').trim();
        const hoursMatch = (row[3] ?? '').match(/([\d.]+)/);
        const plannedHours = hoursMatch ? Number(hoursMatch[1]) || 2 : 2;
        const plannedBudgetNote = (row[4] ?? '').trim();
        if (title || activitySummary) {
          monthlyPlans.push({
            month,
            title: title || `${month}월 정기 협의회`,
            activitySummary: activitySummary || title,
            plannedHours,
            plannedBudgetNote: plannedBudgetNote === '-' ? '' : plannedBudgetNote,
          });
        }
      }
      if (monthlyPlans.length > 0) patch.monthlyPlans = monthlyPlans;
    }
  }

  // 3) 본문 섹션(운영 목적 / 운영 방침 / 기대 효과) 파싱
  let currentSection: 'purpose' | 'principles' | 'outcomes' | null = null;
  const purposeLines: string[] = [];
  const principles: string[] = [];
  const outcomes: string[] = [];

  for (const line of paragraphs) {
    if (/^\d+\.\s*운영\s*목적/.test(line)) {
      currentSection = 'purpose';
      continue;
    }
    if (/^\d+\.\s*운영\s*방침/.test(line)) {
      currentSection = 'principles';
      continue;
    }
    if (/^\d+\.\s*기대\s*효과/.test(line)) {
      currentSection = 'outcomes';
      continue;
    }
    if (/^\d+\.\s*/.test(line)) {
      currentSection = null;
      continue;
    }

    const cleaned = line.replace(/^[◦•▪\-*]\s*/, '').trim();
    if (!cleaned) continue;

    if (currentSection === 'purpose') purposeLines.push(cleaned);
    else if (currentSection === 'principles') principles.push(cleaned);
    else if (currentSection === 'outcomes') outcomes.push(cleaned);
  }

  if (purposeLines.length > 0) patch.purpose = purposeLines.join(' ');
  if (principles.length > 0) patch.operatingPrinciples = principles;
  if (outcomes.length > 0) patch.expectedOutcomes = outcomes;

  return patch;
}

export function mergeImportedHwpxIntoConfig(
  prev: PlcConfig,
  patch: ImportedHwpxPlanPatch,
): PlcConfig {
  return {
    ...prev,
    schoolName: patch.schoolName ?? prev.schoolName,
    academicYear: patch.academicYear ?? prev.academicYear,
    communityName: patch.communityName ?? prev.communityName,
    researchTopic: patch.researchTopic ?? prev.researchTopic,
    operatingPeriod: patch.operatingPeriod ?? prev.operatingPeriod,
    meetingSchedule: patch.meetingSchedule ?? prev.meetingSchedule,
    members: patch.members && patch.members.length > 0 ? patch.members : prev.members,
    annualPlan: {
      ...prev.annualPlan,
      purpose: patch.purpose ?? prev.annualPlan.purpose,
      operatingPrinciples:
        patch.operatingPrinciples && patch.operatingPrinciples.length > 0
          ? patch.operatingPrinciples
          : prev.annualPlan.operatingPrinciples,
      expectedOutcomes:
        patch.expectedOutcomes && patch.expectedOutcomes.length > 0
          ? patch.expectedOutcomes
          : prev.annualPlan.expectedOutcomes,
      monthlyPlans:
        patch.monthlyPlans && patch.monthlyPlans.length > 0
          ? patch.monthlyPlans
          : prev.annualPlan.monthlyPlans,
    },
  };
}
