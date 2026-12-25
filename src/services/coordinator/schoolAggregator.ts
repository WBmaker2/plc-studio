import type { PlcWorkspaceData } from '../../types/plc';
import { auditPlcBudget } from '../budget/plcBudgetEngine';
import { runPreAuditCheck, type PreAuditGrade } from '../budget/preAuditChecker';

export interface CommunitySummaryRow {
  workspaceId: string;
  sourceLabel: string;
  schoolName: string;
  academicYear: number;
  communityName: string;
  researchTopic: string;
  memberCount: number;
  qualifiedMemberCount: number;
  totalSessions: number;
  totalHours: number;
  totalGrant: number;
  totalSpent: number;
  totalRemaining: number;
  executionRatePercent: number;
  refreshmentRatioPercent: number;
  errorCount: number;
  warningCount: number;
  preAuditGrade: PreAuditGrade;
  status: 'OK' | 'WARN' | 'ERROR';
}

export interface AggregatedTeacherCredit {
  key: string;
  name: string;
  subjectOrGrade: string;
  communities: Array<{
    communityName: string;
    role: string;
    hours: number;
    attendanceRatePercent: number;
    isQualified: boolean;
  }>;
  totalCombinedHours: number;
  isDuplicateParticipant: boolean;
  anyQualified: boolean;
}

export interface SchoolAggregationReport {
  schoolName: string;
  academicYear: number;
  communityCount: number;
  totalGrant: number;
  totalSpent: number;
  totalRemaining: number;
  overallExecutionRatePercent: number;
  totalSessions: number;
  totalHours: number;
  totalErrorCommunities: number;
  totalWarningCommunities: number;
  uniqueTeacherCount: number;
  duplicateTeacherCount: number;
  qualifiedTeacherCount: number;
  communities: CommunitySummaryRow[];
  teacherRosters: AggregatedTeacherCredit[];
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * 연구부 전학공 취합 담당자용: 여러 전학공 워크스페이스(로컬 보관 + 업로드 JSON)를 학교 전체 단위로 집계합니다.
 */
export function aggregateSchoolWorkspaces(
  items: Array<{ workspace: PlcWorkspaceData; sourceLabel: string }>,
): SchoolAggregationReport {
  const communities: CommunitySummaryRow[] = [];
  const teacherMap = new Map<string, AggregatedTeacherCredit>();

  let totalGrant = 0;
  let totalSpent = 0;
  let totalSessions = 0;
  let totalHours = 0;

  for (let i = 0; i < items.length; i++) {
    const { workspace, sourceLabel } = items[i]!;
    const audit = auditPlcBudget(
      workspace.config.budgetRules,
      workspace.logs,
      workspace.receipts,
      workspace.config.members,
    );
    const preAudit = runPreAuditCheck(workspace.logs, workspace.receipts, audit);

    const status: CommunitySummaryRow['status'] =
      audit.errorCount > 0 ? 'ERROR' : audit.warningCount > 0 ? 'WARN' : 'OK';

    communities.push({
      workspaceId: workspace.id ?? `agg-${i + 1}`,
      sourceLabel,
      schoolName: workspace.config.schoolName || 'OO학교',
      academicYear: workspace.config.academicYear,
      communityName: workspace.config.communityName || `전학공 #${i + 1}`,
      researchTopic: workspace.config.researchTopic || '-',
      memberCount: workspace.config.members.length,
      qualifiedMemberCount: audit.qualifiedMemberCount,
      totalSessions: audit.totalSessions,
      totalHours: audit.totalHours,
      totalGrant: audit.totalGrant,
      totalSpent: audit.totalSpent,
      totalRemaining: audit.totalRemaining,
      executionRatePercent: audit.executionRatePercent,
      refreshmentRatioPercent: audit.refreshmentRatioPercent,
      errorCount: audit.errorCount,
      warningCount: audit.warningCount,
      preAuditGrade: preAudit.grade,
      status,
    });

    totalGrant += audit.totalGrant;
    totalSpent += audit.totalSpent;
    totalSessions += audit.totalSessions;
    totalHours += audit.totalHours;

    // 교원 통합 명단 (성명 기준 정규화, 동명이인/중복 참여 자동 탐지)
    for (const mh of audit.memberHours) {
      const normalizedName = mh.name.trim();
      if (!normalizedName || normalizedName === '(미기재)') continue;
      const key = normalizedName;
      const existing = teacherMap.get(key);
      const entry = {
        communityName: workspace.config.communityName || `전학공 #${i + 1}`,
        role: mh.role,
        hours: mh.accumulatedHours,
        attendanceRatePercent: mh.attendanceRatePercent,
        isQualified: mh.isQualified,
      };

      if (existing) {
        existing.communities.push(entry);
        existing.totalCombinedHours = round1(existing.totalCombinedHours + mh.accumulatedHours);
        existing.isDuplicateParticipant = existing.communities.length > 1;
        existing.anyQualified = existing.anyQualified || mh.isQualified;
      } else {
        teacherMap.set(key, {
          key,
          name: normalizedName,
          subjectOrGrade: mh.subjectOrGrade,
          communities: [entry],
          totalCombinedHours: mh.accumulatedHours,
          isDuplicateParticipant: false,
          anyQualified: mh.isQualified,
        });
      }
    }
  }

  const totalRemaining = totalGrant - totalSpent;
  const overallExecutionRatePercent =
    totalGrant > 0 ? round1((totalSpent / totalGrant) * 100) : 0;

  const teacherRosters = Array.from(teacherMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, 'ko-KR'),
  );

