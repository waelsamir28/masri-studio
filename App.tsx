import React, { useState, useEffect, useRef } from 'react';
import { VoiceForm } from './components/SongForm';
import { ResultsView } from './components/ResultsView';
import { VoiceLibraryView } from './components/VoiceLibraryView';
import { TemplatesSection } from './components/TemplatesSection';
import { DictionaryModal } from './components/DictionaryModal';
import { BatchModal } from './components/BatchModal';
import { PersonasModal } from './components/PersonasModal';
import { BackupModal } from './components/BackupModal';
import { ScriptTemplate } from './data/scriptTemplates';
import {
  GeneratedSpeech,
  GenerationState,
  VoicePreset,
  VoiceActor,
  DialectId,
  DialogueTurn,
  SpeakerKey,
  BackgroundTrackId,
  VoiceFilterId,
  VoicePersona,
  StudioFolder,
  PronunciationRule,
  VOICE_ACTORS,
  VOICE_PRESETS,
} from './types';
import {
  generateSpeechWithBlob,
  generateDialogueSpeech,
  generateMultiSpeakerSpeech,
  applyPronunciationDictionary,
} from './services/geminiService';
import {
  saveRecordingToDB,
  updateRecordingMetaInDB,
  loadRecordingsFromDB,
  deleteRecordingFromDB,
  clearAllRecordingsFromDB,
  loadFavoriteActorIds,
  saveFavoriteActorIds,
  loadCustomPreviewText,
  saveCustomPreviewText,
  loadOutroTag,
  saveOutroTag,
  loadDictionaryRules,
  saveDictionaryRules,
  loadFolders,
  saveFolders,
  loadPersonas,
  savePersonas,
} from './services/storage';

type StudioTab = 'STUDIO' | 'TEMPLATES' | 'VOICES' | 'RECORDINGS';

