import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { workspaceBackupSchema } from '../../schemas/plcSchemas';
import type { PlcWorkspaceData } from '../../types/plc';

interface PlcStudioDbSchema extends DBSchema {
  workspace: {
    key: string;
    value: PlcWorkspaceData;
  };
}

const DB_NAME = 'plc-studio-db';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const WORKSPACE_KEY = 'current';
const API_KEY_STORAGE_KEY = 'plc-studio-gemini-api-key';

let dbPromise: Promise<IDBPDatabase<PlcStudioDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<PlcStudioDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<PlcStudioDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      },
    });
  }
  return dbPromise;
}

export async function loadWorkspaceFromDb(): Promise<PlcWorkspaceData | null> {
  try {
    const db = await getDb();
    const record = await db.get(STORE_NAME, WORKSPACE_KEY);
    return record ?? null;
  } catch {
    return null;
  }
}

export async function saveWorkspaceToDb(data: PlcWorkspaceData): Promise<void> {
  const db = await getDb();
  await db.put(
    STORE_NAME,
    {
      ...data,
      updatedAt: new Date().toISOString(),
    },
    WORKSPACE_KEY,
  );
}

export async function clearWorkspaceDb(): Promise<void> {
  const db = await getDb();
  await db.delete(STORE_NAME, WORKSPACE_KEY);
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