  const primarySchool = communities.find((c) => c.schoolName !== 'OO학교')?.schoolName ?? 'OO학교';
  const primaryYear = communities[0]?.academicYear ?? new Date().getFullYear();

  return {
    schoolName: primarySchool,
    academicYear: primaryYear,
    communityCount: communities.length,
    totalGrant,
    totalSpent,
    totalRemaining,
    overallExecutionRatePercent,
    totalSessions,
    totalHours: round1(totalHours),
    totalErrorCommunities: communities.filter((c) => c.status === 'ERROR').length,
    totalWarningCommunities: communities.filter((c) => c.status === 'WARN').length,
    uniqueTeacherCount: teacherRosters.length,
    duplicateTeacherCount: teacherRosters.filter((t) => t.isDuplicateParticipant).length,
    qualifiedTeacherCount: teacherRosters.filter((t) => t.anyQualified).length,
    communities,
    teacherRosters,
  };
}

function csvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildSchoolAggregatedCsv(report: SchoolAggregationReport): string {
  const rows: string[][] = [
    [
      '순번',
      '공동체명',
      '연구주제',
      '회원수(명)',
      '이수충족(명)',
      '활동횟수',
      '누적시수',
      '총지원금(원)',
      '집행액(원)',
      '잔액(원)',
      '집행률(%)',
      '협의비비중(%)',
      '규정위반(건)',
      '사전감사등급',
    ],
  ];

  report.communities.forEach((c, idx) => {
    rows.push([
      String(idx + 1),
      c.communityName,
      c.researchTopic,
      String(c.memberCount),
      String(c.qualifiedMemberCount),
      String(c.totalSessions),
      String(c.totalHours),
      String(c.totalGrant),
      String(c.totalSpent),
      String(c.totalRemaining),
      `${c.executionRatePercent.toFixed(1)}%`,
      `${c.refreshmentRatioPercent.toFixed(1)}%`,
      String(c.errorCount),
      c.preAuditGrade,
    ]);
  });

  rows.push([
    '합계',
    `총 ${report.communityCount}개 공동체`,
    '',
    String(report.uniqueTeacherCount),
    String(report.qualifiedTeacherCount),
    String(report.totalSessions),
    String(report.totalHours),
    String(report.totalGrant),
    String(report.totalSpent),
    String(report.totalRemaining),
    `${report.overallExecutionRatePercent.toFixed(1)}%`,
    '',
    String(report.totalErrorCommunities),
    '',
  ]);

  rows.push([]);
  rows.push(['[학교 전체 교원 직무연수 이수 통합 명단]']);
  rows.push(['성명', '담당', '소속 공동체 수', '소속 및 시수 상세', '합산 시수', '중복참여', '이수충족']);

  for (const t of report.teacherRosters) {
    rows.push([
      t.name,
      t.subjectOrGrade,
      String(t.communities.length),
      t.communities
        .map((c) => `${c.communityName}(${c.hours}h/${c.isQualified ? '이수' : '미달'})`)
        .join(' | '),
      String(t.totalCombinedHours),
      t.isDuplicateParticipant ? '중복참여' : '단일',
      t.anyQualified ? '충족' : '미달',
    ]);
  }

  return `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}`;
}
