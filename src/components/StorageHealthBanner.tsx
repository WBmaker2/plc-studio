import { useEffect, useState } from 'react';
import { HardDrive, ShieldAlert } from 'lucide-react';
import { loadLastBackupAt } from '../services/storage/plcDb';

interface StorageHealthBannerProps {
  lastBackupAtOverride?: string | null;
}

export function StorageHealthBanner({ lastBackupAtOverride }: StorageHealthBannerProps) {
  const [usageMb, setUsageMb] = useState<number | null>(null);
  const [quotaMb, setQuotaMb] = useState<number | null>(null);

  const lastBackupAt = lastBackupAtOverride ?? loadLastBackupAt();
  const daysSinceBackup = lastBackupAt
    ? Math.floor((Date.now() - Date.parse(lastBackupAt)) / (1000 * 60 * 60 * 24))
    : null;
  const needsBackupReminder = daysSinceBackup === null || daysSinceBackup >= 30;

  useEffect(() => {
    if (!navigator.storage?.estimate) return;
    navigator.storage
      .estimate()
      .then((est) => {
        if (typeof est.usage === 'number') {
          setUsageMb(Math.round((est.usage / (1024 * 1024)) * 10) / 10);
        }
        if (typeof est.quota === 'number') {
          setQuotaMb(Math.round(est.quota / (1024 * 1024)));
        }
      })
      .catch(() => {
        // ignore unsupported browser
      });
  }, []);

  return (
    <div className="rounded-xl border border-[#E2DFD5] bg-[#FAF9F5] p-3.5 text-xs space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#1C1B18]">
          <HardDrive className="h-3.5 w-3.5 text-[#1E4D3B]" aria-hidden="true" />
          로컬 IndexedDB 저장 상태
        </span>
        <span className="text-[11px] text-[#5C5A52] tabular-nums">
          {usageMb !== null
            ? `사용 중 ${usageMb} MB${quotaMb ? ` / 할당 가능 약 ${quotaMb.toLocaleString('ko-KR')} MB` : ''}`
            : '브라우저 로컬 안전 보관 중'}
        </span>
      </div>

      <div
        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] ${
          needsBackupReminder
            ? 'bg-amber-50 text-amber-900 border border-amber-200'
            : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
        }`}
      >
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          {daysSinceBackup === null
            ? '아직 JSON 백업 이력이 없습니다. 학기별 유실 방지를 위해 정기적으로 JSON 백업을 저장해 두세요.'
            : daysSinceBackup >= 30
              ? `마지막 JSON 백업 후 ${daysSinceBackup}일이 지났습니다. 최신 데이터 백업을 권장합니다.`
              : `최근 백업: ${lastBackupAt?.slice(0, 10)} (${daysSinceBackup === 0 ? '오늘' : `${daysSinceBackup}일 전`})`}
        </span>
      </div>
    </div>
  );
}
