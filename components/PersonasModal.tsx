import React, { useState } from 'react';
import {
  VoicePersona,
  VOICE_ACTORS,
  DIALECT_OPTIONS,
  VOICE_FILTERS,
  BACKGROUND_TRACKS,
  DialectId,
  BackgroundTrackId,
  VoiceFilterId,
} from '../types';

interface PersonasModalProps {
  lang: 'en' | 'ar';
  personas: VoicePersona[];
  currentConfig: {
    actorId: string;
    dialect: DialectId;
    presetId: string | null;
    customTone: string;
    bgTrack: BackgroundTrackId;
    bgVolume: number;
    filterId: VoiceFilterId;
    masterEnabled: boolean;
  };
  onSavePersona: (persona: VoicePersona) => void;
  onApplyPersona: (persona: VoicePersona) => void;
  onDeletePersona: (id: string) => void;
  onClose: () => void;
}

export const PersonasModal: React.FC<PersonasModalProps> = ({
  lang,
  personas,
  currentConfig,
  onSavePersona,
  onApplyPersona,
  onDeletePersona,
  onClose,
}) => {
  const [name, setName] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const persona: VoicePersona = {
      id: `persona_${Date.now()}`,
      name: name.trim(),
      actorId: currentConfig.actorId,
      dialect: currentConfig.dialect,
      presetId: currentConfig.presetId,
      customTone: currentConfig.customTone,
      speed: 1.0,
      pitch: 1.0,
      bgTrack: currentConfig.bgTrack,
      bgVolume: currentConfig.bgVolume,
      filterId: currentConfig.filterId,
      masterEnabled: currentConfig.masterEnabled,
    };
    onSavePersona(persona);
    setName('');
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
        <div className="px-6 py-4 border-b border-line bg-elevated flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-black text-lg text-ink-primary">
              {lang === 'ar' ? 'الشخصيات الصوتية المحفوظة (Brand Voices)' : 'Saved Brand Voice Personas'}
            </h2>
            <p className="text-xs font-bold text-ink-muted mt-0.5">
              {lang === 'ar'
                ? 'احفظ الإعدادات الحالية (المؤدي + اللهجة + النبرة + الفلتر + الموسيقى) واستخدمها بضغطة واحدة.'
                : 'Save your current actor, dialect, tone, filter, music, and mastering recipe as a reusable persona.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile w-10 h-10 rounded-xl bg-well border border-line-strong text-ink-secondary hover:text-ink-primary inline-flex items-center justify-center shrink-0"
          >
            <i className="fas fa-times text-sm" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto">
          <form onSubmit={handleSave} className="flex flex-col sm:flex-row gap-2.5 pb-6 border-b border-line">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={lang === 'ar' ? 'اسم الشخصية (مثال: صوت إعلانات الجمال)' : 'Persona name (e.g., Brand Promo Host)'}
              className="flex-1 px-4 py-2.5 rounded-xl bg-well border border-line-strong text-sm font-bold text-ink-primary focus:border-signal focus:outline-none"
            />
            <button
              type="submit"
              disabled={!name.trim()}
              className="btn-tactile h-11 px-6 rounded-xl bg-signal text-signal-ink hover:bg-signal-hover disabled:opacity-40 shadow-cta text-sm font-extrabold whitespace-nowrap shrink-0"
            >
              {lang === 'ar' ? 'حفظ الإعدادات الحالية' : 'Save Current'}
            </button>
          </form>

          <div className="space-y-3">
            {personas.map((p) => {
              const actor = VOICE_ACTORS.find((a) => a.id === p.actorId);
              const dialect = DIALECT_OPTIONS.find((d) => d.id === p.dialect);
              const filter = VOICE_FILTERS.find((f) => f.id === p.filterId);
              const music = BACKGROUND_TRACKS.find((b) => b.id === p.bgTrack);

              return (
                <div
                  key={p.id}
                  className="p-4 rounded-xl bg-elevated border border-line-strong flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="font-display font-extrabold text-base text-ink-primary truncate">
                      {p.name}
                    </div>
                    <div className="text-xs font-bold text-ink-muted flex flex-wrap items-center gap-x-2">
                      <span>{actor ? (lang === 'ar' ? actor.nameAr : actor.name) : ''}</span>
                      <span>·</span>
                      <span>{dialect ? (lang === 'ar' ? dialect.shortAr : dialect.shortEn) : ''}</span>
                      <span>·</span>
                      <span>{filter ? (lang === 'ar' ? filter.labelAr : filter.labelEn) : ''}</span>
                      {p.bgTrack !== 'none' && music && (
                        <>
                          <span>·</span>
                          <span>{lang === 'ar' ? music.labelAr : music.labelEn}</span>
                        </>
                      )}
                      {p.masterEnabled && (
                        <>
                          <span>·</span>
                          <span className="text-signal">{lang === 'ar' ? 'ماسترينج' : 'Mastered'}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onApplyPersona(p);
                        onClose();
                      }}
                      className="btn-tactile h-9 px-4 rounded-xl bg-ink-primary text-canvas hover:opacity-90 text-xs font-extrabold whitespace-nowrap"
                    >
                      {lang === 'ar' ? 'تطبيق' : 'Apply'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePersona(p.id)}
                      className="btn-tactile w-9 h-9 rounded-xl text-ink-muted hover:text-signal hover:bg-signal-soft inline-flex items-center justify-center"
                    >
                      <i className="fas fa-trash-can text-xs" />
                    </button>
                  </div>
                </div>
              );
            })}
            {personas.length === 0 && (
              <div className="py-10 text-center text-sm font-bold text-ink-muted">
                {lang === 'ar'
                  ? 'مفيش شخصيات محفوظة لسه — اكتب اسم فوق واضغط حفظ الإعدادات الحالية.'
                  : 'No saved personas yet.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
