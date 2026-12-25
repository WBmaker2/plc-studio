import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { workspaceBackupSchema } from '../../schemas/plcSchemas';
import type { PlcWorkspaceData, WorkspaceSummaryMeta } from '../../types/plc';

interface PlcStudioDbSchema extends DBSchema {
  workspace: {
    key: string;
    value: PlcWorkspaceData;
  };
  workspaces: {
    key: string;
    value: PlcWorkspaceData & { id: string };
  };
  meta: {
    key: string;
    value: string;
  };
}

const DB_NAME = 'plc-studio-db';
const DB_VERSION = 2;
const LEGACY_STORE = 'workspace';
const WORKSPACES_STORE = 'workspaces';
const META_STORE = 'meta';
const ACTIVE_ID_KEY = 'activeWorkspaceId';
const API_KEY_STORAGE_KEY = 'plc-studio-gemini-api-key';
const LAST_BACKUP_STORAGE_KEY = 'plc-studio-last-backup-at';

let dbPromise: Promise<IDBPDatabase<PlcStudioDbSchema>> | null = null;

function ensureWorkspaceId(data: PlcWorkspaceData): PlcWorkspaceData & { id: string } {
  return {
    ...data,
    id: data.id || `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  };
}

function toSummaryMeta(ws: PlcWorkspaceData & { id: string }): WorkspaceSummaryMeta {
  return {
    id: ws.id,
    academicYear: ws.config.academicYear,
    schoolName: ws.config.schoolName || '학교 미지정',
    communityName: ws.config.communityName || '새 전문적 학습공동체',
    updatedAt: ws.updatedAt,
    sessionCount: ws.logs.length,
    receiptCount: ws.receipts.length,
  };
}

function getDb(): Promise<IDBPDatabase<PlcStudioDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<PlcStudioDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1 && !db.objectStoreNames.contains(LEGACY_STORE)) {
          db.createObjectStore(LEGACY_STORE);
        }
        if (!db.objectStoreNames.contains(WORKSPACES_STORE)) {
          db.createObjectStore(WORKSPACES_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE);
        }
      },
    });
  }
  return dbPromise;
}

/**
 * v1 단일 키('current') 데이터를 v2 멀티 워크스페이스 스토어로 안전하게 자동 마이그레이션합니다.
 */
async function migrateLegacyIfNeeded(db: IDBPDatabase<PlcStudioDbSchema>): Promise<void> {
  if (!db.objectStoreNames.contains(LEGACY_STORE)) return;
  const count = await db.count(WORKSPACES_STORE);
  if (count > 0) return;

  const legacy = await db.get(LEGACY_STORE, 'current');
  if (legacy) {
    const normalized = ensureWorkspaceId({ ...legacy, id: legacy.id || 'ws-migrated-v1' });
    await db.put(WORKSPACES_STORE, normalized);
    await db.put(META_STORE, normalized.id, ACTIVE_ID_KEY);
  }
}

export async function loadAllWorkspacesFromDb(): Promise<Array<PlcWorkspaceData & { id: string }>> {
  try {
    const db = await getDb();
    await migrateLegacyIfNeeded(db);
    const all = await db.getAll(WORKSPACES_STORE);
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function listWorkspacesMeta(): Promise<WorkspaceSummaryMeta[]> {
  try {
    const db = await getDb();
    await migrateLegacyIfNeeded(db);
    const all = await db.getAll(WORKSPACES_STORE);
    return all
      .map(toSummaryMeta)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function loadActiveWorkspaceFromDb(): Promise<{
  active: (PlcWorkspaceData & { id: string }) | null;
  allMeta: WorkspaceSummaryMeta[];
}> {
  try {
    const db = await getDb();
    await migrateLegacyIfNeeded(db);
    const all = await db.getAll(WORKSPACES_STORE);
    if (all.length === 0) {
      return { active: null, allMeta: [] };
    }
    const activeId = await db.get(META_STORE, ACTIVE_ID_KEY);
    const active =
      (activeId ? all.find((w) => w.id === activeId) : undefined) ??
      [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]!;

    return {
      active,
      allMeta: all.map(toSummaryMeta).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    };
  } catch {
    return { active: null, allMeta: [] };
  }
}

export async function loadWorkspaceById(
  id: string,
): Promise<(PlcWorkspaceData & { id: string }) | null> {
  try {
    const db = await getDb();
    const found = await db.get(WORKSPACES_STORE, id);
    if (found) {
      await db.put(META_STORE, id, ACTIVE_ID_KEY);
    }
    return found ?? null;
  } catch {
    return null;
  }
}

export async function saveWorkspaceToDb(data: PlcWorkspaceData): Promise<string> {
  const db = await getDb();
  const normalized = ensureWorkspaceId({
    ...data,
    updatedAt: new Date().toISOString(),
  });
  await db.put(WORKSPACES_STORE, normalized);
  await db.put(META_STORE, normalized.id, ACTIVE_ID_KEY);
  return normalized.id;
}

export async function deleteWorkspaceFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(WORKSPACES_STORE, id);
}

/**
 * 전년도 결과보고서 제언 및 기본 설정을 차년도 새 운영계획서로 이월(Rollover)합니다.
 */
export function createRolloverWorkspace(source: PlcWorkspaceData): PlcWorkspaceData & { id: string } {
  const nextYear = source.config.academicYear + 1;
  const now = new Date().toISOString();
  const suggestions = source.finalReport?.nextYearSuggestions ?? [];
  const rolloverMemo =
    suggestions.length > 0
      ? `[${source.config.academicYear}학년도 결과보고서 차년도 제언 이월]\n- ${suggestions.join('\n- ')}`
      : source.config.leaderMemo;

  return {
    id: `ws-${nextYear}-${Date.now().toString(36)}`,
    version: '1.1.0',
    updatedAt: now,
    config: {
      ...source.config,
      academicYear: nextYear,
      operatingPeriod: `${nextYear}. 3. ~ ${nextYear}. 12.`,
      leaderMemo: rolloverMemo,
      annualPlan: {
        ...source.config.annualPlan,
        generatedAt: undefined,
      },
    },
    logs: [],
    receipts: [],
    finalReport: null,
  };
}

export function serializeWorkspaceBackup(data: PlcWorkspaceData): string {
  return JSON.stringify(
    {
      ...data,
      updatedAt: new Date().toISOString(),
    },
    null,
    2,
  );
}

/**
 * P3: 동료 교사·타 학교 공유용 비식별 운영 템플릿 JSON 내보내기
 * - 회원 교사 실명, 활동 증빙 사진, 마스킹 영수증 이미지 및 지출 내역을 모두 제거합니다.
 */
export function serializeAnonymizedTemplate(data: PlcWorkspaceData): string {
  const anonymized: PlcWorkspaceData = {
    id: `tpl-${Date.now().toString(36)}`,
    version: '1.1.0',
    updatedAt: new Date().toISOString(),
    config: {
      ...data.config,
      schoolName: 'OO학교',
      members: data.config.members.map((m, idx) => ({
        id: `tpl-mem-${idx + 1}`,
        name: `교사 ${idx + 1}`,
        role: m.role,
        subjectOrGrade: m.subjectOrGrade,
        note: m.note,
      })),
    },
    logs: [],
    receipts: [],
    finalReport: null,
  };
  return JSON.stringify(anonymized, null, 2);
}

export function parseWorkspaceBackup(jsonText: string): PlcWorkspaceData {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('유효한 JSON 형식이 아닙니다. PLCStudio 백업 파일을 선택해 주세요.');
  }

  const parsed = workspaceBackupSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new Error(
      `백업 파일 구조 검증 실패 (${firstIssue?.path.join('.') || 'root'}): ${firstIssue?.message ?? '형식 오류'}`,
    );
  }
  return parsed.data as PlcWorkspaceData;
}

export function loadStoredApiKey(): string {
  try {
    return window.localStorage.getItem(API_KEY_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function loadLastBackupAt(): string | null {
  try {
    return window.localStorage.getItem(LAST_BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function markBackupTimestampNow(): string {
  const iso = new Date().toISOString();
  try {
    window.localStorage.setItem(LAST_BACKUP_STORAGE_KEY, iso);
  } catch {
    // ignore
  }
  return iso;
}

export function saveStoredApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (trimmed) {
      window.localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
    } else {
      window.localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / private mode error
  }
}
