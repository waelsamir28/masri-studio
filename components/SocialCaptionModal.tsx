import React, { useEffect, useState } from 'react';
import { GeneratedSpeech } from '../types';
import { generateSocialCaption } from '../services/geminiService';

interface SocialCaptionModalProps {
  speech: GeneratedSpeech;
  lang: 'en' | 'ar';
  onClose: () => void;
}

export const SocialCaptionModal: React.FC<SocialCaptionModalProps> = ({ speech, lang, onClose }) => {
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadCaption = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await generateSocialCaption(speech.text, speech.dialect || 'cairo');
      setTitle(res.title);
      setCaption(res.caption);
      setHashtags(res.hashtags);
    } catch (e: any) {
      setError(e?.message || (lang === 'ar' ? 'تعذر توليد الكابشن الآن.' : 'Failed to generate caption.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCaption();
  }, [speech.id]);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {}
  };

  const formattedHashtags = hashtags
    .map((h) => (h.trim().startsWith('#') ? h.trim() : `#${h.trim().replace(/\s+/g, '_')}`))
    .filter((h) => h.length > 1)
    .join(' ');

  const fullPost = [title, caption, formattedHashtags].filter(Boolean).join('\n\n');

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
              {lang === 'ar' ? 'عنوان وكابشن وهاشتاجات للريلز' : 'Social Caption & Hashtags'}
            </h2>
            <p className="text-xs font-semibold text-ink-muted mt-0.5">
              {lang === 'ar' ? 'جاهز للنسخ مباشرة على TikTok وReels وYouTube Shorts.' : 'Ready to copy for TikTok, Reels, and Shorts.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile w-10 h-10 rounded-xl bg-well border border-line text-ink-secondary hover:text-ink-primary inline-flex items-center justify-center shrink-0"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
          >
            <i className="fas fa-times text-sm" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center gap-3 text-ink-secondary">
              <i className="fas fa-circle-notch fa-spin text-2xl text-signal" />
              <span className="text-sm font-extrabold">
                {lang === 'ar' ? 'جارٍ صياغة الهوك والكابشن والهاشتاجات بالمصري...' : 'Generating Egyptian hook & hashtags...'}
              </span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-signal-soft border border-signal/40 text-sm font-bold text-ink-primary flex items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="button"
                onClick={loadCaption}
                className="btn-tactile h-9 px-4 rounded-xl bg-signal text-white text-xs font-extrabold shrink-0"
              >
                {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
              </button>
            </div>
          ) : (
            <>
              {/* Hook Title */}
              <div className="p-4 rounded-xl bg-elevated border border-line space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-signal">{lang === 'ar' ? 'العنوان الجذاب (Hook)' : 'Hook Title'}</span>
                  <button
                    type="button"
                    onClick={() => copyText('title', title)}
                    className="btn-tactile px-2.5 py-1 rounded-lg bg-well border border-line-strong text-[11px] font-extrabold text-ink-primary hover:border-signal"
                  >
                    {copiedKey === 'title' ? (lang === 'ar' ? '✓ تم النسخ' : '✓ Copied') : (lang === 'ar' ? 'نسخ' : 'Copy')}
                  </button>
                </div>
                <p className="text-base font-black text-ink-primary leading-snug" dir="rtl">{title}</p>
              </div>

              {/* Caption */}
              <div className="p-4 rounded-xl bg-elevated border border-line space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-ambermark">{lang === 'ar' ? 'الكابشن' : 'Caption'}</span>
                  <button
                    type="button"
                    onClick={() => copyText('caption', caption)}
                    className="btn-tactile px-2.5 py-1 rounded-lg bg-well border border-line-strong text-[11px] font-extrabold text-ink-primary hover:border-signal"
                  >
                    {copiedKey === 'caption' ? (lang === 'ar' ? '✓ تم النسخ' : '✓ Copied') : (lang === 'ar' ? 'نسخ' : 'Copy')}
                  </button>
                </div>
                <p className="text-sm font-bold text-ink-secondary leading-relaxed whitespace-pre-line" dir="rtl">{caption}</p>
              </div>

              {/* Hashtags */}
              <div className="p-4 rounded-xl bg-elevated border border-line space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-ink-primary">{lang === 'ar' ? 'الهاشتاجات' : 'Hashtags'}</span>
                  <button
                    type="button"
                    onClick={() => copyText('tags', formattedHashtags)}
                    className="btn-tactile px-2.5 py-1 rounded-lg bg-well border border-line-strong text-[11px] font-extrabold text-ink-primary hover:border-signal"
                  >
                    {copiedKey === 'tags' ? (lang === 'ar' ? '✓ تم النسخ' : '✓ Copied') : (lang === 'ar' ? 'نسخ الكل' : 'Copy All')}
                  </button>
                </div>
                <div className="text-sm font-extrabold text-signal leading-relaxed" dir="rtl">{formattedHashtags}</div>
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-line bg-elevated flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={isLoading}
            onClick={loadCaption}
            className="btn-tactile h-10 px-4 rounded-xl bg-well border border-line-strong text-xs font-extrabold text-ink-primary hover:border-signal inline-flex items-center gap-2 disabled:opacity-40"
          >
            <i className="fas fa-rotate text-[11px]" />
            <span>{lang === 'ar' ? 'صياغة جديدة' : 'Regenerate'}</span>
          </button>

          <div className="flex items-center gap-2">
            {!isLoading && !error && (
              <button
                type="button"
                onClick={() => copyText('all', fullPost)}
                className="btn-tactile h-10 px-5 rounded-xl bg-signal text-signal-ink hover:bg-signal-hover shadow-cta text-xs font-extrabold inline-flex items-center gap-2"
              >
                <i className="fas fa-copy text-xs" />
                <span>{copiedKey === 'all' ? (lang === 'ar' ? '✓ تم نسخ البوست بالكامل' : '✓ Full Post Copied') : (lang === 'ar' ? 'نسخ البوست بالكامل' : 'Copy Full Post')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile h-10 px-5 rounded-xl bg-well border border-line-strong text-ink-primary text-xs font-extrabold"
            >
              {lang === 'ar' ? 'تم' : 'Done'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
