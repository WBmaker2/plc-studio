import { useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  FolderUp,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { formatKRW } from '../../services/budget/plcBudgetEngine';
import {
  aggregateSchoolWorkspaces,
  buildSchoolAggregatedCsv,
} from '../../services/coordinator/schoolAggregator';
import { sanitizeFilename } from '../../services/hwpx/xmlEscape';
import { loadAllWorkspacesFromDb, parseWorkspaceBackup } from '../../services/storage/plcDb';
import type { PlcWorkspaceData } from '../../types/plc';

interface UploadedEntry {
  id: string;
  fileName: string;
  workspace: PlcWorkspaceData;
}

interface SchoolCoordinatorTabProps {
  currentWorkspace: PlcWorkspaceData;
}

export function SchoolCoordinatorTab({ currentWorkspace }: SchoolCoordinatorTabProps) {
  const commTableId = useId();
  const teacherTableId = useId();
  const [localWorkspaces, setLocalWorkspaces] = useState<PlcWorkspaceData[]>([currentWorkspace]);
  const [uploadedEntries, setUploadedEntries] = useState<UploadedEntry[]>([]);
  const [includeLocal, setIncludeLocal] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const refreshLocalWorkspaces = async () => {
    const all = await loadAllWorkspacesFromDb();
    if (all.length > 0) {
      setLocalWorkspaces(all);
    } else {
      setLocalWorkspaces([currentWorkspace]);
    }
  };

  useEffect(() => {
    void refreshLocalWorkspaces();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWorkspace.updatedAt]);

  const combinedItems = useMemo(() => {
    const list: Array<{ workspace: PlcWorkspaceData; sourceLabel: string }> = [];
    if (includeLocal) {
      for (const ws of localWorkspaces) {
        list.push({ workspace: ws, sourceLabel: '로컬 보관' });
      }
    }
    for (const up of uploadedEntries) {
      list.push({ workspace: up.workspace, sourceLabel: up.fileName });
    }
    return list;
  }, [includeLocal, localWorkspaces, uploadedEntries]);

  const report = useMemo(() => aggregateSchoolWorkspaces(combinedItems), [combinedItems]);

  const handleUploadJsonFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setErrorMsg(null);

    const parsedList: UploadedEntry[] = [];
    const failedNames: string[] = [];

    for (const file of files) {
      try {
        const text = await file.text();
        const ws = parseWorkspaceBackup(text);
        parsedList.push({
          id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          workspace: ws,
        });
      } catch {
        failedNames.push(file.name);
      }
    }

    if (parsedList.length > 0) {
      setUploadedEntries((prev) => [...prev, ...parsedList]);
      setStatusMsg(`${parsedList.length}개 전학공 JSON 파일을 취합 목록에 추가했습니다.`);
    }
    if (failedNames.length > 0) {
      setErrorMsg(`일부 파일을 읽을 수 없었습니다: ${failedNames.join(', ')}`);
    }
    e.target.value = '';
  };

  const handleDownloadSchoolHwpx = async () => {
    setIsExporting(true);
    try {
      const { buildSchoolSummaryHwpx, triggerDownloadBytes } = await import(
        '../../services/hwpx/plcHwpxBuilder'
      );
      const built = await buildSchoolSummaryHwpx(report);
      triggerDownloadBytes(built.bytes, built.filename, 'application/hwp+zip');
      setStatusMsg(`${built.filename} 다운로드를 시작했습니다.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '취합 보고서 생성에 실패했습니다.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadSchoolCsv = async () => {
    const { triggerDownloadBytes } = await import('../../services/hwpx/plcHwpxBuilder');
    const csv = buildSchoolAggregatedCsv(report);
    const filename = `학교_전체_전학공_정산통합_${report.academicYear}_${sanitizeFilename(report.schoolName)}.csv`;
    triggerDownloadBytes(csv, filename, 'text/csv;charset=utf-8');
    setStatusMsg(`${filename} 다운로드를 시작했습니다.`);
  };

  return (
    <div className="space-y-5">
      {/* Coordinator Control Header */}
      <section className="no-print rounded-2xl border border-[#E2DFD5] bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Building2 className="h-5 w-5 text-[#1E4D3B] mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-[#1C1B18]">
                연구부 학교 전체 전학공 통합 취합 허브
              </h2>
              <p className="text-xs text-[#5C5A52] mt-0.5">
                각 전학공 대표교사가 제출한 백업 JSON 파일들을 한 번에 올려 학교 전체 예산 집행률, 규정 위반 공동체, 중복 참여 교원 이수 현황을 통합 집계합니다.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E4D3B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163B2D] cursor-pointer">
              <FolderUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>전학공 JSON 일괄 업로드 (다건)</span>
              <input
                type="file"
                accept="application/json,.json"
                multiple
                onChange={handleUploadJsonFiles}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              disabled={isExporting || report.communityCount === 0}
              onClick={handleDownloadSchoolHwpx}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] disabled:opacity-50 cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
              학교_총괄_취합보고서.hwpx
            </button>

            <button
              type="button"
              disabled={report.communityCount === 0}
              onClick={handleDownloadSchoolCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D2C4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1B18] hover:bg-[#F6F5F1] disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              학교 전체 통합 CSV
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEECE4] pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 font-semibold text-[#1C1B18] cursor-pointer">
              <input
                type="checkbox"
                checked={includeLocal}
                onChange={(e) => setIncludeLocal(e.target.checked)}
                className="accent-[#1E4D3B]"
              />
              <span>이 브라우저에 저장된 전학공 포함 ({localWorkspaces.length}팀)</span>
            </label>
            <button
              type="button"
              onClick={() => void refreshLocalWorkspaces()}
              className="inline-flex items-center gap-1 text-[#5C5A52] hover:text-[#1C1B18] cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              새로고침
            </button>
          </div>

          {uploadedEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[#5C5A52]">추가 업로드 {uploadedEntries.length}건:</span>
              {uploadedEntries.map((up) => (
                <span
                  key={up.id}
                  className="inline-flex items-center gap-1 rounded-full bg-[#EAF1EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E4D3B]"
                >
                  {up.workspace.config.communityName || up.fileName}
                  <button
                    type="button"
                    aria-label={`${up.fileName} 제외`}
                    onClick={() =>
                      setUploadedEntries((prev) => prev.filter((item) => item.id !== up.id))
                    }
                    className="hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {(statusMsg || errorMsg) && (
        <div
          role={errorMsg ? 'alert' : 'status'}
          aria-live="polite"
          className={`no-print rounded-xl px-4 py-3 text-xs font-medium ${
            errorMsg
              ? 'border border-red-200 bg-red-50 text-red-900'
              : 'border border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {errorMsg ?? statusMsg}
        </div>
      )}

      {/* School-wide KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
        <div className="rounded-2xl border border-[#E2DFD5] bg-white p-4 shadow-2xs">
          <p className="text-xs font-semibold text-[#5C5A52]">취합 공동체 / 참여 교원</p>
          <p className="mt-1 text-xl font-extrabold text-[#1C1B18]">
            {report.communityCount}팀 · {report.uniqueTeacherCount}명
          </p>
          <p className="mt-1 text-[11px] text-[#5C5A52]">
            이수 충족 {report.qualifiedTeacherCount}명 · 중복 참여 {report.duplicateTeacherCount}명
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2DFD5] bg-white p-4 shadow-2xs">
          <p className="text-xs font-semibold text-[#5C5A52]">학교 총 지원금 / 집행액</p>
          <p className="mt-1 text-xl font-extrabold text-[#1E4D3B]">
            {formatKRW(report.totalSpent)}
          </p>
          <p className="mt-1 text-[11px] text-[#5C5A52]">
            배정 {formatKRW(report.totalGrant)} · 잔액 {formatKRW(report.totalRemaining)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2DFD5] bg-white p-4 shadow-2xs">
          <p className="text-xs font-semibold text-[#5C5A52]">전체 집행률 / 총 활동</p>
          <p className="mt-1 text-xl font-extrabold text-[#1C1B18]">
            {report.overallExecutionRatePercent.toFixed(1)}%
          </p>
          <p className="mt-1 text-[11px] text-[#5C5A52]">
            누적 {report.totalSessions}회 · {report.totalHours}시간
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-2xs ${
            report.totalErrorCommunities > 0
              ? 'border-red-300 bg-red-50/70'
              : 'border-emerald-200 bg-emerald-50/60'
          }`}
        >
          <p className="text-xs font-semibold text-[#5C5A52]">예산·규정 위반 공동체</p>
          <p
            className={`mt-1 text-xl font-extrabold ${
              report.totalErrorCommunities > 0 ? 'text-red-700' : 'text-emerald-800'
            }`}
          >
            {report.totalErrorCommunities}개 팀
          </p>
          <p className="mt-1 text-[11px] text-[#5C5A52]">
            주의 확인 필요 {report.totalWarningCommunities}개 팀
          </p>
        </div>
      </div>

      {/* Community-by-Community Traffic Light Table */}
      <section className="rounded-2xl border border-[#E2DFD5] bg-white shadow-2xs overflow-hidden">
        <div className="border-b border-[#EEECE4] px-5 py-3 flex items-center justify-between">
          <h3 id={commTableId} className="text-sm font-bold text-[#1C1B18]">
            1. 공동체별 예산 집행 및 사전 감사 신호등 현황
          </h3>
          <span className="text-xs text-[#5C5A52]">{report.schoolName}</span>
        </div>
        <div tabIndex={0} role="region" aria-labelledby={commTableId} className="table-wrapper">
          <table className="text-xs">
            <thead className="bg-[#EAF1EE] text-[#1C1B18]">
              <tr>
                <th scope="col" className="px-3 py-2.5 text-left font-bold">공동체명 (출처)</th>
                <th scope="col" className="px-3 py-2.5 text-center font-bold">회원 / 이수</th>
                <th scope="col" className="px-3 py-2.5 text-center font-bold">활동 실적</th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">지원금</th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">집행액 (집행률)</th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">잔액</th>
                <th scope="col" className="px-3 py-2.5 text-center font-bold">점검 신호등</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEECE4] tabular-nums">
              {report.communities.map((c) => (
                <tr key={`${c.workspaceId}-${c.sourceLabel}`} className="bg-white">
                  <td className="px-3 py-2.5">
                    <p className="font-bold text-[#1C1B18]">
                      [{c.academicYear}] {c.communityName}
                    </p>
                    <p className="text-[11px] text-[#5C5A52] truncate max-w-xs">
                      {c.sourceLabel} · {c.researchTopic}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {c.memberCount}명{' '}
                    <span className="text-[#1E4D3B] font-semibold">
                      (이수 {c.qualifiedMemberCount})
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {c.totalSessions}회 / {c.totalHours}h
                  </td>
                  <td className="px-3 py-2.5 text-right">{formatKRW(c.totalGrant)}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-[#1C1B18]">
                    {formatKRW(c.totalSpent)}{' '}
                    <span className="text-[11px] font-medium text-[#5C5A52]">
                      ({c.executionRatePercent.toFixed(1)}%)
                    </span>
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-semibold ${
                      c.totalRemaining < 0 ? 'text-red-700' : 'text-[#1E4D3B]'
                    }`}
                  >
                    {formatKRW(c.totalRemaining)}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {c.status === 'ERROR' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-700 px-2.5 py-1 text-[11px] font-bold text-white">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        위반 {c.errorCount}건 ({c.preAuditGrade})
                      </span>
                    ) : c.status === 'WARN' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                        주의 {c.warningCount}건 ({c.preAuditGrade})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-900">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        적합 ({c.preAuditGrade})
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Unified School Teacher Training Credit Roster */}
      <section className="rounded-2xl border border-[#E2DFD5] bg-white shadow-2xs overflow-hidden">
        <div className="border-b border-[#EEECE4] px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#1E4D3B]" aria-hidden="true" />
            <h3 id={teacherTableId} className="text-sm font-bold text-[#1C1B18]">
              2. 전 교원 직무연수 통합 이수자 명단 (중복 참여 자동 탐지)
            </h3>
          </div>
          <span className="text-xs text-[#5C5A52] tabular-nums">
            실인원 {report.uniqueTeacherCount}명
          </span>
        </div>
        <div tabIndex={0} role="region" aria-labelledby={teacherTableId} className="table-wrapper max-h-80">
          <table className="text-xs">
            <thead className="bg-[#FAF9F5] text-[#5C5A52]">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-bold">성명</th>
                <th scope="col" className="px-3 py-2 text-left font-bold">담당</th>
                <th scope="col" className="px-3 py-2 text-left font-bold">소속 공동체 및 이수 시수</th>
                <th scope="col" className="px-3 py-2 text-right font-bold">합산 시수</th>
                <th scope="col" className="px-3 py-2 text-center font-bold">상태</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEECE4] tabular-nums">
              {report.teacherRosters.map((t) => (
                <tr key={t.key} className="bg-white">
                  <td className="px-3 py-2 font-bold text-[#1C1B18]">{t.name}</td>
                  <td className="px-3 py-2 text-[#5C5A52]">{t.subjectOrGrade}</td>
                  <td className="px-3 py-2 text-[#1C1B18]">
                    {t.communities.map((c, idx) => (
                      <span key={`${c.communityName}-${idx}`} className="mr-2 inline-block">
                        {c.communityName} (<strong>{c.hours}h</strong>)
                      </span>
                    ))}
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-[#1E4D3B]">
                    {t.totalCombinedHours}시간
                  </td>
                  <td className="px-3 py-2 text-center">
                    <div className="inline-flex items-center gap-1">
                      {t.isDuplicateParticipant && (
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-900">
                          중복참여({t.communities.length}팀)
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          t.anyQualified
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {t.anyQualified ? '이수충족' : '미달'}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
