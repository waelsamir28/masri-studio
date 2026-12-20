import React, { useState } from 'react';
import { PronunciationRule } from '../types';
import { DEFAULT_PREVIEW_TEXT, DEFAULT_OUTRO_TAG } from '../services/storage';

interface DictionaryModalProps {
  lang: 'en' | 'ar';
  rules: PronunciationRule[];
  onChangeRules: (rules: PronunciationRule[]) => void;
  previewText: string;
  onChangePreviewText: (text: string) => void;
  outroTag: string;
  onChangeOutroTag: (tag: string) => void;
  onClose: () => void;
}

export const DictionaryModal: React.FC<DictionaryModalProps> = ({
  lang,
  rules,
  onChangeRules,
  previewText,
  onChangePreviewText,
  outroTag,
  onChangeOutroTag,
  onClose,
}) => {
  const [word, setWord] = useState('');
  const [pronunciation, setPronunciation] = useState('');
  const [draftPreview, setDraftPreview] = useState(previewText);
  const [draftOutro, setDraftOutro] = useState(outroTag);

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!word.trim() || !pronunciation.trim()) return;
    const next: PronunciationRule = {
      id: `rule_${Date.now()}`,
      word: word.trim(),
      pronunciation: pronunciation.trim(),
    };
    onChangeRules([next, ...rules]);
    setWord('');
    setPronunciation('');
  };

  const handleDeleteRule = (id: string) => {
    onChangeRules(rules.filter((r) => r.id !== id));
  };

  const handleSavePreview = () => {
    onChangePreviewText(draftPreview.trim() || DEFAULT_PREVIEW_TEXT);
  };

  const handleSaveOutro = () => {
    onChangeOutroTag(draftOutro.trim() || DEFAULT_OUTRO_TAG);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-panel border border-line-strong rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-line bg-elevated flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-extrabold text-lg text-ink-primary">
              {lang === 'ar' ? 'قاموس النطق وإعدادات المعاينة' : 'Pronunciation Dictionary & Preview'}
            </h2>
            <p className="text-xs font-semibold text-ink-muted mt-0.5">
              {lang === 'ar'
                ? 'ثبّت نطق أسماء البراندات والكلمات الأجنبية، وخصّص جملة تجربة الأصوات.'
                : 'Lock exact brand pronunciations and customize your voice audition phrase.'}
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

        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Custom Preview Phrase */}
          <section className="space-y-3 pb-6 border-b border-line">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-extrabold text-ink-primary">
                {lang === 'ar' ? 'جملة معاينة الأصوات المخصصة' : 'Custom Voice Preview Phrase'}
              </label>
              <button
                type="button"
                onClick={() => {
                  setDraftPreview(DEFAULT_PREVIEW_TEXT);
                  onChangePreviewText(DEFAULT_PREVIEW_TEXT);
                }}
                className="text-xs font-bold text-ink-muted hover:text-signal transition-colors"
              >
                {lang === 'ar' ? 'إعادة الافتراضي' : 'Reset default'}
              </button>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={draftPreview}
                onChange={(e) => setDraftPreview(e.target.value)}
                dir="rtl"
                placeholder={DEFAULT_PREVIEW_TEXT}
                className="flex-1 px-4 py-2.5 rounded-xl bg-well border border-line-strong text-sm font-bold text-ink-primary focus:border-signal focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSavePreview}
                className="btn-tactile h-11 px-5 rounded-xl bg-signal text-signal-ink hover:bg-signal-hover text-sm font-extrabold shadow-cta whitespace-nowrap shrink-0"
              >
                {lang === 'ar' ? 'حفظ الجملة' : 'Save Phrase'}
              </button>
            </div>
          </section>

          {/* Reusable Brand Outro Tag */}
          <section className="space-y-3 pb-6 border-b border-line">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-extrabold text-ink-primary">
                {lang === 'ar' ? 'خاتمة البراند الجاهزة (تُضاف بضغطة واحدة)' : 'Reusable Brand Outro Tag'}
              </label>
              <button
                type="button"
                onClick={() => {
                  setDraftOutro(DEFAULT_OUTRO_TAG);
                  onChangeOutroTag(DEFAULT_OUTRO_TAG);
                }}
                className="text-xs font-bold text-ink-muted hover:text-signal transition-colors"
              >
                {lang === 'ar' ? 'إعادة الافتراضي' : 'Reset default'}
              </button>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={draftOutro}
                onChange={(e) => setDraftOutro(e.target.value)}
                dir="rtl"
                placeholder={DEFAULT_OUTRO_TAG}
                className="flex-1 px-4 py-2.5 rounded-xl bg-well border border-line-strong text-sm font-bold text-ink-primary focus:border-signal focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveOutro}
                className="btn-tactile h-11 px-5 rounded-xl bg-ambermark text-black hover:opacity-90 text-sm font-extrabold whitespace-nowrap shrink-0"
              >
                {lang === 'ar' ? 'حفظ الخاتمة' : 'Save Outro'}
              </button>
            </div>
          </section>

          {/* Brand Dictionary */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-ink-primary">
                {lang === 'ar' ? 'قاموس نطق البراندات والمصطلحات' : 'Brand Pronunciation Rules'}
              </h3>
              <span className="font-mono text-xs font-bold text-ink-muted tabular-nums">
                {rules.length} {lang === 'ar' ? 'قاعدة' : 'rules'}
              </span>
            </div>

            <form onSubmit={handleAddRule} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={word}
                onChange={(e) => setWord(e.target.value)}
                placeholder={lang === 'ar' ? 'الكلمة في النص (مثال: الجمال)' : 'Word in script'}
                className="sm:col-span-5 px-3.5 py-2.5 rounded-xl bg-well border border-line-strong text-sm font-bold text-ink-primary focus:border-signal focus:outline-none"
              />
              <input
                type="text"
                value={pronunciation}
                onChange={(e) => setPronunciation(e.target.value)}
                placeholder={lang === 'ar' ? 'النطق المظبوط (مثال: الجَمَّال)' : 'Spoken form'}
                className="sm:col-span-5 px-3.5 py-2.5 rounded-xl bg-well border border-line-strong text-sm font-bold text-ink-primary focus:border-signal focus:outline-none"
              />
              <button
                type="submit"
                disabled={!word.trim() || !pronunciation.trim()}
                className="sm:col-span-2 btn-tactile h-11 rounded-xl bg-ink-primary text-canvas hover:opacity-90 disabled:opacity-40 text-sm font-extrabold whitespace-nowrap"
              >
                {lang === 'ar' ? 'إضافة' : 'Add'}
              </button>
            </form>

            <div className="divide-y divide-line border border-line rounded-xl overflow-hidden bg-elevated">
              {rules.map((rule) => (
                <div key={rule.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1 text-sm">
                    <span className="font-bold text-ink-secondary truncate">{rule.word}</span>
                    <i className={`fas ${lang === 'ar' ? 'fa-arrow-left' : 'fa-arrow-right'} text-[11px] text-signal shrink-0`} />
                    <span className="font-extrabold text-ink-primary truncate" dir="rtl">
                      {rule.pronunciation}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(rule.id)}
                    className="btn-tactile w-8 h-8 rounded-lg text-ink-muted hover:text-signal hover:bg-signal-soft inline-flex items-center justify-center shrink-0"
                    aria-label={lang === 'ar' ? 'حذف القاعدة' : 'Delete rule'}
                  >
                    <i className="fas fa-trash-can text-xs" />
                  </button>
                </div>
              ))}
              {rules.length === 0 && (
                <div className="py-8 text-center text-sm font-semibold text-ink-muted">
                  {lang === 'ar' ? 'مفيش قواعد مضافة لسه — ضيف أول كلمة فوق.' : 'No pronunciation rules added yet.'}
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="px-6 py-4 border-t border-line bg-elevated flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile h-10 px-6 rounded-xl bg-well border border-line-strong text-ink-primary hover:bg-panel text-sm font-extrabold"
          >
            {lang === 'ar' ? 'تم' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
