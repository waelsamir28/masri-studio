import React, { useRef, useState } from 'react';
import { exportFullBackup, importFullBackup } from '../services/storage';

interface BackupModalProps {
  lang: 'en' | 'ar';
  recordingCount: number;
  folderCount: number;
  personaCount: number;
  ruleCount: number;
  onBackupRestored: () => void;
  onClose: () => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  lang,
  recordingCount,
  folderCount,
  personaCount,
  ruleCount,
  onBackupRestored,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleExport = async () => {
    setIsExporting(true);
    setStatusMsg(null);
    try {
      const { blob, recordingCount: count } = await exportFullBackup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `MasriVoiceStudio_Backup_${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setStatusMsg({
        type: 'ok',
        text: lang === 'ar'
          ? `تم تصدير النسخة الاحتياطية بنجاح (${count} تسجيل + الإعدادات والمجلدات).`
          : `Backup exported (${count} recordings + settings).`,
      });
    } catch (e: any) {
      setStatusMsg({
        type: 'err',
        text: e?.message || (lang === 'ar' ? 'تعذر تصدير النسخة الاحتياطية.' : 'Export failed.'),
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsImporting(true);
    setStatusMsg(null);
    try {
      const stats = await importFullBackup(file);
      onBackupRestored();
      setStatusMsg({
        type: 'ok',
        text: lang === 'ar'
          ? `تمت الاستعادة بنجاح: ${stats.recordingCount} تسجيل، ${stats.folderCount} مجلد، ${stats.personaCount} شخصية، ${stats.ruleCount} قاعدة نطق.`
          : `Restored ${stats.recordingCount} takes, ${stats.folderCount} folders, ${stats.personaCount} personas.`,
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'err',
        text: err?.message || (lang === 'ar' ? 'ملف النسخة الاحتياطية غير صالح.' : 'Invalid backup file.'),
      });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-panel border border-line-strong rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-line bg-elevated flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-extrabold text-lg text-ink-primary">
              {lang === 'ar' ? 'النسخ الاحتياطي واستعادة البيانات' : 'Backup & Restore'}
            </h2>
            <p className="text-xs font-semibold text-ink-muted mt-0.5">
              {lang === 'ar'
                ? 'صدّر كل تسجيلاتك الصوتية والمجلدات والشخصيات والقاموس في ملف JSON واحد.'
                : 'Export or restore all recordings, folders, personas, and settings as JSON.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile w-10 h-10 rounded-xl bg-well border border-line text-ink-secondary hover:text-ink-primary hover:border-line-strong inline-flex items-center justify-center shrink-0"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
          >
            <i className="fas fa-times text-sm" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Summary Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            {[
              { labelAr: 'التسجيلات', labelEn: 'Takes', count: recordingCount, icon: 'fa-wave-square' },
              { labelAr: 'المجلدات', labelEn: 'Folders', count: folderCount, icon: 'fa-folder' },
              { labelAr: 'الشخصيات', labelEn: 'Personas', count: personaCount, icon: 'fa-id-badge' },
              { labelAr: 'قواعد النطق', labelEn: 'Rules', count: ruleCount, icon: 'fa-book' },
            ].map((item) => (
              <div key={item.labelEn} className="p-3.5 rounded-xl bg-well border border-line">
                <i className={`fas ${item.icon} text-signal text-xs mb-1.5`} />
                <div className="font-mono text-xl font-black text-ink-primary tabular-nums">{item.count}</div>
                <div className="text-[11px] font-bold text-ink-muted">{lang === 'ar' ? item.labelAr : item.labelEn}</div>
              </div>
            ))}
          </div>

          {statusMsg && (
            <div
              className={`px-4 py-3 rounded-xl border text-xs font-extrabold flex items-center gap-2 ${
                statusMsg.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                  : 'bg-signal-soft border-signal/40 text-signal'
              }`}
            >
              <i className={`fas ${statusMsg.type === 'ok' ? 'fa-circle-check' : 'fa-circle-exclamation'}`} />
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Export / Import Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isExporting || isImporting}
              onClick={handleExport}
              className="btn-tactile py-4 px-5 rounded-xl bg-signal text-signal-ink hover:bg-signal-hover shadow-cta disabled:opacity-50 text-sm font-extrabold flex flex-col items-center gap-1.5"
            >
              <i className={`fas ${isExporting ? 'fa-circle-notch fa-spin' : 'fa-cloud-arrow-down'} text-lg`} />
              <span>{isExporting ? (lang === 'ar' ? 'جارٍ التصدير...' : 'Exporting...') : (lang === 'ar' ? 'تصدير نسخة احتياطية JSON' : 'Export JSON Backup')}</span>
            </button>

            <button
              type="button"
              disabled={isExporting || isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="btn-tactile py-4 px-5 rounded-xl bg-well border-2 border-line-strong text-ink-primary hover:border-signal disabled:opacity-50 text-sm font-extrabold flex flex-col items-center gap-1.5"
            >
              <i className={`fas ${isImporting ? 'fa-circle-notch fa-spin' : 'fa-cloud-arrow-up'} text-lg text-ambermark`} />
              <span>{isImporting ? (lang === 'ar' ? 'جارٍ الاستعادة...' : 'Restoring...') : (lang === 'ar' ? 'استعادة من ملف JSON' : 'Restore from JSON')}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-line bg-elevated flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile h-10 px-6 rounded-xl bg-well border border-line-strong text-ink-primary hover:bg-panel text-sm font-extrabold"
          >
            {lang === 'ar' ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
