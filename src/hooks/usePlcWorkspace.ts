import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBlankWorkspace, createSampleWorkspace } from '../data/sampleWorkspace';
import { auditPlcBudget } from '../services/budget/plcBudgetEngine';
import {
  createRolloverWorkspace,
  deleteWorkspaceFromDb,
  listWorkspacesMeta,
  loadActiveWorkspaceFromDb,
  loadStoredApiKey,
  loadWorkspaceById,
  parseWorkspaceBackup,
  saveStoredApiKey,
  saveWorkspaceToDb,
  serializeAnonymizedTemplate,
  serializeWorkspaceBackup,
} from '../services/storage/plcDb';
import type {
  ActivitySessionLog,
  BudgetAuditReport,
  ParsedReceipt,
  PlcConfig,
  PlcFinalReport,
  PlcWorkspaceData,
  WorkspaceSummaryMeta,
} from '../types/plc';

export interface UndoItem {
  label: string;
  restore: () => void;
}

export interface UsePlcWorkspaceResult {
  workspace: PlcWorkspaceData;
  workspacesMeta: WorkspaceSummaryMeta[];
  audit: BudgetAuditReport;
  apiKey: string;
  isApiKeySessionOnly: boolean;
  isHydrated: boolean;
  saveStatus: 'saved' | 'saving' | 'error';
  undoItem: UndoItem | null;
  clearUndo: () => void;
  setApiKey: (key: string, options?: { persist?: boolean }) => void;
  updateConfig: (updater: (prev: PlcConfig) => PlcConfig) => void;
  addLog: (log: ActivitySessionLog) => void;
  updateLog: (id: string, updater: (prev: ActivitySessionLog) => ActivitySessionLog) => void;
  deleteLog: (id: string) => void;
  addReceipts: (newReceipts: ParsedReceipt[]) => void;
  updateReceipt: (id: string, updater: (prev: ParsedReceipt) => ParsedReceipt) => void;
  deleteReceipt: (id: string) => void;
  setFinalReport: (report: PlcFinalReport | null) => void;
  switchWorkspace: (id: string) => Promise<void>;
  createNewWorkspace: (name?: string) => Promise<void>;
  rolloverToNextYear: () => Promise<void>;
  deleteWorkspace: (id: string) => Promise<void>;
  loadSampleData: () => void;
  resetToBlank: () => void;
  exportBackupJson: () => string;
  exportAnonymizedTemplateJson: () => string;
  importBackupJson: (jsonText: string) => void;
}

