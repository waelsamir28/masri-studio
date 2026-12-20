import React, { useState, useEffect, useRef } from 'react';
import {
  VoicePreset,
  VOICE_PRESETS,
  VOICE_ACTORS,
  VoiceActor,
  Gender,
  DialectId,
  DIALECT_OPTIONS,
  DialogueTurn,
  BackgroundTrackId,
  BACKGROUND_TRACKS,
  VoiceFilterId,
  VOICE_FILTERS,
  PronunciationRule,
  SpeakerKey,
} from '../types';
import {
  generateTextScript,
  enhanceScriptWithActor,
  applySmartTashkeel,
  generateSpeech,
  applyPronunciationDictionary,
  transcribeAudioBlob,
  generateDialogueScript,
  fitScriptToDuration,
} from '../services/geminiService';
import { VoiceProcessor } from '../services/audioMixer';
import { getActorSwatch } from './actorStyles';
import { TemplatesSection } from './TemplatesSection';
import { ScriptTemplate } from '../data/scriptTemplates';
import studioBannerImg from '../src/assets/images/masri_studio_banner_1797649682722.jpg';
import vocalBoothImg from '../src/assets/images/cairo_vocal_booth_1797648305270.jpg';

interface VoiceFormProps {
  onSubmit: (
    text: string,
    actor: VoiceActor,
    preset: VoicePreset | null,
    customTone: string,
    bgTrack: BackgroundTrackId,
    bgVolume: number,
    filterId: VoiceFilterId,
    masterEnabled: boolean
  ) => void;
  onSubmitDialogue: (
    turns: DialogueTurn[],
    actorA: VoiceActor,
    actorB: VoiceActor,
    dialectA: DialectId,
    dialectB: DialectId,
    toneA: string,
    toneB: string,
    bgTrack: BackgroundTrackId,
    bgVolume: number,
    filterId: VoiceFilterId,
    masterEnabled: boolean
  ) => void;
  onSubmitMultiDialogue: (
    turns: DialogueTurn[],
    speakers: Array<{ key: SpeakerKey; actor: VoiceActor; dialect: DialectId; tone: string }>,
    bgTrack: BackgroundTrackId,
    bgVolume: number,
    filterId: VoiceFilterId,
    masterEnabled: boolean
  ) => void;
  onSubmitAbcVariants: (
    text: string,
    actor: VoiceActor,
    dialect: DialectId,
    bgTrack: BackgroundTrackId,
    bgVolume: number,
    filterId: VoiceFilterId,
    masterEnabled: boolean
  ) => void;
  isLoading: boolean;
  lang: 'en' | 'ar';
  text: string;
  onTextChange: (value: string) => void;
  selectedActorId: string;
  onSelectActorId: (id: string) => void;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  selectedPresetId: string | null;
  onSelectPresetId: (id: string | null) => void;
  customTone: string;
  onCustomToneChange: (val: string) => void;
  selectedDialect: DialectId;
  onSelectDialect: (dialect: DialectId) => void;
  bgTrack: BackgroundTrackId;
  onBgTrackChange: (track: BackgroundTrackId) => void;
  bgVolume: number;
  onBgVolumeChange: (vol: number) => void;
  filterId: VoiceFilterId;
  onFilterIdChange: (filter: VoiceFilterId) => void;
  masterEnabled: boolean;
  onMasterEnabledChange: (enabled: boolean) => void;
  previewText: string;
  outroTag: string;
  favoriteActorIds: string[];
  onToggleFavoriteActor: (actorId: string) => void;
  dictionaryRules: PronunciationRule[];
  onOpenDictionary: () => void;
  onOpenBatch: () => void;
  onOpenPersonas: () => void;
  onApplyTemplate: (template: ScriptTemplate, mode: 'replace' | 'append') => void;
  onOpenTemplatesTab: () => void;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  children?: React.ReactNode;
}

const CATEGORY_LABELS: Record<string, { en: string; ar: string }> = {
  GENERAL: { en: 'General', ar: 'عام' },
  STARS: { en: 'Stars', ar: 'نجوم' },
  ADS: { en: 'Ads', ar: 'إعلانات' },
  EMOTION: { en: 'Emotions', ar: 'مشاعر' },
  CHARACTER: { en: 'Characters', ar: 'شخصيات' },
  PROFESSION: { en: 'Jobs', ar: 'مهن' },
  FAMILY: { en: 'Family', ar: 'عائلة' },
  COMEDY: { en: 'Comedy', ar: 'كوميديا' },
};

interface DirectionTag {
  labelAr: string;
  labelEn: string;
  value: string;
  group: 'DELIVERY' | 'PHYSICAL';
}

const DIRECTION_TAGS: DirectionTag[] = [
  { labelAr: 'صمت', labelEn: 'Pause', value: ' ... ', group: 'DELIVERY' },
  { labelAr: 'ضحكة', labelEn: 'Laugh', value: ' (ضحكة) ', group: 'PHYSICAL' },
  { labelAr: 'تنهيدة', labelEn: 'Sigh', value: ' (تنهيدة) ', group: 'PHYSICAL' },
  { labelAr: 'شهقة', labelEn: 'Gasp', value: ' (شهقة) ', group: 'PHYSICAL' },
  { labelAr: 'كحة', labelEn: 'Cough', value: ' (كحة) ', group: 'PHYSICAL' },
  { labelAr: 'تثاؤب', labelEn: 'Yawn', value: ' (تثاؤب) ', group: 'PHYSICAL' },
  { labelAr: 'همس', labelEn: 'Whisper', value: ' (همس) ', group: 'DELIVERY' },
  { labelAr: 'حماس', labelEn: 'Excited', value: ' (بمنتهى الحماس والطاقة) ', group: 'DELIVERY' },
  { labelAr: 'تشويق', labelEn: 'Suspense', value: ' (نبرة تشويق وإثارة) ', group: 'DELIVERY' },
  { labelAr: 'ثقة', labelEn: 'Confident', value: ' (نبرة واثقة وقوية) ', group: 'DELIVERY' },
  { labelAr: 'سرعة', labelEn: 'Fast', value: ' (تكلم بسرعة) ', group: 'DELIVERY' },
  { labelAr: 'بطء', labelEn: 'Slow', value: ' (تكلم ببطء وتأكيد) ', group: 'DELIVERY' },
  { labelAr: 'مفاجأة', labelEn: 'Surprise', value: ' (نبرة تعجب ومفاجأة) ', group: 'DELIVERY' },
  { labelAr: 'تساؤل', labelEn: 'Question', value: ' (نبرة استفهام) ', group: 'DELIVERY' },
  { labelAr: 'غضب', labelEn: 'Angry', value: ' (بغضب وصوت عالي) ', group: 'DELIVERY' },
];

const INITIAL_DIALOGUE: DialogueTurn[] = [
  { id: 't1', speaker: 'A', text: 'يا أهلاً بيكم في حلقة جديدة... (ضحكة) النهارده معانا موضوع يجنن!' },
  { id: 't2', speaker: 'B', text: 'أيوه بجد يا جماعة، الموضوع ده ناس كتير سألت عليه الفترة اللي فاتت.' },
];

