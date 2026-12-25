import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBlankWorkspace, createSampleWorkspace } from '../data/sampleWorkspace';
import { auditPlcBudget } from '../services/budget/plcBudgetEngine';
import {
  loadStoredApiKey,
  loadWorkspaceFromDb,
  parseWorkspaceBackup,
  saveStoredApiKey,
  saveWorkspaceToDb,
  serializeWorkspaceBackup,
} from '../services/storage/plcDb';
import type {
  ActivitySessionLog,
  BudgetAuditReport,
  ParsedReceipt,
  PlcConfig,
  PlcFinalReport,
  PlcWorkspaceData,
} from '../types/plc';

export interface UsePlcWorkspaceResult {
  workspace: PlcWorkspaceData;
  audit: BudgetAuditReport;
  apiKey: string;
  isHydrated: boolean;
  saveStatus: 'saved' | 'saving' | 'error';
  setApiKey: (key: string) => void;
  updateConfig: (updater: (prev: PlcConfig) => PlcConfig) => void;
  addLog: (log: ActivitySessionLog) => void;
  updateLog: (id: string, updater: (prev: ActivitySessionLog) => ActivitySessionLog) => void;
  deleteLog: (id: string) => void;
  addReceipts: (newReceipts: ParsedReceipt[]) => void;
  updateReceipt: (id: string, updater: (prev: ParsedReceipt) => ParsedReceipt) => void;
  deleteReceipt: (id: string) => void;
  setFinalReport: (report: PlcFinalReport | null) => void;
  loadSampleData: () => void;
  resetToBlank: () => void;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => void;
}

export function usePlcWorkspace(): UsePlcWorkspaceResult {
  const [workspace, setWorkspace] = useState<PlcWorkspaceData>(() => createSampleWorkspace());
  const [apiKey, setApiKeyState] = useState<string>(() => loadStoredApiKey());
  const [isHydrated, setIsHydrated] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    loadWorkspaceFromDb()
      .then((stored) => {
        if (!active) return;
        if (stored) {
          setWorkspace(stored);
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
        .then(() => setSaveStatus('saved'))
        .catch(() => setSaveStatus('error'));
    }, 280);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [workspace, isHydrated]);

  const audit = useMemo(
    () => auditPlcBudget(workspace.config.budgetRules, workspace.logs, workspace.receipts),
    [workspace.config.budgetRules, workspace.logs, workspace.receipts],
  );

  const setApiKey = useCallback((nextKey: string) => {
    setApiKeyState(nextKey);
    saveStoredApiKey(nextKey);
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

  const deleteLog = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      logs: prev.logs.filter((l) => l.id !== id),
      receipts: prev.receipts.map((r) =>
        r.sessionId === id ? { ...r, sessionId: undefined } : r,
      ),
    }));
  }, []);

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

  const deleteReceipt = useCallback((id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      receipts: prev.receipts.filter((r) => r.id !== id),
    }));
  }, []);

  const setFinalReport = useCallback((report: PlcFinalReport | null) => {
    setWorkspace((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      finalReport: report,
    }));
  }, []);

  const loadSampleData = useCallback(() => {
    setWorkspace(createSampleWorkspace());
  }, []);

  const resetToBlank = useCallback(() => {
    setWorkspace(createBlankWorkspace());
  }, []);

  const exportBackupJson = useCallback(
    () => serializeWorkspaceBackup(workspace),
    [workspace],
  );

  const importBackupJson = useCallback((jsonText: string) => {
    const parsed = parseWorkspaceBackup(jsonText);
    setWorkspace(parsed);
  }, []);

  return {
    workspace,
    audit,
    apiKey,
    isHydrated,
    saveStatus,
    setApiKey,
    updateConfig,
    addLog,
    updateLog,
    deleteLog,
    addReceipts,
    updateReceipt,
    deleteReceipt,
    setFinalReport,
    loadSampleData,
    resetToBlank,
    exportBackupJson,
    importBackupJson,
  };
}