export function usePlcWorkspace(): UsePlcWorkspaceResult {
  const [workspace, setWorkspace] = useState<PlcWorkspaceData>(() => createSampleWorkspace());
  const [workspacesMeta, setWorkspacesMeta] = useState<WorkspaceSummaryMeta[]>([]);
  const [apiKey, setApiKeyState] = useState<string>(() => loadStoredApiKey());
  const [isApiKeySessionOnly, setIsApiKeySessionOnly] = useState<boolean>(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [undoItem, setUndoItem] = useState<UndoItem | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const registerUndo = useCallback((item: UndoItem) => {
    setUndoItem(item);
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setUndoItem(null);
    }, 8000);
  }, []);

  const clearUndo = useCallback(() => {
    setUndoItem(null);
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadActiveWorkspaceFromDb()
      .then(({ active: stored, allMeta }) => {
        if (!active) return;
        if (stored) {
          setWorkspace(stored);
          setWorkspacesMeta(allMeta);
        }
        setIsHydrated(true);
      })
      .catch(() => {
        if (active) setIsHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    setSaveStatus('saving');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveWorkspaceToDb(workspace)
        .then(async () => {
          const meta = await listWorkspacesMeta();
          setWorkspacesMeta(meta);
          setSaveStatus('saved');
        })
        .catch(() => setSaveStatus('error'));
    }, 260);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [workspace, isHydrated]);

  const audit = useMemo(
    () =>
      auditPlcBudget(
        workspace.config.budgetRules,
        workspace.logs,
        workspace.receipts,
        workspace.config.members,
      ),
    [workspace.config.budgetRules, workspace.logs, workspace.receipts, workspace.config.members],
  );

  const setApiKey = useCallback((nextKey: string, options?: { persist?: boolean }) => {
    const trimmed = nextKey.trim();
    const shouldPersist = options?.persist ?? true;
    setApiKeyState(trimmed);
    if (!trimmed) {
      setIsApiKeySessionOnly(false);
      saveStoredApiKey('');
      return;
    }
    if (shouldPersist) {
      setIsApiKeySessionOnly(false);
      saveStoredApiKey(trimmed);
    } else {
      setIsApiKeySessionOnly(true);
      // 공용 PC 보호: 기존에 localStorage에 남아있던 키까지 즉시 삭제
      saveStoredApiKey('');
    }
  }, []);

  const updateConfig = useCallback((updater: (prev: PlcConfig) => PlcConfig) => {
    setWorkspace((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      config: updater(prev.config),
    }));
  }, []);

  const addLog = useCallback((log: ActivitySessionLog) => {
    setWorkspace((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      logs: [...prev.logs, log].sort((a, b) => a.sessionNumber - b.sessionNumber),
    }));
  }, []);

  const updateLog = useCallback(
    (id: string, updater: (prev: ActivitySessionLog) => ActivitySessionLog) => {
      setWorkspace((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        logs: prev.logs
          .map((l) => (l.id === id ? updater(l) : l))
          .sort((a, b) => a.sessionNumber - b.sessionNumber),
      }));
    },
    [],
  );

  const deleteLog = useCallback(
    (id: string) => {
      setWorkspace((prev) => {
        const target = prev.logs.find((l) => l.id === id);
        if (target) {
          const linkedReceiptIds = prev.receipts
            .filter((r) => r.sessionId === id)
            .map((r) => r.id);
          registerUndo({
            label: `제${target.sessionNumber}회차 활동록 삭제됨`,
            restore: () => {
              setWorkspace((cur) => ({
                ...cur,
                updatedAt: new Date().toISOString(),
                logs: [...cur.logs, target].sort((a, b) => a.sessionNumber - b.sessionNumber),
                receipts: cur.receipts.map((r) =>
                  linkedReceiptIds.includes(r.id) ? { ...r, sessionId: target.id } : r,
                ),
              }));
              clearUndo();
            },
          });
        }
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          logs: prev.logs.filter((l) => l.id !== id),
          receipts: prev.receipts.map((r) =>
            r.sessionId === id ? { ...r, sessionId: undefined } : r,
          ),
        };
      });
    },
    [registerUndo, clearUndo],
  );

  const addReceipts = useCallback((newReceipts: ParsedReceipt[]) => {
    setWorkspace((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      receipts: [...prev.receipts, ...newReceipts],
    }));
  }, []);

  const updateReceipt = useCallback(
    (id: string, updater: (prev: ParsedReceipt) => ParsedReceipt) => {
      setWorkspace((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        receipts: prev.receipts.map((r) => (r.id === id ? updater(r) : r)),
      }));
    },
    [],
  );

  const deleteReceipt = useCallback(
    (id: string) => {
      setWorkspace((prev) => {
        const target = prev.receipts.find((r) => r.id === id);
        if (target) {
          registerUndo({
            label: `[${target.merchantName}] 영수증 삭제됨`,
            restore: () => {
              setWorkspace((cur) => ({
                ...cur,
                updatedAt: new Date().toISOString(),
                receipts: [...cur.receipts, target],
              }));
              clearUndo();
            },
          });
        }
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          receipts: prev.receipts.filter((r) => r.id !== id),
        };
      });
    },
    [registerUndo, clearUndo],
  );

  const setFinalReport = useCallback((report: PlcFinalReport | null) => {
    setWorkspace((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      finalReport: report,
    }));
  }, []);

  const switchWorkspace = useCallback(async (id: string) => {
    const found = await loadWorkspaceById(id);
    if (found) {
      setWorkspace(found);
      const meta = await listWorkspacesMeta();
      setWorkspacesMeta(meta);
    }
  }, []);

  const createNewWorkspace = useCallback(async (name?: string) => {
    const blank = createBlankWorkspace();
    if (name && name.trim()) {
      blank.config.communityName = name.trim();
    }
    await saveWorkspaceToDb(blank);
    setWorkspace(blank);
    const meta = await listWorkspacesMeta();
    setWorkspacesMeta(meta);
  }, []);

  const rolloverToNextYear = useCallback(async () => {
    const nextWs = createRolloverWorkspace(workspace);
    await saveWorkspaceToDb(nextWs);
    setWorkspace(nextWs);
    const meta = await listWorkspacesMeta();
    setWorkspacesMeta(meta);
  }, [workspace]);

  const deleteWorkspace = useCallback(
    async (id: string) => {
      await deleteWorkspaceFromDb(id);
      const meta = await listWorkspacesMeta();
      setWorkspacesMeta(meta);
      if (workspace.id === id) {
        if (meta[0]) {
          const next = await loadWorkspaceById(meta[0].id);
          if (next) {
            setWorkspace(next);
            return;
          }
        }
        const fresh = createBlankWorkspace();
        await saveWorkspaceToDb(fresh);
        setWorkspace(fresh);
        setWorkspacesMeta(await listWorkspacesMeta());
      }
    },
    [workspace.id],
  );

  const loadSampleData = useCallback(() => {
    setWorkspace((prev) => createSampleWorkspace(prev.id));
  }, []);

  const resetToBlank = useCallback(() => {
    setWorkspace((prev) => createBlankWorkspace(prev.id));
  }, []);

  const exportBackupJson = useCallback(
    () => serializeWorkspaceBackup(workspace),
    [workspace],
  );

  const exportAnonymizedTemplateJson = useCallback(
    () => serializeAnonymizedTemplate(workspace),
    [workspace],
  );

  const importBackupJson = useCallback((jsonText: string) => {
    const parsed = parseWorkspaceBackup(jsonText);
    setWorkspace((prev) => ({
      ...parsed,
      id: parsed.id || prev.id || `ws-import-${Date.now().toString(36)}`,
    }));
  }, []);

  return {
    workspace,
    workspacesMeta,
    audit,
    apiKey,
    isApiKeySessionOnly,
    isHydrated,
    saveStatus,
    undoItem,
    clearUndo,
    setApiKey,
    updateConfig,
    addLog,
    updateLog,
    deleteLog,
    addReceipts,
    updateReceipt,
    deleteReceipt,
    setFinalReport,
    switchWorkspace,
    createNewWorkspace,
    rolloverToNextYear,
    deleteWorkspace,
    loadSampleData,
    resetToBlank,
    exportBackupJson,
    exportAnonymizedTemplateJson,
    importBackupJson,
  };
}