const App: React.FC = () => {
  const [status, setStatus] = useState<GenerationState>(GenerationState.IDLE);
  const [history, setHistory] = useState<GeneratedSpeech[]>([]);
  const [activeTab, setActiveTab] = useState<StudioTab>('STUDIO');
  const [text, setText] = useState('');
  const [selectedActorId, setSelectedActorId] = useState<string>(VOICE_ACTORS[0].id);
  const [selectedCategory, setSelectedCategory] = useState<string>('GENERAL');
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>('p_natural');
  const [customTone, setCustomTone] = useState('');
  const [selectedDialect, setSelectedDialect] = useState<DialectId>('cairo');
  const [bgTrack, setBgTrack] = useState<BackgroundTrackId>('none');
  const [bgVolume, setBgVolume] = useState<number>(0.16);
  const [filterId, setFilterId] = useState<VoiceFilterId>('clean');
  const [masterEnabled, setMasterEnabled] = useState<boolean>(false);
  const [lang, setLang] = useState<'en' | 'ar'>('ar');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Persisted Preferences
  const [favoriteActorIds, setFavoriteActorIds] = useState<string[]>(() => loadFavoriteActorIds());
  const [previewText, setPreviewText] = useState<string>(() => loadCustomPreviewText());
  const [outroTag, setOutroTag] = useState<string>(() => loadOutroTag());
  const [dictionaryRules, setDictionaryRules] = useState<PronunciationRule[]>(() => loadDictionaryRules());
  const [folders, setFolders] = useState<StudioFolder[]>(() => loadFolders());
  const [personas, setPersonas] = useState<VoicePersona[]>(() => loadPersonas());

  // Modals
  const [isDictionaryOpen, setIsDictionaryOpen] = useState(false);
  const [isBatchOpen, setIsBatchOpen] = useState(false);
  const [isPersonasOpen, setIsPersonasOpen] = useState(false);
  const [isBackupOpen, setIsBackupOpen] = useState(false);

  const scriptTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const savedTheme = localStorage.getItem('masri-theme') as 'dark' | 'light' | null;
    const initialTheme = savedTheme || 'dark';
    setTheme(initialTheme);
    if (initialTheme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');

    loadRecordingsFromDB().then((saved) => {
      if (saved.length > 0) setHistory(saved);
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    localStorage.setItem('masri-theme', nextTheme);
    if (nextTheme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  };

  const handleToggleFavoriteActor = (actorId: string) => {
    setFavoriteActorIds((prev) => {
      const next = prev.includes(actorId) ? prev.filter((id) => id !== actorId) : [...prev, actorId];
      saveFavoriteActorIds(next);
      return next;
    });
  };

  const handleChangePreviewText = (val: string) => {
    setPreviewText(val);
    saveCustomPreviewText(val);
  };

  const handleChangeOutroTag = (val: string) => {
    setOutroTag(val);
    saveOutroTag(val);
  };

  const handleChangeDictionaryRules = (rules: PronunciationRule[]) => {
    setDictionaryRules(rules);
    saveDictionaryRules(rules);
  };

  const handleBackupRestored = () => {
    setFavoriteActorIds(loadFavoriteActorIds());
    setPreviewText(loadCustomPreviewText());
    setOutroTag(loadOutroTag());
    setDictionaryRules(loadDictionaryRules());
    setFolders(loadFolders());
    setPersonas(loadPersonas());
    loadRecordingsFromDB().then((saved) => setHistory(saved));
  };

  const handleCreateFolder = (name: string) => {
    const newFolder: StudioFolder = { id: `folder_${Date.now()}`, name };
    setFolders((prev) => {
      const next = [...prev, newFolder];
      saveFolders(next);
      return next;
    });
  };

  const handleMoveToFolder = (speechId: string, folderId: string) => {
    setHistory((prev) =>
      prev.map((item) => {
        if (item.id !== speechId) return item;
        const updated = { ...item, folderId };
        updateRecordingMetaInDB(updated);
        return updated;
      })
    );
  };

  const handleImportAudioFile = (file: File, folderId: string) => {
    const importedSpeech: GeneratedSpeech = {
      id: `imp_${Date.now()}`,
      text: file.name.replace(/\.[^/.]+$/, ''),
      actor: VOICE_ACTORS[0],
      preset: null,
      isImported: true,
      folderId,
      audioUrl: URL.createObjectURL(file),
      timestamp: Date.now(),
    };
    setHistory((prev) => [importedSpeech, ...prev]);
    saveRecordingToDB(importedSpeech, file);
  };

  const handleSavePersona = (persona: VoicePersona) => {
    setPersonas((prev) => {
      const next = [persona, ...prev];
      savePersonas(next);
      return next;
    });
  };

  const handleApplyPersona = (p: VoicePersona) => {
    setSelectedActorId(p.actorId);
    setSelectedDialect(p.dialect);
    if (p.presetId) {
      const found = VOICE_PRESETS.find((pr) => pr.id === p.presetId);
      if (found) {
        setSelectedCategory(found.category);
        setSelectedPresetId(found.id);
      }
    } else {
      setSelectedPresetId(null);
    }
    setCustomTone(p.customTone || '');
    setBgTrack(p.bgTrack);
    setBgVolume(p.bgVolume);
    setFilterId(p.filterId);
    setMasterEnabled(p.masterEnabled);
    setActiveTab('STUDIO');
  };

  const handleDeletePersona = (id: string) => {
    setPersonas((prev) => {
      const next = prev.filter((p) => p.id !== id);
      savePersonas(next);
      return next;
    });
  };

  const handleGenerate = async (
    scriptText: string,
    actor: VoiceActor,
    preset: VoicePreset | null,
    toneOverride: string,
    selectedBg: BackgroundTrackId,
    selectedBgVol: number,
    selectedFilter: VoiceFilterId,
    selectedMaster: boolean
  ) => {
    setStatus(GenerationState.GENERATING);
    setErrorMessage(null);
    try {
      const processedText = applyPronunciationDictionary(scriptText, dictionaryRules);
      const { blob, url } = await generateSpeechWithBlob(processedText, actor, preset, toneOverride, selectedDialect);
      const newSpeech: GeneratedSpeech = {
        id: Date.now().toString(),
        text: scriptText,
        actor,
        preset,
        customTone: toneOverride || undefined,
        dialect: selectedDialect,
        folderId: folders[0]?.id || 'folder_general',
        bgTrack: selectedBg,
        bgVolume: selectedBgVol,
        filterId: selectedFilter,
        masterEnabled: selectedMaster,
        audioUrl: url,
        timestamp: Date.now(),
      };
      setHistory((prev) => [newSpeech, ...prev]);
      saveRecordingToDB(newSpeech, blob);
      setStatus(GenerationState.COMPLETED);
    } catch (err: any) {
      console.error(err);
      setStatus(GenerationState.ERROR);
      setErrorMessage(err.message || (lang === 'ar' ? 'حدث خطأ غير متوقع.' : 'An unexpected error occurred.'));
      setTimeout(() => setErrorMessage(null), 7000);
    }
  };

  const handleGenerateDialogue = async (
    turns: DialogueTurn[],
    actorA: VoiceActor,
    actorB: VoiceActor,
    dialectA: DialectId,
    dialectB: DialectId,
    toneA: string,
    toneB: string,
    selectedBg: BackgroundTrackId,
    selectedBgVol: number,
    selectedFilter: VoiceFilterId,
    selectedMaster: boolean
  ) => {
    setStatus(GenerationState.GENERATING);
    setErrorMessage(null);
    try {
      const { blob, url } = await generateDialogueSpeech(turns, actorA, actorB, dialectA, dialectB, toneA, toneB);
      const summaryText = turns
        .filter((t) => t.text.trim())
        .map((t) => `${t.speaker === 'A' ? actorA.nameAr : actorB.nameAr}: ${t.text.trim()}`)
        .join(' — ');

      const newSpeech: GeneratedSpeech = {
        id: Date.now().toString(),
        text: summaryText,
        actor: actorA,
        secondActor: actorB,
        preset: null,
        dialect: dialectA,
        secondDialect: dialectB,
        isDialogue: true,
        folderId: 'folder_podcast',
        bgTrack: selectedBg,
        bgVolume: selectedBgVol,
        filterId: selectedFilter,
        masterEnabled: selectedMaster,
        audioUrl: url,
        timestamp: Date.now(),
      };
      setHistory((prev) => [newSpeech, ...prev]);
      saveRecordingToDB(newSpeech, blob);
      setStatus(GenerationState.COMPLETED);
    } catch (err: any) {
      console.error(err);
      setStatus(GenerationState.ERROR);
      setErrorMessage(err.message || (lang === 'ar' ? 'تعذر توليد الحوار.' : 'Dialogue generation failed.'));
      setTimeout(() => setErrorMessage(null), 7000);
    }
  };

  const handleGenerateMultiDialogue = async (
    turns: DialogueTurn[],
    speakers: Array<{ key: SpeakerKey; actor: VoiceActor; dialect: DialectId; tone: string }>,
    selectedBg: BackgroundTrackId,
    selectedBgVol: number,
    selectedFilter: VoiceFilterId,
    selectedMaster: boolean
  ) => {
    setStatus(GenerationState.GENERATING);
    setErrorMessage(null);
    try {
      const { blob, url } = await generateMultiSpeakerSpeech(turns, speakers);
      const spkMap = new Map(speakers.map((s) => [s.key, s]));
      const summaryText = turns
        .filter((t) => t.text.trim())
        .map((t) => `${spkMap.get(t.speaker)?.actor.nameAr || speakers[0].actor.nameAr}: ${t.text.trim()}`)
        .join(' — ');
      const castSummary = speakers.map((s) => (lang === 'ar' ? s.actor.nameAr : s.actor.name)).join(' × ');

      const newSpeech: GeneratedSpeech = {
        id: Date.now().toString(),
        text: summaryText,
        actor: speakers[0].actor,
        secondActor: speakers[1]?.actor,
        castSummary,
        preset: null,
        dialect: speakers[0].dialect,
        secondDialect: speakers[1]?.dialect,
        isDialogue: true,
        folderId: 'folder_podcast',
        bgTrack: selectedBg,
        bgVolume: selectedBgVol,
        filterId: selectedFilter,
        masterEnabled: selectedMaster,
        audioUrl: url,
        timestamp: Date.now(),
      };
      setHistory((prev) => [newSpeech, ...prev]);
      saveRecordingToDB(newSpeech, blob);
      setStatus(GenerationState.COMPLETED);
    } catch (err: any) {
      console.error(err);
      setStatus(GenerationState.ERROR);
      setErrorMessage(err.message || (lang === 'ar' ? 'تعذر توليد الحوار الدرامي.' : 'Drama generation failed.'));
      setTimeout(() => setErrorMessage(null), 7000);
    }
  };

  const handleGenerateAbcVariants = async (
    scriptText: string,
    actor: VoiceActor,
    dialect: DialectId,
    selectedBg: BackgroundTrackId,
    selectedBgVol: number,
    selectedFilter: VoiceFilterId,
    selectedMaster: boolean
  ) => {
    if (!scriptText.trim()) return;
    setStatus(GenerationState.GENERATING);
    setErrorMessage(null);
    const variants: Array<{ label: string; tone: string }> = [
      { label: 'نسخة A — هادي وطبيعي', tone: 'calm, natural, friendly everyday Egyptian Arabic' },
      { label: 'نسخة B — إعلاني حماسي', tone: 'vibrant, energetic, fast persuasive commercial Egyptian Arabic' },
      { label: 'نسخة C — درامي مؤثر', tone: 'deep, emotional, cinematic dramatic Egyptian Arabic with expressive pauses' },
    ];
    try {
      const processedText = applyPronunciationDictionary(scriptText, dictionaryRules);
      let createdCount = 0;
      for (const v of variants) {
        const { blob, url } = await generateSpeechWithBlob(processedText, actor, null, v.tone, dialect);
        const takeSpeech: GeneratedSpeech = {
          id: `${Date.now()}_${createdCount}`,
          text: scriptText,
          actor,
          preset: null,
          customTone: v.tone,
          takeVariant: v.label,
          dialect,
          folderId: folders[0]?.id || 'folder_ads',
          bgTrack: selectedBg,
          bgVolume: selectedBgVol,
          filterId: selectedFilter,
          masterEnabled: selectedMaster,
          audioUrl: url,
          timestamp: Date.now() + createdCount,
        };
        setHistory((prev) => [takeSpeech, ...prev]);
        saveRecordingToDB(takeSpeech, blob);
        createdCount++;
      }
      setStatus(GenerationState.COMPLETED);
    } catch (err: any) {
      console.error(err);
      setStatus(GenerationState.ERROR);
      setErrorMessage(err.message || (lang === 'ar' ? 'تعذر توليد النسخ الثلاث.' : 'Failed to generate A/B/C variants.'));
      setTimeout(() => setErrorMessage(null), 7000);
    }
  };

  const handleBatchItemCreated = (speech: GeneratedSpeech, blob: Blob) => {
    setHistory((prev) => [speech, ...prev]);
    saveRecordingToDB(speech, blob);
  };

  const handleToggleFavoriteRecording = (id: string) => {
    setHistory((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, isFavorite: !item.isFavorite };
        updateRecordingMetaInDB(updated);
        return updated;
      })
    );
  };

  const handleSaveMerged = (blob: Blob, selectedItems: GeneratedSpeech[]) => {
    const mergedSpeech: GeneratedSpeech = {
      id: `merged_${Date.now()}`,
      text: selectedItems.map((i) => i.text).join(' | '),
      actor: selectedItems[0].actor,
      preset: null,
      isMerged: true,
      folderId: folders[0]?.id || 'folder_general',
      audioUrl: URL.createObjectURL(blob),
      timestamp: Date.now(),
    };
    setHistory((prev) => [mergedSpeech, ...prev]);
    saveRecordingToDB(mergedSpeech, blob);
  };

  const handleDelete = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    deleteRecordingFromDB(id);
  };

  const handleClearAll = () => {
    setHistory([]);
    clearAllRecordingsFromDB();
  };

  const handleJumpToStudio = () => {
    setActiveTab('STUDIO');
    setTimeout(() => scriptTextareaRef.current?.focus(), 60);
  };

  const handleSelectActorFromLibrary = (actorId: string) => {
    setSelectedActorId(actorId);
    setActiveTab('STUDIO');
    setTimeout(() => scriptTextareaRef.current?.focus(), 60);
  };

  const handleApplyTemplate = (template: ScriptTemplate, mode: 'replace' | 'append') => {
    if (mode === 'replace') setText(template.text);
    else setText((prev) => (prev.trim() ? `${prev.trim()}\n${template.text}` : template.text));

    if (template.recommendedPresetId && mode === 'replace') {
      const preset = VOICE_PRESETS.find((p) => p.id === template.recommendedPresetId);
      if (preset) {
        setSelectedCategory(preset.category);
        setSelectedPresetId(preset.id);
        setCustomTone('');
      }
    }
    setActiveTab('STUDIO');
    setTimeout(() => scriptTextareaRef.current?.focus(), 60);
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink-primary font-sans" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {errorMessage && (
        <div role="alert" className="fixed top-20 left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-lg animate-toast-enter">
          <div className="bg-panel border-2 border-signal text-ink-primary px-4 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3">
            <i className="fas fa-circle-exclamation text-signal text-base shrink-0" />
            <div className="flex-1 text-sm font-extrabold">{errorMessage}</div>
            <button type="button" onClick={() => setErrorMessage(null)} className="btn-tactile text-ink-muted hover:text-ink-primary p-1">
              <i className="fas fa-times text-sm" />
            </button>
          </div>
        </div>
      )}

      {/* STRICT 3-ZONE TOP BAR */}
      <header className="sticky top-0 z-40 h-16 bg-panel/95 backdrop-blur-md border-b border-line-strong">
        <div className="max-w-[1400px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 sm:gap-8">
          <button type="button" onClick={() => setActiveTab('STUDIO')} className="font-display font-black text-xl tracking-tight text-ink-primary whitespace-nowrap shrink-0 flex items-center gap-2.5">
            <svg width="22" height="22" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0">
              <rect x="2" y="7" width="2.8" height="6" rx="1.4" fill="currentColor" opacity="0.5" />
              <rect x="6.5" y="2.5" width="2.8" height="15" rx="1.4" fill="var(--accent)" />
              <rect x="11" y="5" width="2.8" height="10" rx="1.4" fill="currentColor" opacity="0.85" />
              <rect x="15.5" y="7.5" width="2.8" height="5" rx="1.4" fill="currentColor" opacity="0.5" />
            </svg>
            <span>{lang === 'ar' ? 'ستوديو مصري' : 'Masri Studio'}</span>
          </button>

          <nav className="flex items-center gap-5 sm:gap-7 h-full overflow-x-auto no-scrollbar">
            {([
              { id: 'STUDIO', ar: 'الاستوديو', en: 'Studio' },
              { id: 'TEMPLATES', ar: 'القوالب', en: 'Templates' },
              { id: 'VOICES', ar: 'الأصوات', en: 'Voices' },
              { id: 'RECORDINGS', ar: 'التسجيلات', en: 'Recordings' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-full border-b-[3px] text-sm font-extrabold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  activeTab === tab.id ? 'border-signal text-ink-primary' : 'border-transparent text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <span>{lang === 'ar' ? tab.ar : tab.en}</span>
                {tab.id === 'RECORDINGS' && history.length > 0 && (
                  <span className="font-mono text-xs text-signal font-bold tabular-nums">({history.length})</span>
                )}
              </button>
            ))}
          </nav>

          <button type="button" onClick={handleJumpToStudio} className="btn-tactile hidden sm:inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-signal text-signal-ink hover:bg-signal-hover shadow-cta text-xs font-extrabold whitespace-nowrap shrink-0">
            <i className="fas fa-plus text-[11px]" />
            <span>{lang === 'ar' ? 'تسجيل جديد' : 'New Take'}</span>
          </button>
        </div>
      </header>

      {/* Utility Strip */}
      <div className="border-b border-line bg-canvas">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-between gap-4">
          <div className="text-xs font-bold text-ink-muted flex items-center gap-2 min-w-0 truncate">
            <span>{lang === 'ar' ? 'مساحة العمل' : 'Workspace'}</span>
            <span>/</span>
            <span className="text-ink-primary font-extrabold truncate">
              {activeTab === 'STUDIO' ? (lang === 'ar' ? 'وحدة التسجيل' : 'Recording Desk') : activeTab === 'TEMPLATES' ? (lang === 'ar' ? 'القوالب' : 'Templates') : activeTab === 'VOICES' ? (lang === 'ar' ? 'مكتبة الأصوات' : 'Voice Library') : (lang === 'ar' ? 'المشاريع والأرشيف' : 'Projects & Archive')}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button type="button" onClick={() => setIsBatchOpen(true)} className="btn-tactile text-xs font-extrabold text-ink-secondary hover:text-signal inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <i className="fas fa-layer-group text-[11px]" />
              <span className="hidden sm:inline">{lang === 'ar' ? 'بالجملة' : 'Batch'}</span>
            </button>
            <span className="h-3.5 w-[1px] bg-line" />
            <button type="button" onClick={() => setIsPersonasOpen(true)} className="btn-tactile text-xs font-extrabold text-ink-secondary hover:text-signal inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <i className="fas fa-id-badge text-[11px]" />
              <span className="hidden sm:inline">{lang === 'ar' ? 'شخصياتي' : 'Personas'}</span>
            </button>
            <span className="h-3.5 w-[1px] bg-line" />
            <button type="button" onClick={() => setIsBackupOpen(true)} className="btn-tactile text-xs font-extrabold text-ink-secondary hover:text-signal inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <i className="fas fa-cloud-arrow-down text-[11px]" />
              <span className="hidden sm:inline">{lang === 'ar' ? 'نسخة احتياطية' : 'Backup'}</span>
            </button>
            <span className="h-3.5 w-[1px] bg-line" />
            <button type="button" onClick={toggleTheme} className="btn-tactile text-xs font-extrabold text-ink-secondary hover:text-ink-primary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <i className={`fas ${theme === 'dark' ? 'fa-sun' : 'fa-moon'} text-[11px]`} />
              <span className="hidden sm:inline">{theme === 'dark' ? (lang === 'ar' ? 'نهاري' : 'Light') : (lang === 'ar' ? 'ليلي' : 'Dark')}</span>
            </button>
            <span className="h-3.5 w-[1px] bg-line" />
            <button type="button" onClick={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))} className="btn-tactile text-xs font-extrabold text-ink-secondary hover:text-ink-primary whitespace-nowrap shrink-0">
              {lang === 'ar' ? 'English' : 'العربية'}
            </button>
          </div>
        </div>
      </div>

      <main className="flex-1 w-full">
        {activeTab === 'STUDIO' && (
          <VoiceForm
            onSubmit={handleGenerate}
            onSubmitDialogue={handleGenerateDialogue}
            onSubmitMultiDialogue={handleGenerateMultiDialogue}
            onSubmitAbcVariants={handleGenerateAbcVariants}
            isLoading={status === GenerationState.GENERATING}
            lang={lang}
            text={text}
            onTextChange={setText}
            selectedActorId={selectedActorId}
            onSelectActorId={setSelectedActorId}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            selectedPresetId={selectedPresetId}
            onSelectPresetId={setSelectedPresetId}
            customTone={customTone}
            onCustomToneChange={setCustomTone}
            selectedDialect={selectedDialect}
            onSelectDialect={setSelectedDialect}
            bgTrack={bgTrack}
            onBgTrackChange={setBgTrack}
            bgVolume={bgVolume}
            onBgVolumeChange={setBgVolume}
            filterId={filterId}
            onFilterIdChange={setFilterId}
            masterEnabled={masterEnabled}
            onMasterEnabledChange={setMasterEnabled}
            previewText={previewText}
            outroTag={outroTag}
            favoriteActorIds={favoriteActorIds}
            onToggleFavoriteActor={handleToggleFavoriteActor}
            dictionaryRules={dictionaryRules}
            onOpenDictionary={() => setIsDictionaryOpen(true)}
            onOpenBatch={() => setIsBatchOpen(true)}
            onOpenPersonas={() => setIsPersonasOpen(true)}
            onApplyTemplate={handleApplyTemplate}
            onOpenTemplatesTab={() => setActiveTab('TEMPLATES')}
            textareaRef={scriptTextareaRef}
          >
            <ResultsView
              history={history}
              folders={folders}
              onCreateFolder={handleCreateFolder}
              onMoveToFolder={handleMoveToFolder}
              onImportAudioFile={handleImportAudioFile}
              onDelete={handleDelete}
              onToggleFavorite={handleToggleFavoriteRecording}
              onSaveMerged={handleSaveMerged}
              lang={lang}
              mode="inline"
            />
          </VoiceForm>
        )}

        {activeTab === 'TEMPLATES' && <TemplatesSection lang={lang} mode="page" onApplyTemplate={handleApplyTemplate} />}

        {activeTab === 'VOICES' && (
          <VoiceLibraryView
            selectedActorId={selectedActorId}
            onSelectActor={handleSelectActorFromLibrary}
            selectedDialect={selectedDialect}
            previewText={previewText}
            favoriteActorIds={favoriteActorIds}
            onToggleFavoriteActor={handleToggleFavoriteActor}
            dictionaryRules={dictionaryRules}
            onOpenDictionary={() => setIsDictionaryOpen(true)}
            lang={lang}
          />
        )}

        {activeTab === 'RECORDINGS' && (
          <ResultsView
            history={history}
            folders={folders}
            onCreateFolder={handleCreateFolder}
            onMoveToFolder={handleMoveToFolder}
            onImportAudioFile={handleImportAudioFile}
            onDelete={handleDelete}
            onToggleFavorite={handleToggleFavoriteRecording}
            onSaveMerged={handleSaveMerged}
            onClearAll={handleClearAll}
            onGoToStudio={handleJumpToStudio}
            lang={lang}
            mode="archive"
          />
        )}
      </main>

      <footer className="mt-12 border-t border-line">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-bold text-ink-muted">
          <div className="flex items-center gap-2">
            <span>{lang === 'ar' ? 'ستوديو مصري للأصوات' : 'Masri Voice Studio'}</span>
            <span>·</span>
            <span>{lang === 'ar' ? 'توليد صوتي باللهجة المصرية' : 'Egyptian Arabic Voice Synthesis'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span>Wael Samir</span>
            <span>·</span>
            <span className="font-mono tabular-nums">2025</span>
          </div>
        </div>
      </footer>

      {isDictionaryOpen && (
        <DictionaryModal
          lang={lang}
          rules={dictionaryRules}
          onChangeRules={handleChangeDictionaryRules}
          previewText={previewText}
          onChangePreviewText={handleChangePreviewText}
          outroTag={outroTag}
          onChangeOutroTag={handleChangeOutroTag}
          onClose={() => setIsDictionaryOpen(false)}
        />
      )}

      {isBatchOpen && (
        <BatchModal
          lang={lang}
          defaultActorId={selectedActorId}
          defaultDialect={selectedDialect}
          defaultFilterId={filterId}
          defaultMasterEnabled={masterEnabled}
          folders={folders}
          dictionaryRules={dictionaryRules}
          onBatchItemCreated={handleBatchItemCreated}
          onClose={() => setIsBatchOpen(false)}
        />
      )}

      {isPersonasOpen && (
        <PersonasModal
          lang={lang}
          personas={personas}
          currentConfig={{
            actorId: selectedActorId,
            dialect: selectedDialect,
            presetId: selectedPresetId,
            customTone,
            bgTrack,
            bgVolume,
            filterId,
            masterEnabled,
          }}
          onSavePersona={handleSavePersona}
          onApplyPersona={handleApplyPersona}
          onDeletePersona={handleDeletePersona}
          onClose={() => setIsPersonasOpen(false)}
        />
      )}

      {isBackupOpen && (
        <BackupModal
          lang={lang}
          recordingCount={history.length}
          folderCount={folders.length}
          personaCount={personas.length}
          ruleCount={dictionaryRules.length}
          onBackupRestored={handleBackupRestored}
          onClose={() => setIsBackupOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
