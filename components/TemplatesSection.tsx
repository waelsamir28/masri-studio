import React, { useState } from 'react';
import {
  SCRIPT_TEMPLATES,
  TEMPLATE_CATEGORIES,
  ScriptTemplate,
  TemplateCategory,
} from '../data/scriptTemplates';
import { VOICE_PRESETS } from '../types';

interface TemplatesSectionProps {
  lang: 'en' | 'ar';
  mode?: 'inline' | 'page';
  onApplyTemplate: (template: ScriptTemplate, mode: 'replace' | 'append') => void;
}

export const TemplatesSection: React.FC<TemplatesSectionProps> = ({
  lang,
  mode = 'inline',
  onApplyTemplate,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | TemplateCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = SCRIPT_TEMPLATES.filter((t) => {
    const matchesCat = selectedCategory === 'ALL' || t.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      t.titleAr.includes(searchQuery.trim()) ||
      t.titleEn.toLowerCase().includes(q) ||
      t.text.includes(searchQuery.trim());
    return matchesCat && matchesSearch;
  });

  const getCategoryLabel = (cat: TemplateCategory) => {
    const item = TEMPLATE_CATEGORIES.find((c) => c.id === cat);
    return item ? (lang === 'ar' ? item.labelAr : item.labelEn) : cat;
  };

  const getPresetLabel = (presetId?: string) => {
    if (!presetId) return null;
    const found = VOICE_PRESETS.find((p) => p.id === presetId);
    if (!found) return null;
    return lang === 'ar' ? found.labelAr : found.label;
  };

  const inlineItems = mode === 'inline' ? filtered.slice(0, 6) : filtered;

  return (
    <section
      className={
        mode === 'page'
          ? 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6'
          : 'space-y-3'
      }
    >
      {/* Header Row */}
      <div
        className={
          mode === 'page'
            ? 'flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-line'
            : 'flex flex-wrap items-center justify-between gap-3'
        }
      >
        <div>
          {mode === 'page' ? (
            <>
              <h1 className="font-display text-2xl sm:text-3xl font-black text-ink-primary tracking-tight">
                {lang === 'ar' ? 'قوالب وجُمل جاهزة بالعامية المصرية' : 'Egyptian Arabic Script Templates'}
              </h1>
              <p className="text-sm font-bold text-ink-secondary mt-1.5 max-w-2xl">
                {lang === 'ar'
                  ? 'اختار أي قالب إعلاني أو درامي أو بودكاست أو كوميدي، وابعته فوراً للاستوديو مع النبرة المقترحة.'
                  : 'Pick a ready-made script and send it straight to the recording desk with its matching tone.'}
              </p>
            </>
          ) : (
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-sm font-extrabold text-ink-primary">
                {lang === 'ar' ? 'قوالب وجُمل جاهزة' : 'Ready-made templates'}
              </h2>
              <span className="font-mono text-xs font-bold text-ink-muted tabular-nums">
                {filtered.length}
              </span>
            </div>
          )}
        </div>

        {mode === 'page' && (
          <div className="relative">
            <i
              className={`fas fa-magnifying-glass text-xs text-ink-muted absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                lang === 'ar' ? 'right-3' : 'left-3'
              }`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'ar' ? 'ابحث في القوالب...' : 'Search templates...'}
              className={`w-60 sm:w-72 py-2.5 text-sm font-bold bg-well border border-line-strong rounded-xl text-ink-primary placeholder:text-ink-muted focus:border-signal focus:outline-none ${
                lang === 'ar' ? 'pr-9 pl-3' : 'pl-9 pr-3'
              }`}
            />
          </div>
        )}
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-4 overflow-x-auto no-scrollbar border-b border-line">
        {TEMPLATE_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`pb-2.5 pt-1 text-xs sm:text-sm font-extrabold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-signal text-ink-primary'
                  : 'border-transparent text-ink-muted hover:text-ink-secondary'
              }`}
            >
              {lang === 'ar' ? cat.labelAr : cat.labelEn}
            </button>
          );
        })}
      </div>

      {/* Templates Grid */}
      <div
        className={
          mode === 'page'
            ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4'
            : 'grid grid-cols-1 sm:grid-cols-2 gap-3'
        }
      >
        {inlineItems.map((template) => {
          const presetLabel = getPresetLabel(template.recommendedPresetId);

          if (mode === 'inline') {
            return (
              <div
                key={template.id}
                className="bg-panel border border-line-strong rounded-xl p-4 hover:border-signal/60 transition-colors flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs mb-1.5">
                    <span className="font-extrabold text-ink-primary truncate">
                      {lang === 'ar' ? template.titleAr : template.titleEn}
                    </span>
                    <span className="text-ink-muted" aria-hidden="true">·</span>
                    <span className="font-bold text-ink-muted shrink-0">
                      {getCategoryLabel(template.category)}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-ink-secondary line-clamp-2 leading-relaxed" dir="rtl">
                    {template.text}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-line">
                  <span className="text-[11px] font-bold text-ink-muted truncate">
                    {presetLabel ? (lang === 'ar' ? `نبرة: ${presetLabel}` : `Tone: ${presetLabel}`) : ''}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onApplyTemplate(template, 'append')}
                      className="btn-tactile px-2.5 py-1 rounded-lg bg-well border border-line text-[11px] font-extrabold text-ink-secondary hover:text-ink-primary"
                    >
                      {lang === 'ar' ? 'إضافة' : 'Append'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyTemplate(template, 'replace')}
                      className="btn-tactile px-3 py-1 rounded-lg bg-signal text-signal-ink hover:bg-signal-hover text-[11px] font-extrabold"
                    >
                      {lang === 'ar' ? 'استخدام' : 'Use'}
                    </button>
                  </div>
                </div>
              </div>
            );
          }

          return (
            <article
              key={template.id}
              className="bg-panel border border-line-strong rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-signal/60 transition-colors shadow-panel"
            >
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-ink-muted">
                  <span>{getCategoryLabel(template.category)}</span>
                  {presetLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{lang === 'ar' ? `نبرة مقترحة: ${presetLabel}` : `Suggested: ${presetLabel}`}</span>
                    </>
                  )}
                </div>
                <h3 className="font-display text-base font-extrabold text-ink-primary">
                  {lang === 'ar' ? template.titleAr : template.titleEn}
                </h3>
                <p
                  className="text-sm font-bold text-ink-secondary leading-relaxed line-clamp-4"
                  dir="rtl"
                >
                  {template.text}
                </p>
              </div>

              <div className="flex items-center gap-2.5 pt-3 border-t border-line">
                <button
                  type="button"
                  onClick={() => onApplyTemplate(template, 'append')}
                  className="btn-tactile h-10 px-4 rounded-xl border border-line-strong bg-well text-xs font-extrabold text-ink-primary hover:border-signal whitespace-nowrap shrink-0"
                >
                  {lang === 'ar' ? 'إضافة للنص' : 'Append'}
                </button>
                <button
                  type="button"
                  onClick={() => onApplyTemplate(template, 'replace')}
                  className="btn-tactile flex-1 h-10 px-4 rounded-xl bg-signal text-signal-ink hover:bg-signal-hover shadow-cta text-xs font-extrabold whitespace-nowrap"
                >
                  {lang === 'ar' ? 'افتح في الاستوديو' : 'Use in Studio'}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="py-10 text-center text-sm font-bold text-ink-muted">
          {lang === 'ar' ? 'لا توجد قوالب مطابقة للبحث.' : 'No templates match your search.'}
        </div>
      )}
    </section>
  );
};
