import React, { useState } from 'react';
import {
  VOICE_ACTORS,
  DIALECT_OPTIONS,
  VOICE_FILTERS,
  DialectId,
  VoiceFilterId,
  StudioFolder,
  PronunciationRule,
  GeneratedSpeech,
} from '../types';
import { generateSpeechWithBlob, applyPronunciationDictionary } from '../services/geminiService';

interface BatchModalProps {
  lang: 'en' | 'ar';
  defaultActorId: string;
  defaultDialect: DialectId;
  defaultFilterId: VoiceFilterId;
  defaultMasterEnabled: boolean;
  folders: StudioFolder[];
  dictionaryRules: PronunciationRule[];
  onBatchItemCreated: (speech: GeneratedSpeech, blob: Blob) => void;
  onClose: () => void;
}

interface BatchResult {
  label: string;
  text: string;
  url: string;
  status: 'done' | 'error';
  error?: string;
}

export const BatchModal: React.FC<BatchModalProps> = ({
  lang,
  defaultActorId,
  defaultDialect,
  defaultFilterId,
  defaultMasterEnabled,
  folders,
  dictionaryRules,
  onBatchItemCreated,
  onClose,
}) => {
  const [rawLines, setRawLines] = useState(
    'ترحيب | أهلاً بيكم في خدمة عملاء شركتنا، اختار رقم واحد للمبيعات.\nانتظار | لحظة واحدة من فضلك، جاري توصيلك بأقرب ممثل خدمة.\nشكر | شكراً لتواصلك معانا، يومك سعيد!'
  );
  const [actorId, setActorId] = useState(defaultActorId);
  const [dialect, setDialect] = useState<DialectId>(defaultDialect);
  const [filterId, setFilterId] = useState<VoiceFilterId>(defaultFilterId);
  const [masterEnabled, setMasterEnabled] = useState(defaultMasterEnabled);
  const [folderId, setFolderId] = useState<string>(folders[0]?.id || 'folder_general');
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [results, setResults] = useState<BatchResult[]>([]);

  const parsedLines = rawLines
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      const parts = line.split('|');
      if (parts.length >= 2) {
        return { label: parts[0].trim() || `line_${i + 1}`, text: parts.slice(1).join('|').trim() };
      }
      return { label: `line_${i + 1}`, text: line };
    })
    .filter((item) => item.text.length > 0);

  const handleRunBatch = async () => {
    if (parsedLines.length === 0 || isRunning) return;
    const actor = VOICE_ACTORS.find((a) => a.id === actorId) || VOICE_ACTORS[0];
    setIsRunning(true);
    setResults([]);
    setProgress({ current: 0, total: parsedLines.length });

    const out: BatchResult[] = [];
    for (let i = 0; i < parsedLines.length; i++) {
      const item = parsedLines[i];
      setProgress({ current: i + 1, total: parsedLines.length });
      try {
        const processed = applyPronunciationDictionary(item.text, dictionaryRules);
        const { blob, url } = await generateSpeechWithBlob(processed, actor, null, '', dialect);
        const speech: GeneratedSpeech = {
          id: `batch_${Date.now()}_${i}`,
          text: item.text,
          actor,
          preset: null,
          dialect,
          folderId,
          filterId,
          masterEnabled,
          audioUrl: url,
          timestamp: Date.now() + i,
        };
        onBatchItemCreated(speech, blob);
        out.push({ label: item.label, text: item.text, url, status: 'done' });
      } catch (e: any) {
        out.push({
          label: item.label,
          text: item.text,
          url: '',
          status: 'error',
          error: e?.message || 'Error',
        });
      }
      setResults([...out]);
    }
    setIsRunning(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => !isRunning && onClose()}
    >
      <div
        className="w-full max-w-3xl bg-panel border border-line-strong rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        <div className="px-6 py-4 border-b border-line bg-elevated flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-black text-lg text-ink-primary">
              {lang === 'ar' ? 'التوليد بالجملة (Batch / IVR)' : 'Batch WAV Generator'}
            </h2>
            <p className="text-xs font-bold text-ink-muted mt-0.5">
              {lang === 'ar'
                ? 'حط كل جملة في سطر (وتقدر تسمّيها بالشكل: الاسم | الجملة) وهتتحفظ كلها في المجلد المختار.'
                : 'One line per file (optional: label | text). Every generated WAV saves directly to the folder.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isRunning}
            onClick={onClose}
            className="btn-tactile w-10 h-10 rounded-xl bg-well border border-line-strong text-ink-secondary hover:text-ink-primary disabled:opacity-40 inline-flex items-center justify-center shrink-0"
          >
            <i className="fas fa-times text-sm" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-well border border-line-strong text-xs font-bold text-ink-primary"
            >
              {VOICE_ACTORS.map((a) => (
                <option key={a.id} value={a.id}>
                  {lang === 'ar' ? a.nameAr : a.name}
                </option>
              ))}
            </select>

            <select
              value={dialect}
              onChange={(e) => setDialect(e.target.value as DialectId)}
              className="px-3 py-2.5 rounded-xl bg-well border border-line-strong text-xs font-bold text-ink-primary"
            >
              {DIALECT_OPTIONS.map((d) => (
                <option key={d.id} value={d.id}>
                  {lang === 'ar' ? d.shortAr : d.shortEn}
                </option>
              ))}
            </select>

            <select
              value={filterId}
              onChange={(e) => setFilterId(e.target.value as VoiceFilterId)}
              className="px-3 py-2.5 rounded-xl bg-well border border-line-strong text-xs font-bold text-ink-primary"
            >
              {VOICE_FILTERS.map((f) => (
                <option key={f.id} value={f.id}>
                  {lang === 'ar' ? f.labelAr : f.labelEn}
                </option>
              ))}
            </select>

            <select
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-well border border-line-strong text-xs font-bold text-ink-primary"
            >
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {lang === 'ar' ? `مجلد: ${f.name}` : `Folder: ${f.name}`}
                </option>
              ))}
            </select>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-extrabold text-ink-primary cursor-pointer">
            <input
              type="checkbox"
              checked={masterEnabled}
              onChange={(e) => setMasterEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#ff5436]"
            />
            <span>{lang === 'ar' ? 'تفعيل ماسترينج وتوحيد الصوت الإذاعي لجميع الملفات' : 'Apply Broadcast Mastering to all outputs'}</span>
          </label>

          <textarea
            rows={6}
            dir="rtl"
            value={rawLines}
            disabled={isRunning}
            onChange={(e) => setRawLines(e.target.value)}
            className="w-full p-4 rounded-xl bg-well border border-line-strong text-sm font-bold text-ink-primary leading-relaxed focus:border-signal focus:outline-none resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs font-bold text-ink-muted tabular-nums">
              {parsedLines.length} {lang === 'ar' ? 'ملفات جاهزة للتوليد' : 'files queued'}
            </span>
            <button
              type="button"
              disabled={isRunning || parsedLines.length === 0}
              onClick={handleRunBatch}
              className="btn-tactile h-12 px-7 rounded-xl bg-signal text-signal-ink hover:bg-signal-hover disabled:opacity-40 shadow-cta text-sm font-extrabold inline-flex items-center gap-2.5"
            >
              <i className={`fas ${isRunning ? 'fa-circle-notch fa-spin' : 'fa-bolt'} text-xs`} />
              <span>
                {isRunning
                  ? (lang === 'ar' ? `جارٍ التوليد (${progress.current}/${progress.total})...` : `Generating (${progress.current}/${progress.total})...`)
                  : (lang === 'ar' ? 'توليد وحفظ الكل' : 'Generate All')}
              </span>
            </button>
          </div>

          {results.length > 0 && (
            <div className="divide-y divide-line border border-line rounded-xl overflow-hidden bg-elevated">
              {results.map((r, i) => (
                <div key={i} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-ink-primary">{r.label}</div>
                    <div className="font-bold text-ink-muted truncate" dir="rtl">{r.status === 'error' ? r.error : r.text}</div>
                  </div>
                  {r.status === 'done' ? (
                    <a
                      href={r.url}
                      download={`${r.label.replace(/\s+/g, '_')}.wav`}
                      className="btn-tactile h-8 px-3 rounded-lg bg-well border border-line-strong text-ink-primary hover:border-signal hover:text-signal font-extrabold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <i className="fas fa-download text-[10px]" />
                      <span>WAV</span>
                    </a>
                  ) : (
                    <span className="text-signal font-extrabold shrink-0">{lang === 'ar' ? 'فشل' : 'Failed'}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
