import React, { useState, useRef, useEffect } from 'react';
import { VOICE_ACTORS, VoiceActor, Gender, DialectId, PronunciationRule } from '../types';
import { generateSpeech, applyPronunciationDictionary } from '../services/geminiService';
import { VoiceProcessor } from '../services/audioMixer';
import { getActorSwatch } from './actorStyles';

interface VoiceLibraryViewProps {
  selectedActorId: string;
  onSelectActor: (actorId: string) => void;
  selectedDialect: DialectId;
  previewText: string;
  favoriteActorIds: string[];
  onToggleFavoriteActor: (actorId: string) => void;
  dictionaryRules: PronunciationRule[];
  onOpenDictionary: () => void;
  lang: 'en' | 'ar';
}

export const VoiceLibraryView: React.FC<VoiceLibraryViewProps> = ({
  selectedActorId,
  onSelectActor,
  selectedDialect,
  previewText,
  favoriteActorIds,
  onToggleFavoriteActor,
  dictionaryRules,
  onOpenDictionary,
  lang,
}) => {
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'FAV' | Gender>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const previewCache = useRef<Record<string, string>>({});
  const processorRef = useRef<VoiceProcessor | null>(null);

  useEffect(() => {
    processorRef.current = new VoiceProcessor();
    return () => {
      processorRef.current?.stop();
    };
  }, []);

  const handlePreview = async (actor: VoiceActor) => {
    setPreviewError(null);
    if (previewPlayingId === actor.id) {
      processorRef.current?.stop();
      setPreviewPlayingId(null);
      return;
    }
    if (previewLoadingId) return;

    processorRef.current?.stop();
    setPreviewPlayingId(null);
    setPreviewLoadingId(actor.id);

    try {
      const processedPreview = applyPronunciationDictionary(previewText, dictionaryRules);
      const cacheKey = `${actor.id}::${selectedDialect}::${processedPreview}`;
      let audioUrl = previewCache.current[cacheKey];
      if (!audioUrl) {
        audioUrl = await generateSpeech(processedPreview, actor, null, '', selectedDialect);
        previewCache.current[cacheKey] = audioUrl;
      }
      setPreviewLoadingId(null);
      setPreviewPlayingId(actor.id);
      await processorRef.current?.processAndPlay(audioUrl, 1.0, 1.0, () => {
        setPreviewPlayingId(null);
      });
    } catch (error: any) {
      setPreviewLoadingId(null);
      setPreviewPlayingId(null);
      const isLimit = error?.message && error.message.includes('Limit');
      setPreviewError(
        isLimit
          ? (lang === 'ar' ? 'تم تجاوز حد الاستخدام مؤقتاً' : 'Rate limit reached — please wait')
          : (lang === 'ar' ? 'تعذر تشغيل المعاينة الآن' : 'Preview unavailable right now')
      );
      setTimeout(() => setPreviewError(null), 4000);
    }
  };

  const filtered = VOICE_ACTORS.filter((actor) => {
    const matchesGender =
      genderFilter === 'ALL'
        ? true
        : genderFilter === 'FAV'
          ? favoriteActorIds.includes(actor.id)
          : actor.gender === genderFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      actor.name.toLowerCase().includes(q) ||
      actor.nameAr.includes(searchQuery.trim()) ||
      actor.description.toLowerCase().includes(q);
    return matchesGender && matchesSearch;
  });

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-line">
        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-black text-ink-primary tracking-tight">
            {lang === 'ar' ? 'مكتبة المؤدين الصوتيين' : 'Voice Casting Library'}
          </h1>
          <p className="text-sm font-bold text-ink-secondary max-w-2xl">
            {lang === 'ar'
              ? 'جرّب الأصوات بجملتك الخاصة، واحفظ الأصوات اللي بتحبها في المفضلة للوصول السريع.'
              : 'Audition voices with your custom phrase and star favorites for instant access.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenDictionary}
            className="btn-tactile h-10 px-4 rounded-xl bg-panel border border-line-strong text-xs font-extrabold text-ink-primary hover:border-signal inline-flex items-center gap-2 whitespace-nowrap"
          >
            <i className="fas fa-pen-to-square text-signal text-xs" />
            <span>{lang === 'ar' ? 'تعديل جملة المعاينة' : 'Edit Preview Phrase'}</span>
          </button>

          {/* Gender & Favorites Segmented Filter */}
          <div className="inline-flex p-1 rounded-xl bg-well border border-line-strong">
            {(['ALL', 'MALE', 'FEMALE', 'FAV'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenderFilter(g)}
                className={`btn-tactile px-3.5 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                  genderFilter === g
                    ? 'bg-panel text-ink-primary shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {g === 'FAV' && <i className="fas fa-star text-ambermark text-[10px]" />}
                <span>
                  {g === 'ALL'
                    ? (lang === 'ar' ? 'الكل' : 'All')
                    : g === 'MALE'
                      ? (lang === 'ar' ? 'رجال' : 'Male')
                      : g === 'FEMALE'
                        ? (lang === 'ar' ? 'سيدات' : 'Female')
                        : (lang === 'ar' ? `المفضلة (${favoriteActorIds.length})` : `Fav (${favoriteActorIds.length})`)}
                </span>
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative">
            <i className={`fas fa-magnifying-glass text-xs text-ink-muted absolute top-1/2 -translate-y-1/2 pointer-events-none ${lang === 'ar' ? 'right-3' : 'left-3'}`} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'ar' ? 'ابحث باسم المؤدي...' : 'Search voices...'}
              className={`w-48 sm:w-56 py-2 text-sm font-bold bg-well border border-line-strong rounded-xl text-ink-primary placeholder:text-ink-muted focus:border-signal focus:outline-none ${lang === 'ar' ? 'pr-9 pl-3' : 'pl-9 pr-3'}`}
            />
          </div>
        </div>
      </div>

      {/* Active Preview Phrase Strip */}
      <div className="px-4 py-3 rounded-xl bg-elevated border border-line flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-extrabold text-signal shrink-0">
            {lang === 'ar' ? 'جملة المعاينة الحالية:' : 'Preview phrase:'}
          </span>
          <span className="font-bold text-ink-primary truncate" dir="rtl">
            «{previewText}»
          </span>
        </div>
      </div>

      {previewError && (
        <div className="px-4 py-3 rounded-xl bg-signal-soft border border-signal text-sm font-bold text-ink-primary flex items-center gap-2.5">
          <i className="fas fa-circle-exclamation text-signal" />
          <span>{previewError}</span>
        </div>
      )}

      {/* Actor Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filtered.map((actor) => {
          const swatch = getActorSwatch(actor.id);
          const isSelected = actor.id === selectedActorId;
          const isFav = favoriteActorIds.includes(actor.id);
          const isPlaying = previewPlayingId === actor.id;
          const isLoading = previewLoadingId === actor.id;

          return (
            <div
              key={actor.id}
              className={`bg-panel border-2 rounded-2xl p-5 flex flex-col justify-between gap-5 transition-colors shadow-panel ${
                isSelected ? 'border-signal' : 'border-line hover:border-line-strong'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`w-12 h-12 rounded-xl ${swatch.bg} ${swatch.text} flex items-center justify-center font-display font-black text-lg shrink-0`}
                  aria-hidden="true"
                >
                  {(lang === 'ar' ? actor.nameAr : actor.name).charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-extrabold text-base text-ink-primary truncate">
                      {lang === 'ar' ? actor.nameAr : actor.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onToggleFavoriteActor(actor.id)}
                      className={`btn-tactile w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 ${
                        isFav ? 'text-ambermark' : 'text-ink-muted hover:text-ambermark'
                      }`}
                      aria-label={lang === 'ar' ? 'المفضلة' : 'Favorite'}
                    >
                      <i className={`${isFav ? 'fas' : 'far'} fa-star text-sm`} />
                    </button>
                  </div>
                  <p className="text-xs font-bold text-ink-secondary mt-0.5 line-clamp-2">
                    {actor.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-line">
                <button
                  type="button"
                  onClick={() => handlePreview(actor)}
                  disabled={!!previewLoadingId && !isLoading}
                  className={`btn-tactile h-10 px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 border whitespace-nowrap shrink-0 ${
                    isPlaying
                      ? 'bg-signal border-signal text-signal-ink shadow-cta'
                      : 'bg-well border-line-strong text-ink-primary hover:border-signal'
                  }`}
                >
                  {isLoading ? (
                    <i className="fas fa-circle-notch fa-spin text-[11px]" />
                  ) : (
                    <i className={`fas ${isPlaying ? 'fa-stop' : 'fa-play'} text-[10px]`} />
                  )}
                  <span>{isPlaying ? (lang === 'ar' ? 'إيقاف' : 'Stop') : (lang === 'ar' ? 'استماع' : 'Preview')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectActor(actor.id)}
                  className={`btn-tactile flex-1 h-10 px-3.5 rounded-xl text-xs font-extrabold whitespace-nowrap ${
                    isSelected
                      ? 'bg-signal-soft text-signal border border-signal/40'
                      : 'bg-ink-primary text-canvas hover:opacity-90'
                  }`}
                >
                  {isSelected
                    ? (lang === 'ar' ? 'مُختار حالياً' : 'Active')
                    : (lang === 'ar' ? 'استخدم الصوت' : 'Use Voice')}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="py-12 text-center text-sm font-bold text-ink-muted">
          {genderFilter === 'FAV'
            ? (lang === 'ar' ? 'مفيش أصوات مضافة للمفضلة لسه — دوس على النجمة جنب أي صوت.' : 'No favorite voices yet.')
            : (lang === 'ar' ? 'لا توجد نتائج مطابقة للبحث.' : 'No voices match your search.')}
        </div>
      )}
    </div>
  );
};