export const VoiceForm: React.FC<VoiceFormProps> = ({
  onSubmit,
  onSubmitDialogue: _onSubmitDialogue,
  onSubmitMultiDialogue,
  onSubmitAbcVariants,
  isLoading,
  lang,
  text,
  onTextChange: setText,
  selectedActorId,
  onSelectActorId,
  selectedCategory,
  onSelectCategory: setSelectedCategory,
  selectedPresetId,
  onSelectPresetId: setSelectedPresetId,
  customTone,
  onCustomToneChange: setCustomTone,
  selectedDialect,
  onSelectDialect,
  bgTrack,
  onBgTrackChange,
  bgVolume,
  onBgVolumeChange,
  filterId,
  onFilterIdChange,
  masterEnabled,
  onMasterEnabledChange,
  previewText,
  outroTag,
  favoriteActorIds,
  onToggleFavoriteActor,
  dictionaryRules,
  onOpenDictionary,
  onOpenBatch,
  onOpenPersonas,
  onApplyTemplate,
  onOpenTemplatesTab,
  textareaRef: externalTextareaRef,
  children,
}) => {
  const [studioMode, setStudioMode] = useState<'SINGLE' | 'DIALOGUE'>('SINGLE');
  const [selectedGender, setSelectedGender] = useState<Gender>('MALE');
  const [showFavOnly, setShowFavOnly] = useState(false);
  const currentDialect = DIALECT_OPTIONS.find((d) => d.id === selectedDialect) || DIALECT_OPTIONS[0];
  const [toneSearch, setToneSearch] = useState('');
  const [tagGroup, setTagGroup] = useState<'ALL' | 'DELIVERY' | 'PHYSICAL'>('ALL');

  // Multi-speaker audio drama states (up to 4 speakers: A, B, C, D)
  const [dialogueTurns, setDialogueTurns] = useState<DialogueTurn[]>(INITIAL_DIALOGUE);
  const [extraSpeakers, setExtraSpeakers] = useState<Array<{ key: 'B' | 'C' | 'D'; actorId: string; dialect: DialectId; tone: string }>>([
    {
      key: 'B',
      actorId: VOICE_ACTORS.find((a) => a.gender === 'FEMALE')?.id || VOICE_ACTORS[1].id,
      dialect: 'cairo',
      tone: 'لذيذة ومتفاعلة كضيفة بودكاست',
    },
  ]);
  const [isDialogueWriterOpen, setIsDialogueWriterOpen] = useState(false);
  const [dialogueTopic, setDialogueTopic] = useState('');
  const [dialogueLength, setDialogueLength] = useState<'SHORT' | 'MEDIUM' | 'LONG'>('MEDIUM');
  const [isDialogueWriting, setIsDialogueWriting] = useState(false);

  // Script Writer & Smart Tools States
  const [isWriterOpen, setIsWriterOpen] = useState(false);
  const [scriptTopic, setScriptTopic] = useState('');
  const [scriptLength, setScriptLength] = useState<'SHORT' | 'MEDIUM' | 'LONG'>('MEDIUM');
  const [isScriptLoading, setIsScriptLoading] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isTashkeelLoading, setIsTashkeelLoading] = useState(false);
  const [fittingDuration, setFittingDuration] = useState<15 | 30 | 60 | null>(null);

  // Mic Dictation States
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<Blob[]>([]);

  // Preview States
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const previewCache = useRef<Record<string, string>>({});
  const processorRef = useRef<VoiceProcessor | null>(null);
  const internalTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeTextareaRef = externalTextareaRef || internalTextareaRef;

  const currentActor = VOICE_ACTORS.find((a) => a.id === selectedActorId) || VOICE_ACTORS[0];
  const currentPreset = selectedPresetId ? VOICE_PRESETS.find((p) => p.id === selectedPresetId) || null : null;

  const activeSpeakerList = [
    {
      key: 'A' as SpeakerKey,
      actor: currentActor,
      dialect: selectedDialect,
      tone: customTone.trim() || currentPreset?.systemPrompt || 'Warm natural host',
    },
    ...extraSpeakers.map((s) => ({
      key: s.key as SpeakerKey,
      actor: VOICE_ACTORS.find((a) => a.id === s.actorId) || VOICE_ACTORS[1],
      dialect: s.dialect,
      tone: s.tone.trim() || 'Natural engaging voice',
    })),
  ];
  const secondActor = activeSpeakerList[1]?.actor || VOICE_ACTORS[1];

  // Live Ad Duration Estimator (~2.25 Egyptian Arabic words / second)
  const cleanWordCount = text.trim()
    ? text.replace(/\([^)]{1,40}\)/g, ' ').replace(/\s{2,}/g, ' ').trim().split(/\s+/).filter(Boolean).length
    : 0;
  const estimatedSeconds = cleanWordCount > 0 ? Math.max(1, Math.round(cleanWordCount / 2.25)) : 0;

  useEffect(() => {
    if (currentActor && currentActor.gender !== selectedGender && !showFavOnly) {
      setSelectedGender(currentActor.gender);
    }
  }, [selectedActorId]);

  const filteredActors = VOICE_ACTORS.filter((a) => {
    if (showFavOnly) return favoriteActorIds.includes(a.id);
    return a.gender === selectedGender;
  });

  useEffect(() => {
    processorRef.current = new VoiceProcessor();
    return () => {
      processorRef.current?.stop();
    };
  }, []);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isLoading) return;

    if (studioMode === 'DIALOGUE') {
      const validTurns = dialogueTurns
        .filter((t) => t.text.trim().length > 0)
        .map((t) => ({ ...t, text: applyPronunciationDictionary(t.text, dictionaryRules) }));
      if (validTurns.length === 0) return;
      onSubmitMultiDialogue(validTurns, activeSpeakerList, bgTrack, bgVolume, filterId, masterEnabled);
      return;
    }

    if (text.trim() && currentActor) {
      onSubmit(text, currentActor, currentPreset, customTone, bgTrack, bgVolume, filterId, masterEnabled);
    }
  };

  // Microphone Dictation -> Egyptian Arabic Script
  const handleToggleMic = async () => {
    setScriptError(null);
    if (isRecordingMic) {
      mediaRecorderRef.current?.stop();
      setIsRecordingMic(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      micChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) micChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const audioBlob = new Blob(micChunksRef.current, { type: mimeType });
        if (audioBlob.size < 200) return;
        setIsTranscribing(true);
        try {
          const transcript = await transcribeAudioBlob(audioBlob, selectedDialect);
          if (transcript) {
            setText(text.trim() ? `${text.trim()} ${transcript}` : transcript);
          }
        } catch (err: any) {
          setScriptError(err?.message || (lang === 'ar' ? 'تعذر تحويل الصوت لنص.' : 'Transcription failed.'));
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecordingMic(true);
    } catch {
      setScriptError(lang === 'ar' ? 'من فضلك اسمح باستخدام الميكروفون من المتصفح.' : 'Please allow microphone access.');
    }
  };

  // AI Full Dialogue Scene Generator
  const handleGenerateDialogueScene = async () => {
    if (!dialogueTopic.trim() || isDialogueWriting) return;
    setIsDialogueWriting(true);
    setScriptError(null);
    try {
      const { turns, bgTrack: suggestedBg } = await generateDialogueScript(
        dialogueTopic,
        dialogueLength,
        currentActor.nameAr,
        secondActor.nameAr,
        selectedDialect,
        activeSpeakerList[1]?.dialect || 'cairo'
      );
      if (turns.length > 0) {
        setDialogueTurns(turns);
        if (suggestedBg) onBgTrackChange(suggestedBg as BackgroundTrackId);
        setDialogueTopic('');
        setIsDialogueWriterOpen(false);
      }
    } catch (e: any) {
      setScriptError(e?.message || (lang === 'ar' ? 'تعذر تأليف الحوار الآن.' : 'Failed to write dialogue.'));
    } finally {
      setIsDialogueWriting(false);
    }
  };

  const handleMagicWrite = async () => {
    if (!scriptTopic.trim()) return;
    setIsScriptLoading(true);
    setScriptError(null);
    try {
      const generatedScript = await generateTextScript(scriptTopic, scriptLength, lang, selectedDialect);
      setText(generatedScript);
      setScriptTopic('');
      setIsWriterOpen(false);
      activeTextareaRef.current?.focus();
    } catch (e: any) {
      setScriptError(e?.message || (lang === 'ar' ? 'تعذر تأليف النص، حاول مرة أخرى.' : 'Failed to compose script.'));
    } finally {
      setIsScriptLoading(false);
    }
  };

  const handleEnhanceText = async () => {
    if (!text.trim() || !currentActor) return;
    setIsEnhancing(true);
    try {
      const enhanced = await enhanceScriptWithActor(text, currentActor, lang, selectedDialect);
      setText(enhanced);
    } catch (e) {
      console.error(e);
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleSmartTashkeel = async () => {
    if (!text.trim() || isTashkeelLoading) return;
    setIsTashkeelLoading(true);
    try {
      const diacritized = await applySmartTashkeel(text, selectedDialect);
      setText(diacritized);
    } catch (e: any) {
      setScriptError(e?.message || (lang === 'ar' ? 'تعذر تطبيق التشكيل الآن.' : 'Failed to add diacritics.'));
    } finally {
      setIsTashkeelLoading(false);
    }
  };

  const handleFitDuration = async (target: 15 | 30 | 60) => {
    if (!text.trim() || fittingDuration) return;
    setFittingDuration(target);
    setScriptError(null);
    try {
      const rewritten = await fitScriptToDuration(text, target, selectedDialect);
      setText(rewritten);
    } catch (e: any) {
      setScriptError(e?.message || (lang === 'ar' ? 'تعذر ضبط مدة الإعلان.' : 'Failed to fit script duration.'));
    } finally {
      setFittingDuration(null);
    }
  };

  const handleAppendOutroTag = () => {
    const cleanTag = outroTag.trim();
    if (!cleanTag) return;
    if (text.trim().endsWith(cleanTag)) return;
    setText(text.trim() ? `${text.trim()}\n${cleanTag}` : cleanTag);
    activeTextareaRef.current?.focus();
  };

  const insertAtCursor = (tagValue: string) => {
    const textarea = activeTextareaRef.current;
    if (!textarea) {
      setText(text + tagValue);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const currentText = textarea.value;
    setText(currentText.substring(0, start) + tagValue + currentText.substring(end));
    setTimeout(() => {
      textarea.focus();
      textarea.selectionStart = textarea.selectionEnd = start + tagValue.length;
    }, 0);
  };

  const handlePreview = async (e: React.MouseEvent, actor: VoiceActor) => {
    e.stopPropagation();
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
      }, { filterId, masterEnabled });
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

  const handleGenderChange = (g: Gender) => {
    setShowFavOnly(false);
    setSelectedGender(g);
    const matching = VOICE_ACTORS.filter((a) => a.gender === g);
    if (matching.length > 0 && !matching.some((a) => a.id === selectedActorId)) {
      onSelectActorId(matching[0].id);
    }
  };

  const handleRandomize = () => {
    const pool = filteredActors.length > 0 ? filteredActors : VOICE_ACTORS;
    const randomActor = pool[Math.floor(Math.random() * pool.length)];
    onSelectActorId(randomActor.id);

    const randomPreset = VOICE_PRESETS[Math.floor(Math.random() * VOICE_PRESETS.length)];
    setSelectedCategory(randomPreset.category);
    setSelectedPresetId(randomPreset.id);
    setCustomTone('');
    setToneSearch('');
  };

  const addDialogueTurn = (speaker: SpeakerKey) => {
    setDialogueTurns((prev) => [...prev, { id: `t_${Date.now()}`, speaker, text: '' }]);
  };

  const updateTurnText = (id: string, val: string) => {
    setDialogueTurns((prev) => prev.map((t) => (t.id === id ? { ...t, text: val } : t)));
  };

  const cycleTurnSpeaker = (id: string) => {
    const keys = activeSpeakerList.map((s) => s.key);
    setDialogueTurns((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const idx = keys.indexOf(t.speaker);
        const nextKey = keys[(idx + 1) % keys.length];
        return { ...t, speaker: nextKey };
      })
    );
  };

  const removeDialogueTurn = (id: string) => {
    setDialogueTurns((prev) => (prev.length > 1 ? prev.filter((t) => t.id !== id) : prev));
  };

  const handleAddSpeaker = () => {
    const existingKeys = new Set(extraSpeakers.map((s) => s.key));
    const nextKey: 'C' | 'D' | null = !existingKeys.has('C') ? 'C' : !existingKeys.has('D') ? 'D' : null;
    if (!nextKey) return;
    const usedIds = new Set([selectedActorId, ...extraSpeakers.map((s) => s.actorId)]);
    const fallbackActor = VOICE_ACTORS.find((a) => !usedIds.has(a.id)) || VOICE_ACTORS[2];
    setExtraSpeakers((prev) => [
      ...prev,
      {
        key: nextKey,
        actorId: fallbackActor.id,
        dialect: 'cairo',
        tone: nextKey === 'C' ? 'صوت حماسي وسريع' : 'صوت هادئ ومؤثر',
      },
    ]);
  };

  const handleRemoveSpeaker = (key: 'C' | 'D') => {
    setExtraSpeakers((prev) => prev.filter((s) => s.key !== key));
    setDialogueTurns((prev) => prev.map((t) => (t.speaker === key ? { ...t, speaker: 'A' } : t)));
  };

  const updateExtraSpeaker = (
    key: 'B' | 'C' | 'D',
    patch: Partial<{ actorId: string; dialect: DialectId; tone: string }>
  ) => {
    setExtraSpeakers((prev) => prev.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  };

  const getSpeakerStyle = (key: SpeakerKey) => {
    switch (key) {
      case 'A':
        return { labelAr: 'أ', text: 'text-signal', border: 'border-signal', bgSoft: 'bg-signal-soft' };
      case 'B':
        return { labelAr: 'ب', text: 'text-ambermark', border: 'border-ambermark', bgSoft: 'bg-ambermark/15' };
      case 'C':
        return { labelAr: 'ج', text: 'text-sky-400', border: 'border-sky-400', bgSoft: 'bg-sky-500/15' };
      case 'D':
        return { labelAr: 'د', text: 'text-emerald-400', border: 'border-emerald-400', bgSoft: 'bg-emerald-500/15' };
    }
  };

  const categoryOrder = ['GENERAL', 'STARS', 'ADS', 'EMOTION', 'CHARACTER', 'PROFESSION', 'FAMILY', 'COMEDY'];

  const visiblePresets = toneSearch.trim()
    ? VOICE_PRESETS.filter((p) => {
        const q = toneSearch.trim().toLowerCase();
        return (
          p.label.toLowerCase().includes(q) ||
          p.labelAr.includes(toneSearch.trim()) ||
          p.systemPrompt.toLowerCase().includes(q)
        );
      })
    : VOICE_PRESETS.filter((p) => p.category === selectedCategory);

  const visibleTags = tagGroup === 'ALL'
    ? DIRECTION_TAGS
    : DIRECTION_TAGS.filter((t) => t.group === tagGroup);

  const currentSwatch = getActorSwatch(currentActor.id);
  const canSubmit = studioMode === 'SINGLE'
    ? text.trim().length > 0
    : dialogueTurns.some((t) => t.text.trim().length > 0);

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6"
    >
      {/* ===================== CINEMATIC HERO BANNER ===================== */}
      <section className="relative rounded-2xl overflow-hidden border border-line-strong shadow-panel min-h-[205px] flex items-end bg-well">
        <img
          src={studioBannerImg}
          alt={lang === 'ar' ? 'ستوديو مصري لتسجيل الصوت' : 'Cairo voice-over recording studio'}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14]/95 via-[#0B0E14]/65 to-[#0B0E14]/25" />

        <div className="relative z-10 w-full p-5 sm:p-8 flex flex-col xl:flex-row xl:items-end justify-between gap-5">
          <div className="max-w-2xl space-y-2">
            <h1 className="font-display font-black text-2xl sm:text-4xl text-white tracking-tight text-balance leading-tight">
              {lang === 'ar'
                ? 'صوتك المصري... بأداء استوديو كامل'
                : 'Complete Egyptian Broadcast Studio'}
            </h1>
            <p className="text-sm sm:text-base font-bold text-white/85 leading-relaxed">
              {lang === 'ar'
                ? 'إملاء بالمايك، حوار بصوتين، فلاتر إذاعية، مؤثرات SFX، ماسترينج، توليد بالجملة، وتصدير ريلز وSRT.'
                : 'Mic dictation, dual dialogue, broadcast filters, SFX, mastering, batch WAVs, SRT subtitles, and Reels video.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="inline-flex p-1 rounded-xl bg-black/55 backdrop-blur-md border border-white/20">
              <button
                type="button"
                onClick={() => setStudioMode('SINGLE')}
                className={`btn-tactile px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 ${
                  studioMode === 'SINGLE'
                    ? 'bg-signal text-white shadow-cta'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <i className="fas fa-microphone me-1.5 text-[11px]" />
                {lang === 'ar' ? 'صوت واحد' : 'Solo'}
              </button>
              <button
                type="button"
                onClick={() => setStudioMode('DIALOGUE')}
                className={`btn-tactile px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 ${
                  studioMode === 'DIALOGUE'
                    ? 'bg-signal text-white shadow-cta'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <i className="fas fa-users me-1.5 text-[11px]" />
                {lang === 'ar' ? 'دراما (حتى ٤)' : 'Drama (4)'}
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenPersonas}
              className="btn-tactile h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <i className="fas fa-id-badge text-xs" />
              <span>{lang === 'ar' ? 'شخصياتي' : 'Personas'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenBatch}
              className="btn-tactile h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <i className="fas fa-layer-group text-xs" />
              <span>{lang === 'ar' ? 'بالجملة' : 'Batch'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenDictionary}
              className="btn-tactile h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <i className="fas fa-book text-xs" />
              <span>{lang === 'ar' ? 'القاموس' : 'Dictionary'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* ===================== TWO-COLUMN WORKSPACE GRID ===================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-6 min-w-0">
          <section className="bg-panel border border-line-strong rounded-2xl overflow-hidden shadow-panel">
            {/* Desk Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-line bg-elevated">
              <div className="flex items-center gap-2.5 text-sm">
                <span className="font-display font-extrabold text-ink-primary">
                  {studioMode === 'SINGLE'
                    ? (lang === 'ar' ? 'السيناريو' : 'Script Desk')
                    : (lang === 'ar' ? `دراما متعددة الأصوات (${activeSpeakerList.length}/٤)` : `Audio Drama (${activeSpeakerList.length}/4)`)}
                </span>
                <span className="text-ink-muted" aria-hidden="true">·</span>
                <span className="font-mono text-xs font-bold text-ink-muted tabular-nums">
                  {studioMode === 'SINGLE'
                    ? `${cleanWordCount} ${lang === 'ar' ? 'كلمة' : 'words'}`
                    : `${dialogueTurns.length} ${lang === 'ar' ? 'جملة' : 'lines'}`}
                </span>
                {studioMode === 'SINGLE' && estimatedSeconds > 0 && (
                  <>
                    <span className="text-ink-muted" aria-hidden="true">·</span>
                    <span className={`font-mono text-xs font-extrabold tabular-nums ${
                      Math.abs(estimatedSeconds - 15) <= 2 || Math.abs(estimatedSeconds - 30) <= 3 || Math.abs(estimatedSeconds - 60) <= 4
                        ? 'text-emerald-400'
                        : 'text-ambermark'
                    }`}>
                      ≈ {estimatedSeconds} {lang === 'ar' ? 'ثانية' : 's'}
                    </span>
                  </>
                )}
              </div>

              {studioMode === 'SINGLE' ? (
                <div className="flex flex-wrap items-center gap-2">
                  {/* Mic Dictation Button */}
                  <button
                    type="button"
                    onClick={handleToggleMic}
                    disabled={isTranscribing}
                    className={`btn-tactile h-9 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
                      isRecordingMic
                        ? 'bg-signal text-white border-signal shadow-cta'
                        : 'border-line-strong bg-well text-ink-primary hover:border-signal'
                    }`}
                  >
                    <i className={`fas ${isTranscribing ? 'fa-circle-notch fa-spin' : isRecordingMic ? 'fa-stop' : 'fa-microphone-lines'} text-[11px]`} />
                    <span>
                      {isTranscribing
                        ? (lang === 'ar' ? 'جارٍ التفريغ...' : 'Transcribing...')
                        : isRecordingMic
                          ? (lang === 'ar' ? 'إيقاف وتحويل' : 'Stop')
                          : (lang === 'ar' ? 'إملاء بالمايك' : 'Dictate')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsWriterOpen((v) => !v);
                      setScriptError(null);
                    }}
                    className={`btn-tactile h-9 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
                      isWriterOpen
                        ? 'border-signal text-signal bg-signal-soft'
                        : 'border-line-strong bg-well text-ink-primary hover:border-signal/60'
                    }`}
                  >
                    <i className="fas fa-pen-nib text-[11px]" />
                    <span>{lang === 'ar' ? 'تأليف ذكي' : 'Write'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSmartTashkeel}
                    disabled={!text.trim() || isTashkeelLoading}
                    className="btn-tactile h-9 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border border-line-strong bg-well text-ink-primary hover:border-signal/60 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <i className={`fas ${isTashkeelLoading ? 'fa-circle-notch fa-spin' : 'fa-spell-check'} text-[11px]`} />
                    <span>{lang === 'ar' ? 'تشكيل ذكي' : 'Tashkeel'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleEnhanceText}
                    disabled={!text.trim() || isEnhancing}
                    className="btn-tactile h-9 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border border-line-strong bg-well text-ink-primary hover:border-signal/60 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <i className={`fas ${isEnhancing ? 'fa-circle-notch fa-spin' : 'fa-sliders'} text-[11px]`} />
                    <span>{lang === 'ar' ? 'تحسين' : 'Enhance'}</span>
                  </button>

                  {text && (
                    <button
                      type="button"
                      onClick={() => setText('')}
                      className="btn-tactile h-9 px-3 rounded-xl text-xs font-extrabold text-ink-muted hover:text-signal hover:bg-signal-soft whitespace-nowrap shrink-0"
                    >
                      {lang === 'ar' ? 'مسح' : 'Clear'}
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsDialogueWriterOpen((v) => !v)}
                  className={`btn-tactile h-9 px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 border whitespace-nowrap shrink-0 ${
                    isDialogueWriterOpen
                      ? 'border-signal text-signal bg-signal-soft'
                      : 'border-line-strong bg-well text-ink-primary hover:border-signal'
                  }`}
                >
                  <i className="fas fa-wand-sparkles text-[11px]" />
                  <span>{lang === 'ar' ? 'تأليف حوار كامل تلقائي' : 'AI Write Scene'}</span>
                </button>
              )}
            </div>

            {scriptError && (
              <div className="px-4 sm:px-5 py-2.5 bg-signal-soft border-b border-signal/40 text-xs font-bold text-ink-primary flex items-center gap-2">
                <i className="fas fa-circle-exclamation text-signal" />
                <span>{scriptError}</span>
              </div>
            )}

            {/* SINGLE MODE */}
            {studioMode === 'SINGLE' ? (
              <>
                {isWriterOpen && (
                  <div className="px-4 sm:px-5 py-4 border-b border-line bg-well/60 flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={scriptTopic}
                      onChange={(e) => setScriptTopic(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleMagicWrite();
                        }
                      }}
                      placeholder={lang === 'ar' ? 'اكتب فكرة الإعلان أو المشهد...' : 'Script topic...'}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-panel border border-line-strong text-sm font-bold text-ink-primary placeholder:text-ink-muted focus:border-signal focus:outline-none"
                    />
                    <div className="inline-flex p-1 rounded-xl bg-panel border border-line-strong shrink-0 self-start sm:self-auto">
                      {(['SHORT', 'MEDIUM', 'LONG'] as const).map((len) => (
                        <button
                          key={len}
                          type="button"
                          onClick={() => setScriptLength(len)}
                          className={`btn-tactile px-3 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap ${
                            scriptLength === len ? 'bg-well text-ink-primary' : 'text-ink-muted'
                          }`}
                        >
                          {len === 'SHORT' ? (lang === 'ar' ? 'قصير' : 'S') : len === 'MEDIUM' ? (lang === 'ar' ? 'متوسط' : 'M') : (lang === 'ar' ? 'طويل' : 'L')}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleMagicWrite}
                      disabled={isScriptLoading || !scriptTopic.trim()}
                      className="btn-tactile h-11 px-5 rounded-xl bg-ink-primary text-canvas hover:opacity-90 disabled:opacity-40 text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                    >
                      {isScriptLoading && <i className="fas fa-circle-notch fa-spin text-xs" />}
                      <span>{lang === 'ar' ? 'تأليف' : 'Compose'}</span>
                    </button>
                  </div>
                )}

                <div className="p-4 sm:p-5">
                  <textarea
                    ref={activeTextareaRef}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        e.preventDefault();
                        handleSubmit();
                      }
                    }}
                    placeholder={
                      lang === 'ar'
                        ? 'اكتب النص بالعامية المصرية هنا أو اضغط «إملاء بالمايك»... (ضحكة) و(تنهيدة) بتتحول لصوت حقيقي!'
                        : 'Write your Egyptian script or press Dictate...'
                    }
                    rows={7}
                    dir="rtl"
                    className="w-full min-h-[190px] bg-transparent text-ink-primary text-lg sm:text-xl font-bold leading-relaxed placeholder:text-ink-muted/70 focus:outline-none resize-y"
                  />
                </div>

                {/* Ad Duration Fit + Reusable Brand Outro Tag Bar */}
                <div className="px-4 sm:px-5 py-2.5 border-t border-line bg-well/40 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-extrabold text-ink-muted">
                      {lang === 'ar' ? 'ضبط مدة الإعلان:' : 'Fit Duration:'}
                    </span>
                    {([15, 30, 60] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={!text.trim() || fittingDuration !== null}
                        onClick={() => handleFitDuration(sec)}
                        className={`btn-tactile h-7 px-3 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1 disabled:opacity-40 whitespace-nowrap ${
                          fittingDuration === sec
                            ? 'bg-signal text-white border-signal'
                            : 'bg-panel border-line-strong text-ink-primary hover:border-signal hover:text-signal'
                        }`}
                      >
                        {fittingDuration === sec && <i className="fas fa-circle-notch fa-spin text-[9px]" />}
                        <span>{sec} {lang === 'ar' ? 'ث' : 's'}</span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleAppendOutroTag}
                    className="btn-tactile h-7 px-3 rounded-lg border border-ambermark/50 bg-ambermark/10 text-ambermark hover:bg-ambermark hover:text-black text-[11px] font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
                    title={outroTag}
                  >
                    <i className="fas fa-signature text-[10px]" />
                    <span>{lang === 'ar' ? '+ خاتمة البراند' : '+ Brand Outro'}</span>
                  </button>
                </div>

                {/* Performance Cues & Vocal Bursts Tray */}
                <div className="px-4 sm:px-5 py-3.5 border-t border-line bg-elevated space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-extrabold text-ink-primary">
                      {lang === 'ar' ? 'إشارات الأداء (بتتحول تلقائي لصوت حقيقي)' : 'Vocal Bursts & Performance Cues'}
                    </span>
                    <div className="inline-flex items-center gap-3 text-xs">
                      {(['ALL', 'PHYSICAL', 'DELIVERY'] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setTagGroup(g)}
                          className={`pb-0.5 border-b-2 font-extrabold transition-colors whitespace-nowrap shrink-0 ${
                            tagGroup === g
                              ? 'text-ink-primary border-signal'
                              : 'text-ink-muted border-transparent hover:text-ink-secondary'
                          }`}
                        >
                          {g === 'ALL' ? (lang === 'ar' ? 'الكل' : 'All') : g === 'PHYSICAL' ? (lang === 'ar' ? 'مؤثرات حية' : 'Bursts') : (lang === 'ar' ? 'إلقاء' : 'Delivery')}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                    {visibleTags.map((tag, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => insertAtCursor(tag.value)}
                        className={`btn-tactile px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 ${
                          tag.group === 'PHYSICAL'
                            ? 'bg-signal-soft border-signal/35 text-signal hover:bg-signal hover:text-white'
                            : 'bg-panel border-line-strong text-ink-secondary hover:text-ink-primary hover:border-signal/60'
                        }`}
                      >
                        {lang === 'ar' ? tag.labelAr : tag.labelEn}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              /* DUAL-SPEAKER DIALOGUE COMPOSER */
              <div className="p-4 sm:p-5 space-y-5">
                {isDialogueWriterOpen && (
                  <div className="p-4 rounded-xl bg-well border border-signal/40 flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={dialogueTopic}
                      onChange={(e) => setDialogueTopic(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleGenerateDialogueScene();
                        }
                      }}
                      placeholder={lang === 'ar' ? 'موضوع الحوار (مثال: بودكاست كوميدي عن الشغل من البيت)' : 'Dialogue scene topic...'}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-panel border border-line-strong text-sm font-bold text-ink-primary focus:border-signal focus:outline-none"
                    />
                    <div className="inline-flex p-1 rounded-xl bg-panel border border-line-strong shrink-0 self-start sm:self-auto">
                      {(['SHORT', 'MEDIUM', 'LONG'] as const).map((len) => (
                        <button
                          key={len}
                          type="button"
                          onClick={() => setDialogueLength(len)}
                          className={`btn-tactile px-3 py-1.5 rounded-lg text-xs font-extrabold ${
                            dialogueLength === len ? 'bg-well text-ink-primary' : 'text-ink-muted'
                          }`}
                        >
                          {len === 'SHORT' ? '4' : len === 'MEDIUM' ? '6' : '8'}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={isDialogueWriting || !dialogueTopic.trim()}
                      onClick={handleGenerateDialogueScene}
                      className="btn-tactile h-11 px-5 rounded-xl bg-signal text-white hover:bg-signal-hover disabled:opacity-40 text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                    >
                      {isDialogueWriting && <i className="fas fa-circle-notch fa-spin text-xs" />}
                      <span>{lang === 'ar' ? 'اكتب الحوار' : 'Write Scene'}</span>
                    </button>
                  </div>
                )}

                <div className="space-y-3 pb-4 border-b border-line">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {/* Speaker A (Linked to sidebar) */}
                    <div className="p-4 rounded-xl bg-elevated border border-line-strong space-y-2.5">
                      <div className="text-xs font-extrabold text-signal flex items-center justify-between">
                        <span>{lang === 'ar' ? 'المتحدث (أ) — الرئيسي' : 'Speaker A (Main)'}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select value={selectedActorId} onChange={(e) => onSelectActorId(e.target.value)} className="px-3 py-2 rounded-xl bg-panel border border-line-strong text-xs font-bold text-ink-primary">
                          {VOICE_ACTORS.map((a) => (
                            <option key={a.id} value={a.id}>{lang === 'ar' ? `${a.nameAr} (${a.gender === 'MALE' ? 'رجل' : 'سيدة'})` : a.name}</option>
                          ))}
                        </select>
                        <select value={selectedDialect} onChange={(e) => onSelectDialect(e.target.value as DialectId)} className="px-3 py-2 rounded-xl bg-panel border border-line-strong text-xs font-bold text-ink-primary">
                          {DIALECT_OPTIONS.map((d) => (
                            <option key={d.id} value={d.id}>{lang === 'ar' ? d.shortAr : d.shortEn}</option>
                          ))}
                        </select>
                      </div>
                      <input type="text" value={customTone} onChange={(e) => setCustomTone(e.target.value)} placeholder={lang === 'ar' ? 'أسلوب المتحدث أ...' : 'Speaker A tone...'} className="w-full px-3 py-2 rounded-xl bg-panel border border-line text-xs font-bold text-ink-primary" />
                    </div>

                    {/* Dynamic Speakers B, C, D */}
                    {extraSpeakers.map((spk) => {
                      const st = getSpeakerStyle(spk.key);
                      const canRemove = spk.key === 'C' || spk.key === 'D';
                      return (
                        <div key={spk.key} className="p-4 rounded-xl bg-elevated border border-line-strong space-y-2.5">
                          <div className={`text-xs font-extrabold flex items-center justify-between ${st.text}`}>
                            <span>{lang === 'ar' ? `المتحدث (${st.labelAr})` : `Speaker ${spk.key}`}</span>
                            {canRemove && (
                              <button
                                type="button"
                                onClick={() => handleRemoveSpeaker(spk.key as 'C' | 'D')}
                                className="text-[11px] font-bold text-ink-muted hover:text-signal"
                              >
                                <i className="fas fa-trash-can me-1" />
                                {lang === 'ar' ? 'إزالة' : 'Remove'}
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <select value={spk.actorId} onChange={(e) => updateExtraSpeaker(spk.key, { actorId: e.target.value })} className="px-3 py-2 rounded-xl bg-panel border border-line-strong text-xs font-bold text-ink-primary">
                              {VOICE_ACTORS.map((a) => (
                                <option key={a.id} value={a.id}>{lang === 'ar' ? `${a.nameAr} (${a.gender === 'MALE' ? 'رجل' : 'سيدة'})` : a.name}</option>
                              ))}
                            </select>
                            <select value={spk.dialect} onChange={(e) => updateExtraSpeaker(spk.key, { dialect: e.target.value as DialectId })} className="px-3 py-2 rounded-xl bg-panel border border-line-strong text-xs font-bold text-ink-primary">
                              {DIALECT_OPTIONS.map((d) => (
                                <option key={d.id} value={d.id}>{lang === 'ar' ? d.shortAr : d.shortEn}</option>
                              ))}
                            </select>
                          </div>
                          <input type="text" value={spk.tone} onChange={(e) => updateExtraSpeaker(spk.key, { tone: e.target.value })} placeholder={lang === 'ar' ? `أسلوب المتحدث ${st.labelAr}...` : `Speaker ${spk.key} tone...`} className="w-full px-3 py-2 rounded-xl bg-panel border border-line text-xs font-bold text-ink-primary" />
                        </div>
                      );
                    })}
                  </div>

                  {extraSpeakers.length < 3 && (
                    <button
                      type="button"
                      onClick={handleAddSpeaker}
                      className="btn-tactile h-9 px-4 rounded-xl border border-dashed border-signal/60 bg-signal-soft/50 text-signal text-xs font-extrabold inline-flex items-center gap-2 hover:bg-signal hover:text-white"
                    >
                      <i className="fas fa-user-plus text-[11px]" />
                      <span>{lang === 'ar' ? `إضافة متحدث جديد (${activeSpeakerList.length}/٤)` : `Add Speaker (${activeSpeakerList.length}/4)`}</span>
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {dialogueTurns.map((turn, idx) => {
                    const spkObj = activeSpeakerList.find((s) => s.key === turn.speaker) || activeSpeakerList[0];
                    const st = getSpeakerStyle(spkObj.key);
                    return (
                      <div key={turn.id} className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => cycleTurnSpeaker(turn.id)}
                          title={lang === 'ar' ? 'اضغط لتبديل المتحدث' : 'Click to switch speaker'}
                          className={`btn-tactile h-10 px-3 rounded-xl text-xs font-extrabold border-2 shrink-0 whitespace-nowrap ${st.border} ${st.bgSoft} ${st.text}`}
                        >
                          {lang === 'ar' ? `${st.labelAr} · ${spkObj.actor.nameAr}` : `${spkObj.key} · ${spkObj.actor.name}`}
                        </button>
                        <textarea
                          rows={2}
                          dir="rtl"
                          value={turn.text}
                          onChange={(e) => updateTurnText(turn.id, e.target.value)}
                          placeholder={lang === 'ar' ? `جملة ${idx + 1}...` : `Line ${idx + 1}...`}
                          className="flex-1 px-3.5 py-2.5 rounded-xl bg-well border border-line-strong text-sm font-bold text-ink-primary focus:border-signal focus:outline-none resize-y"
                        />
                        <button
                          type="button"
                          onClick={() => removeDialogueTurn(turn.id)}
                          disabled={dialogueTurns.length <= 1}
                          className="btn-tactile w-9 h-10 rounded-xl text-ink-muted hover:text-signal hover:bg-signal-soft disabled:opacity-30 shrink-0"
                        >
                          <i className="fas fa-trash-can text-xs" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {activeSpeakerList.map((spk) => {
                    const st = getSpeakerStyle(spk.key);
                    return (
                      <button
                        key={spk.key}
                        type="button"
                        onClick={() => addDialogueTurn(spk.key)}
                        className={`btn-tactile h-9 px-3.5 rounded-xl bg-well border ${st.border} ${st.text} text-xs font-extrabold inline-flex items-center gap-1.5`}
                      >
                        <i className="fas fa-plus text-[10px]" />
                        <span>{lang === 'ar' ? `سطر لـ ${spk.actor.nameAr}` : `Add ${spk.actor.name}`}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Broadcast Sound Rack: Music Bed + FX Filter + Mastering */}
            <div className="px-4 sm:px-5 py-3.5 border-t border-line bg-well/50 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-5 flex items-center gap-2">
                <i className="fas fa-music text-signal text-xs shrink-0" />
                <select
                  value={bgTrack}
                  onChange={(e) => onBgTrackChange(e.target.value as BackgroundTrackId)}
                  className="flex-1 px-3 py-2 rounded-xl bg-panel border border-line-strong text-xs font-bold text-ink-primary focus:border-signal focus:outline-none"
                >
                  {BACKGROUND_TRACKS.map((tr) => (
                    <option key={tr.id} value={tr.id}>{lang === 'ar' ? tr.labelAr : tr.labelEn}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4 flex items-center gap-2">
                <i className="fas fa-wave-square text-ambermark text-xs shrink-0" />
                <select
                  value={filterId}
                  onChange={(e) => onFilterIdChange(e.target.value as VoiceFilterId)}
                  className="flex-1 px-3 py-2 rounded-xl bg-panel border border-line-strong text-xs font-bold text-ink-primary focus:border-signal focus:outline-none"
                >
                  {VOICE_FILTERS.map((f) => (
                    <option key={f.id} value={f.id}>{lang === 'ar' ? f.labelAr : f.labelEn}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => onMasterEnabledChange(!masterEnabled)}
                  className={`btn-tactile w-full h-9 px-3 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    masterEnabled
                      ? 'bg-signal text-white border-signal shadow-sm'
                      : 'bg-panel border-line-strong text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <i className="fas fa-gauge-high text-[10px]" />
                  <span>{lang === 'ar' ? 'ماسترينج إذاعي' : 'Mastering'}</span>
                </button>
              </div>

              {bgTrack !== 'none' && (
                <div className="md:col-span-12 flex items-center gap-3 pt-1">
                  <span className="text-xs font-bold text-ink-secondary shrink-0">{lang === 'ar' ? 'مستوى الموسيقى' : 'Music Level'}</span>
                  <input
                    type="range"
                    min="0.04"
                    max="0.45"
                    step="0.02"
                    value={bgVolume}
                    onChange={(e) => onBgVolumeChange(parseFloat(e.target.value))}
                    className="studio-slider flex-1"
                  />
                  <span className="font-mono text-xs font-bold text-ink-primary tabular-nums w-10 text-end">
                    {Math.round(bgVolume * 100)}%
                  </span>
                </div>
              )}
            </div>

            {/* Generate Action Bar */}
            <div className="px-4 sm:px-5 py-4 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-panel">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-10 h-10 rounded-xl ${currentSwatch.bg} ${currentSwatch.text} flex items-center justify-center font-display font-extrabold text-sm shrink-0`} aria-hidden="true">
                  {(lang === 'ar' ? currentActor.nameAr : currentActor.name).charAt(0)}
                </div>
                <div className="min-w-0 text-sm">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-bold">
                    <span className="font-extrabold text-ink-primary">
                      {studioMode === 'DIALOGUE'
                        ? activeSpeakerList.map((s) => (lang === 'ar' ? s.actor.nameAr : s.actor.name)).join(' × ')
                        : (lang === 'ar' ? currentActor.nameAr : currentActor.name)}
                    </span>
                    <span className="text-ink-muted">·</span>
                    <span className="text-ink-secondary">{lang === 'ar' ? currentDialect.shortAr : currentDialect.shortEn}</span>
                    {masterEnabled && (
                      <>
                        <span className="text-ink-muted">·</span>
                        <span className="text-xs text-signal font-extrabold">{lang === 'ar' ? 'ماسترينج' : 'Mastered'}</span>
                      </>
                    )}
                  </div>
                  <div className="text-xs text-ink-muted font-mono font-bold tabular-nums">
                    Ctrl + Enter {lang === 'ar' ? 'للتوليد السريع' : 'to generate'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {studioMode === 'SINGLE' && (
                  <button
                    type="button"
                    disabled={isLoading || !canSubmit}
                    onClick={() => onSubmitAbcVariants(text, currentActor, selectedDialect, bgTrack, bgVolume, filterId, masterEnabled)}
                    className="btn-tactile py-3.5 px-4 rounded-xl bg-well border-2 border-ambermark/60 text-ambermark hover:bg-ambermark hover:text-black disabled:opacity-40 disabled:cursor-not-allowed text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                    title={lang === 'ar' ? 'يولد نفس النص بـ 3 أداءات للمقارنة (هادي / حماسي / درامي)' : 'Generate 3 contrasting takes'}
                  >
                    <i className="fas fa-clone text-xs" />
                    <span>{lang === 'ar' ? '3 أداءات (A/B/C)' : '3 Takes (A/B/C)'}</span>
                  </button>
                )}

                <button
                  type="submit"
                  disabled={isLoading || !canSubmit}
                  className="btn-tactile py-3.5 px-8 rounded-xl bg-signal text-signal-ink hover:bg-signal-hover disabled:bg-well disabled:text-ink-muted disabled:shadow-none disabled:cursor-not-allowed shadow-cta text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2.5 whitespace-nowrap shrink-0"
                >
                  {isLoading ? (
                    <>
                      <i className="fas fa-circle-notch fa-spin text-sm" />
                      <span>{lang === 'ar' ? 'جارٍ التسجيل...' : 'Recording...'}</span>
                    </>
                  ) : (
                    <>
                      <i className={`fas ${studioMode === 'DIALOGUE' ? 'fa-users' : 'fa-microphone'} text-sm`} />
                      <span>{studioMode === 'DIALOGUE' ? (lang === 'ar' ? 'توليد الحوار الصوتي' : 'Generate Dialogue') : (lang === 'ar' ? 'توليد الصوت الآن' : 'Generate Audio')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          <div className="space-y-2">
            <TemplatesSection
              lang={lang}
              mode="inline"
              onApplyTemplate={(tpl, mode) => {
                setStudioMode('SINGLE');
                onApplyTemplate(tpl, mode);
              }}
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onOpenTemplatesTab}
                className="btn-tactile px-4 py-2 rounded-xl bg-panel border border-line-strong text-xs font-extrabold text-ink-primary hover:border-signal hover:text-signal inline-flex items-center gap-2"
              >
                <span>{lang === 'ar' ? 'عرض كل القوالب' : 'Browse all templates'}</span>
                <i className={`fas ${lang === 'ar' ? 'fa-arrow-left' : 'fa-arrow-right'} text-[10px]`} />
              </button>
            </div>
          </div>

          {children}
        </div>

        {/* ===================== CASTING, DIALECT & TONE RACK ===================== */}
        <aside className="lg:col-span-5 xl:col-span-4 flex flex-col gap-5 min-w-0">
          <div className="rounded-2xl overflow-hidden border border-line-strong bg-panel shadow-panel">
            <div className="relative h-40 w-full bg-well overflow-hidden">
              <img src={vocalBoothImg} alt={lang === 'ar' ? 'غرفة التسجيل الصوتي' : 'Voice-over booth'} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/15" />

              <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-white/75 mb-0.5">{lang === 'ar' ? 'المؤدي النشط' : 'Active voice'}</div>
                  <div className="font-display text-xl font-black text-white leading-tight truncate">{lang === 'ar' ? currentActor.nameAr : currentActor.name}</div>
                  <div className="text-xs font-bold text-white/80 truncate mt-0.5">{currentActor.description}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => handlePreview(e, currentActor)}
                    className={`btn-tactile h-9 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      previewPlayingId === currentActor.id ? 'bg-signal text-white shadow-cta' : 'bg-white/20 hover:bg-white/30 text-white backdrop-blur-sm border border-white/25'
                    }`}
                  >
                    {previewLoadingId === currentActor.id ? <i className="fas fa-circle-notch fa-spin text-[10px]" /> : <i className={`fas ${previewPlayingId === currentActor.id ? 'fa-stop' : 'fa-play'} text-[10px]`} />}
                    <span>{previewPlayingId === currentActor.id ? (lang === 'ar' ? 'إيقاف' : 'Stop') : (lang === 'ar' ? 'معاينة' : 'Sample')}</span>
                  </button>
                  <button type="button" onClick={handleRandomize} className="btn-tactile w-9 h-9 rounded-xl bg-white/20 hover:bg-white/30 text-white backdrop-blur-sm border border-white/25 inline-flex items-center justify-center shrink-0" title={lang === 'ar' ? 'اختيار عشوائي' : 'Randomize'}>
                    <i className="fas fa-shuffle text-xs" />
                  </button>
                </div>
              </div>
            </div>

            {previewError && (
              <div className="px-4 py-2.5 bg-signal-soft border-t border-signal/30 text-xs font-bold text-ink-primary flex items-center gap-2">
                <i className="fas fa-circle-exclamation text-signal" />
                <span>{previewError}</span>
              </div>
            )}

            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-ink-primary">{lang === 'ar' ? 'اختر المؤدي' : 'Voice Actor'}</span>
                <div className="inline-flex p-0.5 rounded-xl bg-well border border-line-strong">
                  {(['MALE', 'FEMALE'] as Gender[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => handleGenderChange(g)}
                      className={`btn-tactile px-3 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 ${
                        !showFavOnly && selectedGender === g ? 'bg-panel text-ink-primary shadow-sm' : 'text-ink-muted hover:text-ink-primary'
                      }`}
                    >
                      {lang === 'ar' ? (g === 'MALE' ? 'رجال' : 'سيدات') : (g === 'MALE' ? 'Male' : 'Female')}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowFavOnly((v) => !v)}
                    className={`btn-tactile px-2.5 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                      showFavOnly ? 'bg-ambermark/20 text-ambermark' : 'text-ink-muted hover:text-ambermark'
                    }`}
                  >
                    <i className="fas fa-star text-[10px]" />
                    <span className="font-mono tabular-nums">{favoriteActorIds.length}</span>
                  </button>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto divide-y divide-line border-t border-b border-line -mx-4 px-4">
                {filteredActors.map((actor) => {
                  const isSelected = actor.id === currentActor.id;
                  const isPreviewPlaying = previewPlayingId === actor.id;
                  const isPreviewLoading = previewLoadingId === actor.id;
                  const isFav = favoriteActorIds.includes(actor.id);
                  const swatch = getActorSwatch(actor.id);
                  return (
                    <div
                      key={actor.id}
                      onClick={() => onSelectActorId(actor.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectActorId(actor.id); } }}
                      className={`py-2.5 flex items-center gap-2.5 cursor-pointer transition-colors px-2 -mx-2 rounded-lg ${isSelected ? 'bg-signal-soft' : 'hover:bg-well/70'}`}
                    >
                      <div className={`w-8 h-8 rounded-lg ${swatch.bg} ${swatch.text} flex items-center justify-center font-display font-extrabold text-xs shrink-0`}>
                        {(lang === 'ar' ? actor.nameAr : actor.name).charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className={`text-sm font-extrabold truncate ${isSelected ? 'text-signal' : 'text-ink-primary'}`}>{lang === 'ar' ? actor.nameAr : actor.name}</div>
                        <div className="text-[11px] font-semibold text-ink-muted truncate">{actor.description}</div>
                      </div>
                      <button type="button" onClick={(e) => { e.stopPropagation(); onToggleFavoriteActor(actor.id); }} className={`btn-tactile w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 ${isFav ? 'text-ambermark' : 'text-ink-muted/60 hover:text-ambermark'}`}>
                        <i className={`${isFav ? 'fas' : 'far'} fa-star text-xs`} />
                      </button>
                      <button type="button" onClick={(e) => handlePreview(e, actor)} className={`btn-tactile w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 ${isPreviewPlaying ? 'bg-signal text-white' : 'text-ink-muted hover:text-ink-primary hover:bg-panel'}`}>
                        {isPreviewLoading ? <i className="fas fa-circle-notch fa-spin text-[11px]" /> : <i className={`fas ${isPreviewPlaying ? 'fa-stop' : 'fa-play'} text-[10px]`} />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-line-strong bg-panel p-4 space-y-3 shadow-panel">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="dialect-select" className="text-xs font-extrabold text-ink-primary">{lang === 'ar' ? 'اللهجة' : 'Dialect'}</label>
              <span className="font-mono text-[11px] font-bold text-ink-muted tabular-nums">{currentDialect.languageCode}</span>
            </div>
            <select id="dialect-select" value={selectedDialect} onChange={(e) => onSelectDialect(e.target.value as DialectId)} className="w-full px-3.5 py-2.5 rounded-xl bg-well border border-line-strong text-sm font-bold text-ink-primary focus:border-signal focus:outline-none cursor-pointer">
              {DIALECT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{lang === 'ar' ? opt.labelAr : opt.labelEn}</option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {DIALECT_OPTIONS.slice(0, 4).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectDialect(opt.id)}
                  className={`btn-tactile px-3 py-1.5 rounded-xl text-xs font-extrabold border whitespace-nowrap shrink-0 ${
                    selectedDialect === opt.id ? 'bg-signal text-white border-signal shadow-sm' : 'bg-well border-line-strong text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {lang === 'ar' ? opt.shortAr : opt.shortEn}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-line-strong bg-panel p-4 space-y-4 shadow-panel">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-ink-primary">{lang === 'ar' ? 'النبرة والأداء' : 'Tone & Performance'}</span>
              <span className="font-mono text-[11px] font-bold text-ink-muted tabular-nums">{VOICE_PRESETS.length} {lang === 'ar' ? 'نبرة' : 'tones'}</span>
            </div>
            <div className="relative">
              <i className={`fas fa-magnifying-glass text-xs text-ink-muted absolute top-1/2 -translate-y-1/2 pointer-events-none ${lang === 'ar' ? 'right-3' : 'left-3'}`} />
              <input type="text" value={toneSearch} onChange={(e) => setToneSearch(e.target.value)} placeholder={lang === 'ar' ? 'ابحث في النبرات والشخصيات...' : 'Filter tones...'} className={`w-full py-2.5 text-xs font-bold bg-well border border-line-strong rounded-xl text-ink-primary placeholder:text-ink-muted focus:border-signal focus:outline-none ${lang === 'ar' ? 'pr-9 pl-3' : 'pl-9 pr-3'}`} />
            </div>
            {!toneSearch.trim() && (
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar border-b border-line">
                {categoryOrder.map((cat) => (
                  <button key={cat} type="button" onClick={() => { setSelectedCategory(cat); setCustomTone(''); }} className={`px-2.5 pb-2 pt-1 text-xs font-extrabold border-b-2 transition-colors whitespace-nowrap shrink-0 ${selectedCategory === cat ? 'border-signal text-ink-primary' : 'border-transparent text-ink-muted hover:text-ink-secondary'}`}>
                    {lang === 'ar' ? CATEGORY_LABELS[cat].ar : CATEGORY_LABELS[cat].en}
                  </button>
                ))}
              </div>
            )}
            <div className={`grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5 transition-opacity ${customTone ? 'opacity-40' : 'opacity-100'}`}>
              {visiblePresets.map((preset) => {
                const active = selectedPresetId === preset.id && !customTone;
                return (
                  <button key={preset.id} type="button" onClick={() => { setSelectedPresetId(preset.id); setCustomTone(''); }} className={`btn-tactile px-3 py-2.5 rounded-xl border text-start flex items-center gap-2 min-w-0 ${active ? 'bg-signal border-signal text-signal-ink shadow-sm' : 'bg-well border-line text-ink-secondary hover:text-ink-primary hover:border-line-strong'}`}>
                    <i className={`fas ${preset.icon} text-xs shrink-0 ${active ? 'text-signal-ink' : 'text-ink-muted'}`} />
                    <span className="text-xs font-extrabold truncate">{lang === 'ar' ? preset.labelAr : preset.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-3 border-t border-line space-y-1.5">
              <label className="text-xs font-extrabold text-ink-secondary block">{lang === 'ar' ? 'توجيه مخصص (اختياري)' : 'Custom direction (optional)'}</label>
              <input type="text" value={customTone} onChange={(e) => { setCustomTone(e.target.value); if (e.target.value) setSelectedPresetId(null); }} placeholder={lang === 'ar' ? 'مثال: يهمس بهدوء وتوتر خفيف...' : 'e.g., Soft whisper...'} className={`w-full px-3.5 py-2.5 rounded-xl bg-well border text-xs font-bold text-ink-primary placeholder:text-ink-muted focus:outline-none ${customTone ? 'border-signal' : 'border-line-strong focus:border-signal'}`} />
            </div>
          </div>
        </aside>
      </div>
    </form>
  );
};
