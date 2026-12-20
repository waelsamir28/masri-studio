import React, { useRef, useState, useEffect } from 'react';
import {
  GeneratedSpeech,
  DIALECT_OPTIONS,
  BACKGROUND_TRACKS,
  VOICE_FILTERS,
  SFX_OPTIONS,
  BackgroundTrackId,
  VoiceFilterId,
  SfxId,
  StudioFolder,
} from '../types';
import {
  VoiceProcessor,
  extractWaveformPeaks,
  mergeAudioUrls,
  previewSfx,
  exportSubtitlesFromAudio,
} from '../services/audioMixer';
import { getActorSwatch } from './actorStyles';
import { ReelsExporterModal } from './ReelsExporterModal';
import { SocialCaptionModal } from './SocialCaptionModal';
import emptyConsoleImg from '../src/assets/images/analog_console_empty_1797648306343.jpg';

interface ResultsViewProps {
  history: GeneratedSpeech[];
  folders: StudioFolder[];
  onCreateFolder: (name: string) => void;
  onMoveToFolder: (speechId: string, folderId: string) => void;
  onImportAudioFile: (file: File, folderId: string) => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onSaveMerged?: (blob: Blob, selectedItems: GeneratedSpeech[]) => void;
  onClearAll?: () => void;
  onGoToStudio?: () => void;
  lang: 'en' | 'ar';
  mode?: 'inline' | 'archive';
}

const formatTimestamp = (ts: number, lang: 'en' | 'ar') => {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(ts));
  } catch {
    return '';
  }
};

interface WaveformInfo {
  peaks: number[];
  duration: number;
  autoStart: number;
  autoEnd: number;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  history,
  folders,
  onCreateFolder,
  onMoveToFolder,
  onImportAudioFile,
  onDelete,
  onToggleFavorite,
  onSaveMerged,
  onClearAll,
  onGoToStudio,
  lang,
  mode = 'inline',
}) => {
  const processorRef = useRef<VoiceProcessor | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playProgress, setPlayProgress] = useState<Record<string, number>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [activeFolderId, setActiveFolderId] = useState<string>('ALL');
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);

  // Per-take DSP, Trim, Filter, SFX, Master & Music overrides
  const [speedMap, setSpeedMap] = useState<Record<string, number>>({});
  const [pitchMap, setPitchMap] = useState<Record<string, number>>({});
  const [trimMap, setTrimMap] = useState<Record<string, { start: number; end: number }>>({});
  const [bgTrackMap, setBgTrackMap] = useState<Record<string, BackgroundTrackId>>({});
  const [bgVolMap, setBgVolMap] = useState<Record<string, number>>({});
  const [filterMap, setFilterMap] = useState<Record<string, VoiceFilterId>>({});
  const [sfxStartMap, setSfxStartMap] = useState<Record<string, SfxId>>({});
  const [sfxEndMap, setSfxEndMap] = useState<Record<string, SfxId>>({});
  const [masterMap, setMasterMap] = useState<Record<string, boolean>>({});
  const [noiseCleanMap, setNoiseCleanMap] = useState<Record<string, boolean>>({});
  const [eqMap, setEqMap] = useState<Record<string, { bass: number; mid: number; treble: number }>>({});
  const [fadeMap, setFadeMap] = useState<Record<string, { fadeIn: number; fadeOut: number }>>({});
  const [waveformMap, setWaveformMap] = useState<Record<string, WaveformInfo>>({});
  const [expandedControlsId, setExpandedControlsId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mergeGap, setMergeGap] = useState<number>(0.4);
  const [isMerging, setIsMerging] = useState(false);
  const [reelsSpeech, setReelsSpeech] = useState<GeneratedSpeech | null>(null);
  const [captionSpeech, setCaptionSpeech] = useState<GeneratedSpeech | null>(null);

  useEffect(() => {
    processorRef.current = new VoiceProcessor();
    return () => {
      processorRef.current?.stop();
    };
  }, []);

  const ensureWaveformLoaded = async (speech: GeneratedSpeech) => {
    if (!speech.audioUrl || waveformMap[speech.id]) return;
    try {
      const data = await extractWaveformPeaks(speech.audioUrl, 88);
      setWaveformMap((prev) => ({
        ...prev,
        [speech.id]: { peaks: data.peaks, duration: data.duration, autoStart: data.trimStart, autoEnd: data.trimEnd },
      }));
      setTrimMap((prev) => ({
        ...prev,
        [speech.id]: prev[speech.id] || { start: 0, end: Number(data.duration.toFixed(2)) },
      }));
    } catch (e) {
      console.warn('Waveform decode failed:', e);
    }
  };

  const stopPlayback = () => {
    processorRef.current?.stop();
    setPlayingId(null);
  };

  const handlePlay = async (speech: GeneratedSpeech) => {
    if (!processorRef.current || !speech.audioUrl) return;
    if (playingId === speech.id) {
      stopPlayback();
      return;
    }

    stopPlayback();
    ensureWaveformLoaded(speech);
    setPlayingId(speech.id);

    const speed = speedMap[speech.id] ?? speech.speed ?? 1.0;
    const pitch = pitchMap[speech.id] ?? speech.pitch ?? 1.0;
    const trim = trimMap[speech.id];
    const bgTrack = bgTrackMap[speech.id] ?? speech.bgTrack ?? 'none';
    const bgVolume = bgVolMap[speech.id] ?? speech.bgVolume ?? 0.16;
    const filterId = filterMap[speech.id] ?? speech.filterId ?? 'clean';
    const sfxStart = sfxStartMap[speech.id] ?? speech.sfxStart ?? 'none';
    const sfxEnd = sfxEndMap[speech.id] ?? speech.sfxEnd ?? 'none';
    const masterEnabled = masterMap[speech.id] ?? speech.masterEnabled ?? false;
    const noiseClean = noiseCleanMap[speech.id] ?? speech.noiseClean ?? false;
    const eq = eqMap[speech.id] ?? { bass: speech.eqBass ?? 0, mid: speech.eqMid ?? 0, treble: speech.eqTreble ?? 0 };
    const fades = fadeMap[speech.id] ?? { fadeIn: speech.fadeIn ?? 0, fadeOut: speech.fadeOut ?? 0 };

    await processorRef.current.processAndPlay(
      speech.audioUrl,
      pitch,
      speed,
      () => {
        setPlayingId(null);
        setPlayProgress((prev) => ({ ...prev, [speech.id]: 0 }));
      },
      {
        trimStart: trim?.start,
        trimEnd: trim?.end,
        bgTrack,
        bgVolume,
        filterId,
        sfxStart,
        sfxEnd,
        masterEnabled,
        noiseClean,
        eqBass: eq.bass,
        eqMid: eq.mid,
        eqTreble: eq.treble,
        fadeIn: fades.fadeIn,
        fadeOut: fades.fadeOut,
        onProgress: (cur, total) => setPlayProgress((prev) => ({ ...prev, [speech.id]: total > 0 ? cur / total : 0 })),
      }
    );
  };

  const handleDownload = async (speech: GeneratedSpeech) => {
    if (!processorRef.current || !speech.audioUrl) return;
    setExportingId(speech.id);
    try {
      const speed = speedMap[speech.id] ?? speech.speed ?? 1.0;
      const pitch = pitchMap[speech.id] ?? speech.pitch ?? 1.0;
      const trim = trimMap[speech.id];
      const bgTrack = bgTrackMap[speech.id] ?? speech.bgTrack ?? 'none';
      const bgVolume = bgVolMap[speech.id] ?? speech.bgVolume ?? 0.16;
      const filterId = filterMap[speech.id] ?? speech.filterId ?? 'clean';
      const sfxStart = sfxStartMap[speech.id] ?? speech.sfxStart ?? 'none';
      const sfxEnd = sfxEndMap[speech.id] ?? speech.sfxEnd ?? 'none';
      const masterEnabled = masterMap[speech.id] ?? speech.masterEnabled ?? false;
      const noiseClean = noiseCleanMap[speech.id] ?? speech.noiseClean ?? false;
      const eq = eqMap[speech.id] ?? { bass: speech.eqBass ?? 0, mid: speech.eqMid ?? 0, treble: speech.eqTreble ?? 0 };
      const fades = fadeMap[speech.id] ?? { fadeIn: speech.fadeIn ?? 0, fadeOut: speech.fadeOut ?? 0 };

      const blob = await processorRef.current.exportProcessedAudio(
        speech.audioUrl,
        pitch,
        speed,
        trim?.start,
        trim?.end,
        bgTrack,
        bgVolume,
        filterId,
        sfxStart,
        sfxEnd,
        masterEnabled,
        noiseClean,
        eq.bass,
        eq.mid,
        eq.treble,
        fades.fadeIn,
        fades.fadeOut
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `MasriStudio_${speech.actor.name.replace(/\s+/g, '_')}.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      console.error('Export failed:', e);
    } finally {
      setExportingId(null);
    }
  };

  const handleExportSub = async (speech: GeneratedSpeech, format: 'srt' | 'vtt') => {
    if (!speech.audioUrl) return;
    await exportSubtitlesFromAudio(speech.audioUrl, speech.text, format, `MasriStudio_${speech.actor.name}`);
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleMergeDownload = async (saveToArchive: boolean) => {
    const selectedItems = selectedIds.map((id) => history.find((h) => h.id === id)).filter((x): x is GeneratedSpeech => !!x && !!x.audioUrl);
    if (selectedItems.length < 2) return;
    setIsMerging(true);
    try {
      const { blob, url } = await mergeAudioUrls(selectedItems.map((i) => i.audioUrl!), mergeGap);
      if (saveToArchive && onSaveMerged) {
        onSaveMerged(blob, selectedItems);
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = `MasriStudio_Merged_${selectedItems.length}.wav`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      setSelectedIds([]);
    } finally {
      setIsMerging(false);
    }
  };

  const handleRemoveSilence = async (speech: GeneratedSpeech) => {
    await ensureWaveformLoaded(speech);
    setWaveformMap((prev) => {
      const info = prev[speech.id];
      if (info) {
        setTrimMap((tPrev) => ({ ...tPrev, [speech.id]: { start: info.autoStart, end: info.autoEnd } }));
      }
      return prev;
    });
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const targetFolder = activeFolderId !== 'ALL' ? activeFolderId : (folders[0]?.id || 'folder_general');
      onImportAudioFile(file, targetFolder);
    }
    e.target.value = '';
  };

  const handleAddFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    onCreateFolder(newFolderName.trim());
    setNewFolderName('');
    setShowNewFolder(false);
  };

  const filteredHistory = history.filter((item) => {
    if (favOnly && !item.isFavorite) return false;
    if (mode === 'archive' && activeFolderId !== 'ALL' && (item.folderId || 'folder_general') !== activeFolderId) return false;
    if (mode === 'archive' && searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        item.text.toLowerCase().includes(q) ||
        item.actor.name.toLowerCase().includes(q) ||
        item.actor.nameAr.includes(searchQuery.trim())
      );
    }
    return true;
  });

  const importInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="audio/*"
      className="hidden"
      onChange={handleFilePicked}
    />
  );

  if (history.length === 0) {
    if (mode === 'inline') return null;

    return (
      <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
        {importInput}
        <div className="bg-panel border border-line-strong rounded-2xl overflow-hidden shadow-panel">
          <div className="relative h-60 w-full bg-well overflow-hidden">
            <img src={emptyConsoleImg} alt={lang === 'ar' ? 'وحدة تحكم صوتية' : 'Studio console'} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-black text-white">{lang === 'ar' ? 'أرشيفك فاضي لسه' : 'No recordings yet'}</h2>
              <p className="text-sm font-bold text-white/85 max-w-xl">
                {lang === 'ar'
                  ? 'ابدأ بالتسجيل من الاستوديو أو ارفع أي ملف صوتي MP3/WAV من جهازك لتعديله.'
                  : 'Generate a take from the studio or upload any local audio file to edit and export.'}
              </p>
            </div>
          </div>
          <div className="p-6 flex flex-wrap items-center justify-between gap-4 border-t border-line">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-tactile h-11 px-5 rounded-xl bg-well border border-line-strong text-ink-primary hover:border-signal text-sm font-extrabold inline-flex items-center gap-2"
            >
              <i className="fas fa-upload text-xs" />
              <span>{lang === 'ar' ? 'رفع ملف صوتي' : 'Import Audio'}</span>
            </button>
            {onGoToStudio && (
              <button type="button" onClick={onGoToStudio} className="btn-tactile h-11 px-6 rounded-xl bg-signal text-signal-ink hover:bg-signal-hover shadow-cta text-sm font-extrabold">
                {lang === 'ar' ? 'افتح الاستوديو' : 'Open Studio'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={mode === 'archive' ? 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6' : 'pt-6 border-t border-line'}>
      {importInput}

      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex items-baseline gap-3">
          <h2 className="font-display text-xl font-black text-ink-primary">
            {mode === 'archive' ? (lang === 'ar' ? 'التسجيلات والمشاريع' : 'Projects & Archive') : (lang === 'ar' ? 'التسجيلات الأخيرة' : 'Session Takes')}
          </h2>
          <span className="font-mono text-xs font-bold text-ink-muted tabular-nums">
            {filteredHistory.length} {lang === 'ar' ? 'ملف' : 'takes'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {mode === 'archive' && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-tactile h-10 px-4 rounded-xl bg-well border border-line-strong text-xs font-extrabold text-ink-primary hover:border-signal inline-flex items-center gap-2 whitespace-nowrap"
            >
              <i className="fas fa-upload text-signal text-[11px]" />
              <span>{lang === 'ar' ? 'رفع ملف صوتي' : 'Import Audio'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setFavOnly((v) => !v)}
            className={`btn-tactile h-10 px-3.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 ${
              favOnly ? 'border-ambermark bg-ambermark/15 text-ambermark' : 'border-line-strong bg-well text-ink-secondary hover:text-ink-primary'
            }`}
          >
            <i className="fas fa-star text-[11px]" />
            <span>{lang === 'ar' ? 'المفضلة' : 'Favorites'}</span>
          </button>

          {mode === 'archive' && (
            <div className="relative">
              <i className={`fas fa-magnifying-glass text-xs text-ink-muted absolute top-1/2 -translate-y-1/2 pointer-events-none ${lang === 'ar' ? 'right-3' : 'left-3'}`} />
              <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder={lang === 'ar' ? 'ابحث في التسجيلات...' : 'Search...'} className={`w-44 sm:w-56 py-2 text-sm font-bold bg-well border border-line-strong rounded-xl text-ink-primary placeholder:text-ink-muted focus:border-signal focus:outline-none ${lang === 'ar' ? 'pr-9 pl-3' : 'pl-9 pr-3'}`} />
            </div>
          )}

          {mode === 'archive' && onClearAll && history.length > 1 && (
            <button type="button" onClick={() => { stopPlayback(); onClearAll(); }} className="btn-tactile h-10 px-4 rounded-xl text-xs font-extrabold text-ink-secondary border border-line-strong hover:text-signal hover:border-signal">
              {lang === 'ar' ? 'مسح الكل' : 'Clear All'}
            </button>
          )}
        </div>
      </div>

      {/* Folders Strip (Archive Mode) */}
      {mode === 'archive' && (
        <div className="flex flex-wrap items-center gap-2 mb-5 pb-4 border-b border-line">
          <button
            type="button"
            onClick={() => setActiveFolderId('ALL')}
            className={`btn-tactile h-9 px-3.5 rounded-xl text-xs font-extrabold border ${
              activeFolderId === 'ALL' ? 'bg-signal text-white border-signal' : 'bg-well border-line-strong text-ink-secondary hover:text-ink-primary'
            }`}
          >
            {lang === 'ar' ? 'كل المشاريع' : 'All Folders'}
          </button>
          {folders.map((folder) => {
            const count = history.filter((h) => (h.folderId || 'folder_general') === folder.id).length;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => setActiveFolderId(folder.id)}
                className={`btn-tactile h-9 px-3.5 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 ${
                  activeFolderId === folder.id ? 'bg-signal text-white border-signal' : 'bg-well border-line-strong text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <i className="fas fa-folder text-[10px]" />
                <span>{folder.name}</span>
                <span className="font-mono opacity-75 tabular-nums">({count})</span>
              </button>
            );
          })}
          {showNewFolder ? (
            <form onSubmit={handleAddFolder} className="inline-flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={lang === 'ar' ? 'اسم المجلد...' : 'Folder name...'}
                className="h-9 px-3 rounded-xl bg-panel border border-signal text-xs font-bold text-ink-primary focus:outline-none w-32"
              />
              <button type="submit" className="btn-tactile h-9 px-3 rounded-xl bg-ink-primary text-canvas text-xs font-extrabold">{lang === 'ar' ? 'إضافة' : 'Add'}</button>
              <button type="button" onClick={() => setShowNewFolder(false)} className="h-9 px-2 text-xs font-bold text-ink-muted">✕</button>
            </form>
          ) : (
            <button type="button" onClick={() => setShowNewFolder(true)} className="btn-tactile h-9 px-3 rounded-xl border border-dashed border-line-strong text-xs font-extrabold text-ink-muted hover:text-signal hover:border-signal">
              + {lang === 'ar' ? 'مجلد جديد' : 'New Folder'}
            </button>
          )}
        </div>
      )}

      {/* Multi-Take Merge Action Bar */}
      {selectedIds.length >= 2 && (
        <div className="mb-4 p-4 rounded-2xl bg-signal-soft border-2 border-signal flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-sm font-extrabold text-ink-primary">
            <i className="fas fa-layer-group text-signal" />
            <span>{lang === 'ar' ? `مختار ${selectedIds.length} تسجيلات للدمج` : `${selectedIds.length} selected`}</span>
            <select value={mergeGap} onChange={(e) => setMergeGap(parseFloat(e.target.value))} className="px-3 py-1.5 rounded-lg bg-panel border border-line-strong text-xs font-bold text-ink-primary">
              <option value={0}>{lang === 'ar' ? 'فاصل: 0 ث' : 'Gap: 0s'}</option>
              <option value={0.4}>{lang === 'ar' ? 'فاصل: 0.4 ث' : 'Gap: 0.4s'}</option>
              <option value={0.8}>{lang === 'ar' ? 'فاصل: 0.8 ث' : 'Gap: 0.8s'}</option>
              <option value={1.2}>{lang === 'ar' ? 'فاصل: 1.2 ث' : 'Gap: 1.2s'}</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onSaveMerged && (
              <button type="button" disabled={isMerging} onClick={() => handleMergeDownload(true)} className="btn-tactile h-10 px-4 rounded-xl bg-ink-primary text-canvas text-xs font-extrabold inline-flex items-center gap-2">
                <i className="fas fa-floppy-disk" />
                <span>{lang === 'ar' ? 'دمج وحفظ' : 'Merge & Save'}</span>
              </button>
            )}
            <button type="button" disabled={isMerging} onClick={() => handleMergeDownload(false)} className="btn-tactile h-10 px-4 rounded-xl bg-signal text-white shadow-cta text-xs font-extrabold inline-flex items-center gap-2">
              <i className="fas fa-download" />
              <span>{lang === 'ar' ? 'دمج وتحميل WAV' : 'Merge WAV'}</span>
            </button>
            <button type="button" onClick={() => setSelectedIds([])} className="h-10 px-3 text-xs font-extrabold text-ink-secondary">{lang === 'ar' ? 'إلغاء' : 'Cancel'}</button>
          </div>
        </div>
      )}

      {/* Takes List */}
      <div className="divide-y divide-line border border-line-strong bg-panel rounded-2xl overflow-hidden shadow-panel">
        {filteredHistory.map((speech) => {
          const isPlaying = playingId === speech.id;
          const isExpanded = expandedControlsId === speech.id;
          const isSelectedForMerge = selectedIds.includes(speech.id);
          const swatch = getActorSwatch(speech.actor.id);
          const speed = speedMap[speech.id] ?? speech.speed ?? 1.0;
          const pitch = pitchMap[speech.id] ?? speech.pitch ?? 1.0;
          const bgTrack = bgTrackMap[speech.id] ?? speech.bgTrack ?? 'none';
          const bgVolume = bgVolMap[speech.id] ?? speech.bgVolume ?? 0.16;
          const filterId = filterMap[speech.id] ?? speech.filterId ?? 'clean';
          const sfxStart = sfxStartMap[speech.id] ?? speech.sfxStart ?? 'none';
          const sfxEnd = sfxEndMap[speech.id] ?? speech.sfxEnd ?? 'none';
          const masterEnabled = masterMap[speech.id] ?? speech.masterEnabled ?? false;
          const noiseClean = noiseCleanMap[speech.id] ?? speech.noiseClean ?? false;
          const eq = eqMap[speech.id] ?? { bass: speech.eqBass ?? 0, mid: speech.eqMid ?? 0, treble: speech.eqTreble ?? 0 };
          const fades = fadeMap[speech.id] ?? { fadeIn: speech.fadeIn ?? 0, fadeOut: speech.fadeOut ?? 0 };
          const wave = waveformMap[speech.id];
          const trim = trimMap[speech.id] || (wave ? { start: 0, end: wave.duration } : { start: 0, end: 1 });
          const progressRatio = playProgress[speech.id] ?? 0;
          const isExporting = exportingId === speech.id;

          return (
            <article key={speech.id} className={`px-4 sm:px-5 py-4 transition-colors ${isPlaying ? 'bg-well/75' : isSelectedForMerge ? 'bg-signal-soft/50' : 'hover:bg-well/35'}`}>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <input type="checkbox" checked={isSelectedForMerge} onChange={() => handleToggleSelect(speech.id)} className="mt-3 w-4 h-4 accent-[#ff5436] cursor-pointer shrink-0" />
                  <div className={`w-10 h-10 rounded-xl ${swatch.bg} ${swatch.text} flex items-center justify-center font-display font-black text-sm shrink-0`}>
                    {(lang === 'ar' ? speech.actor.nameAr : speech.actor.name).charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <span className="font-extrabold text-ink-primary">
                        {speech.isImported
                          ? (lang === 'ar' ? 'ملف مرفوع' : 'Imported')
                          : speech.castSummary
                            ? speech.castSummary
                            : speech.isDialogue && speech.secondActor
                              ? `${lang === 'ar' ? speech.actor.nameAr : speech.actor.name} × ${lang === 'ar' ? speech.secondActor.nameAr : speech.secondActor.name}`
                              : (lang === 'ar' ? speech.actor.nameAr : speech.actor.name)}
                      </span>
                      <span className="text-ink-muted">·</span>
                      <span className="font-bold text-ink-secondary">
                        {speech.isMerged ? (lang === 'ar' ? 'ملف مدمج' : 'Merged') : speech.isDialogue ? (lang === 'ar' ? 'حوار درامي' : 'Drama') : (speech.dialect ? (DIALECT_OPTIONS.find((d) => d.id === speech.dialect)?.shortAr || '') : '')}
                      </span>
                      {speech.takeVariant && (
                        <>
                          <span className="text-ink-muted">·</span>
                          <span className="text-xs font-extrabold text-ambermark">{speech.takeVariant}</span>
                        </>
                      )}
                      {masterEnabled && (
                        <>
                          <span className="text-ink-muted">·</span>
                          <span className="text-xs font-extrabold text-signal">{lang === 'ar' ? 'ماسترينج' : 'Mastered'}</span>
                        </>
                      )}
                      {noiseClean && (
                        <>
                          <span className="text-ink-muted">·</span>
                          <span className="text-xs font-extrabold text-sky-400">{lang === 'ar' ? 'منقّى' : 'Clean'}</span>
                        </>
                      )}
                      <span className="text-ink-muted">·</span>
                      <span className="font-mono text-xs font-bold text-ink-muted tabular-nums">{formatTimestamp(speech.timestamp, lang)}</span>
                    </div>
                    <p className="text-sm font-bold text-ink-secondary mt-1 line-clamp-2 leading-relaxed" dir="rtl">{speech.text}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button type="button" onClick={() => handlePlay(speech)} className={`btn-tactile h-10 px-4 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${isPlaying ? 'bg-signal text-white shadow-cta' : 'bg-well text-ink-primary border border-line-strong hover:border-signal'}`}>
                    <i className={`fas ${isPlaying ? 'fa-stop' : 'fa-play'} text-xs`} />
                    <span>{isPlaying ? (lang === 'ar' ? 'إيقاف' : 'Stop') : (lang === 'ar' ? 'تشغيل' : 'Play')}</span>
                  </button>
                  <button type="button" onClick={() => { const next = isExpanded ? null : speech.id; setExpandedControlsId(next); if (next) ensureWaveformLoaded(speech); }} className={`btn-tactile w-10 h-10 rounded-xl border inline-flex items-center justify-center shrink-0 ${isExpanded ? 'border-signal text-signal bg-signal-soft' : 'border-line-strong bg-well text-ink-secondary hover:text-ink-primary'}`} title={lang === 'ar' ? 'استوديو التعديل (قص / فلاتر / SFX / SRT)' : 'Edit Audio'}>
                    <i className="fas fa-sliders text-xs" />
                  </button>
                  <button type="button" onClick={() => setCaptionSpeech(speech)} className="btn-tactile w-10 h-10 rounded-xl border border-line-strong bg-well text-ink-secondary hover:text-ambermark hover:border-ambermark inline-flex items-center justify-center shrink-0" title={lang === 'ar' ? 'كابشن وهاشتاجات للريلز' : 'Social Caption & Hashtags'}>
                    <i className="fas fa-hashtag text-xs" />
                  </button>
                  <button type="button" onClick={() => setReelsSpeech(speech)} className="btn-tactile w-10 h-10 rounded-xl border border-line-strong bg-well text-ink-secondary hover:text-signal hover:border-signal inline-flex items-center justify-center shrink-0" title={lang === 'ar' ? 'تصدير فيديو ريلز 9:16' : 'Reels 9:16'}>
                    <i className="fas fa-video text-xs" />
                  </button>
                  <button type="button" onClick={() => onToggleFavorite(speech.id)} className={`btn-tactile w-10 h-10 rounded-xl border inline-flex items-center justify-center shrink-0 ${speech.isFavorite ? 'border-ambermark bg-ambermark/15 text-ambermark' : 'border-line-strong bg-well text-ink-muted hover:text-ambermark'}`}>
                    <i className={`${speech.isFavorite ? 'fas' : 'far'} fa-star text-xs`} />
                  </button>
                  <button type="button" onClick={() => handleDownload(speech)} disabled={isExporting} className="btn-tactile w-10 h-10 rounded-xl border border-line-strong bg-well text-ink-primary hover:border-signal hover:text-signal inline-flex items-center justify-center shrink-0 disabled:opacity-50" title="WAV">
                    <i className={`fas ${isExporting ? 'fa-circle-notch fa-spin' : 'fa-download'} text-xs`} />
                  </button>
                  <button type="button" onClick={() => { if (playingId === speech.id) stopPlayback(); onDelete(speech.id); }} className="btn-tactile w-10 h-10 rounded-xl text-ink-muted hover:text-signal hover:bg-signal-soft inline-flex items-center justify-center shrink-0">
                    <i className="fas fa-trash-can text-xs" />
                  </button>
                </div>
              </div>

              {/* FULL AUDIO EDITOR: Waveform Trim + Filters + SFX Soundboard + Mastering + Folder + SRT/VTT */}
              {isExpanded && (
                <div className="mt-4 pt-4 border-t border-line space-y-4">
                  {/* Waveform */}
                  <div className="p-3.5 rounded-xl bg-canvas border border-line-strong space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                      <span className="text-ink-primary">{lang === 'ar' ? 'الموجة الصوتية وقص السكتات' : 'Waveform & Auto Trim'}</span>
                      <div className="flex items-center gap-3">
                        {wave && <span className="font-mono text-ink-muted tabular-nums">{trim.start.toFixed(1)}s — {trim.end.toFixed(1)}s / {wave.duration.toFixed(1)}s</span>}
                        <button type="button" onClick={() => handleRemoveSilence(speech)} className="btn-tactile px-3 py-1.5 rounded-lg bg-signal-soft text-signal border border-signal/35 hover:bg-signal hover:text-white text-[11px] font-extrabold">
                          {lang === 'ar' ? 'حذف السكتات تلقائي' : 'Auto Trim'}
                        </button>
                      </div>
                    </div>
                    {wave && (
                      <div className="space-y-2">
                        <div className="relative h-14 flex items-center gap-[2px] px-2 rounded-lg bg-well overflow-hidden" dir="ltr">
                          {wave.peaks.map((amp, i) => {
                            const frac = i / wave.peaks.length;
                            const inTrim = frac >= trim.start / Math.max(0.01, wave.duration) && frac <= trim.end / Math.max(0.01, wave.duration);
                            const passed = isPlaying && frac <= progressRatio;
                            return <div key={i} className={`flex-1 rounded-full ${passed ? 'bg-signal' : inTrim ? 'bg-ink-primary/80' : 'bg-ink-muted/25'}`} style={{ height: `${Math.max(12, Math.round(amp * 88))}%` }} />;
                          })}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-bold">
                          <div className="flex items-center gap-2">
                            <span className="text-ink-secondary w-12">{lang === 'ar' ? 'البداية' : 'Start'}</span>
                            <input type="range" min={0} max={Math.max(0, wave.duration - 0.1)} step={0.05} value={trim.start} onChange={(e) => setTrimMap((p) => ({ ...p, [speech.id]: { start: Math.min(parseFloat(e.target.value), trim.end - 0.1), end: trim.end } }))} className="studio-slider flex-1" />
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-ink-secondary w-12">{lang === 'ar' ? 'النهاية' : 'End'}</span>
                            <input type="range" min={0.1} max={wave.duration} step={0.05} value={trim.end} onChange={(e) => setTrimMap((p) => ({ ...p, [speech.id]: { start: trim.start, end: Math.max(parseFloat(e.target.value), trim.start + 0.1) } }))} className="studio-slider flex-1" />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Filters, SFX, Mastering & Folder */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-xs font-bold">
                    <div className="space-y-1">
                      <span className="text-ink-muted">{lang === 'ar' ? 'الفلتر الإذاعي' : 'Voice Filter'}</span>
                      <select value={filterId} onChange={(e) => setFilterMap((p) => ({ ...p, [speech.id]: e.target.value as VoiceFilterId }))} className="w-full px-3 py-2 rounded-xl bg-well border border-line-strong text-ink-primary">
                        {VOICE_FILTERS.map((f) => <option key={f.id} value={f.id}>{lang === 'ar' ? f.labelAr : f.labelEn}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <span className="text-ink-muted">{lang === 'ar' ? 'مؤثر البداية (SFX)' : 'Intro SFX'}</span>
                      <select value={sfxStart} onChange={(e) => { const v = e.target.value as SfxId; setSfxStartMap((p) => ({ ...p, [speech.id]: v })); previewSfx(v); }} className="w-full px-3 py-2 rounded-xl bg-well border border-line-strong text-ink-primary">
                        {SFX_OPTIONS.map((s) => <option key={s.id} value={s.id}>{lang === 'ar' ? s.labelAr : s.labelEn}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <span className="text-ink-muted">{lang === 'ar' ? 'مؤثر النهاية (SFX)' : 'Outro SFX'}</span>
                      <select value={sfxEnd} onChange={(e) => { const v = e.target.value as SfxId; setSfxEndMap((p) => ({ ...p, [speech.id]: v })); previewSfx(v); }} className="w-full px-3 py-2 rounded-xl bg-well border border-line-strong text-ink-primary">
                        {SFX_OPTIONS.map((s) => <option key={s.id} value={s.id}>{lang === 'ar' ? s.labelAr : s.labelEn}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <span className="text-ink-muted">{lang === 'ar' ? 'المشروع / المجلد' : 'Folder'}</span>
                      <select value={speech.folderId || 'folder_general'} onChange={(e) => onMoveToFolder(speech.id, e.target.value)} className="w-full px-3 py-2 rounded-xl bg-well border border-line-strong text-ink-primary">
                        {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                      </select>
                    </div>
                  </div>

                  {/* SFX Soundboard Quick Preview + Speed/Pitch + Music */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-ink-muted me-1">{lang === 'ar' ? 'تجربة المؤثرات:' : 'SFX:'}</span>
                    {SFX_OPTIONS.filter((s) => s.id !== 'none').map((s) => (
                      <button key={s.id} type="button" onClick={() => previewSfx(s.id)} className="btn-tactile px-2.5 py-1 rounded-lg bg-well border border-line-strong text-[11px] font-bold text-ink-secondary hover:text-signal hover:border-signal">
                        {lang === 'ar' ? s.labelAr : s.labelEn}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-center text-xs font-bold pt-2 border-t border-line">
                    <div className="flex items-center gap-2">
                      <span className="text-ink-secondary shrink-0">{lang === 'ar' ? 'السرعة' : 'Speed'}</span>
                      <input type="range" min="0.75" max="1.5" step="0.05" value={speed} onChange={(e) => setSpeedMap((p) => ({ ...p, [speech.id]: parseFloat(e.target.value) }))} className="studio-slider flex-1" />
                      <span className="font-mono tabular-nums w-9 text-end">{speed.toFixed(1)}×</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-ink-secondary shrink-0">{lang === 'ar' ? 'الطبقة' : 'Pitch'}</span>
                      <input type="range" min="0.8" max="1.2" step="0.02" value={pitch} onChange={(e) => setPitchMap((p) => ({ ...p, [speech.id]: parseFloat(e.target.value) }))} className="studio-slider flex-1" />
                      <span className="font-mono tabular-nums w-9 text-end">{pitch.toFixed(1)}×</span>
                    </div>
                    <select value={bgTrack} onChange={(e) => setBgTrackMap((p) => ({ ...p, [speech.id]: e.target.value as BackgroundTrackId }))} className="px-3 py-2 rounded-xl bg-well border border-line-strong text-xs font-bold text-ink-primary">
                      {BACKGROUND_TRACKS.map((tr) => <option key={tr.id} value={tr.id}>{lang === 'ar' ? tr.labelAr : tr.labelEn}</option>)}
                    </select>
                    <button type="button" onClick={() => setMasterMap((p) => ({ ...p, [speech.id]: !masterEnabled }))} className={`btn-tactile h-9 px-3 rounded-xl border text-xs font-extrabold ${masterEnabled ? 'bg-signal text-white border-signal' : 'bg-well border-line-strong text-ink-secondary'}`}>
                      {masterEnabled ? (lang === 'ar' ? '✓ ماسترينج مفعل' : '✓ Mastered') : (lang === 'ar' ? 'تفعيل الماسترينج' : 'Enable Master')}
                    </button>
                  </div>

                  {/* 3-Band EQ + Fade In/Out + Noise Cleanup */}
                  <div className="p-3.5 rounded-xl bg-elevated border border-line space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-ink-primary">
                        {lang === 'ar' ? 'المعادل الصوتي (3-Band EQ) والتلاشي وتنقية الضوضاء' : '3-Band EQ, Fades & Noise Cleanup'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setNoiseCleanMap((p) => ({ ...p, [speech.id]: !noiseClean }))}
                          className={`btn-tactile h-8 px-3 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1.5 ${
                            noiseClean ? 'bg-sky-500/20 border-sky-400 text-sky-400' : 'bg-well border-line-strong text-ink-secondary hover:text-ink-primary'
                          }`}
                        >
                          <i className="fas fa-wand-magic-sparkles text-[10px]" />
                          <span>{noiseClean ? (lang === 'ar' ? '✓ تنقية الضوضاء' : '✓ Noise Clean') : (lang === 'ar' ? 'تنقية الضوضاء' : 'Noise Clean')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEqMap((p) => ({ ...p, [speech.id]: { bass: 0, mid: 0, treble: 0 } }));
                            setFadeMap((p) => ({ ...p, [speech.id]: { fadeIn: 0, fadeOut: 0 } }));
                          }}
                          className="text-[11px] font-bold text-ink-muted hover:text-signal"
                        >
                          {lang === 'ar' ? 'تصفير' : 'Reset'}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-bold">
                      <div className="flex items-center gap-2">
                        <span className="text-ink-secondary w-16 shrink-0">{lang === 'ar' ? 'البيز Bass' : 'Bass'}</span>
                        <input
                          type="range"
                          min="-12"
                          max="12"
                          step="1"
                          value={eq.bass}
                          onChange={(e) => setEqMap((p) => ({ ...p, [speech.id]: { ...eq, bass: parseFloat(e.target.value) } }))}
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono tabular-nums w-10 text-end">{eq.bass > 0 ? `+${eq.bass}` : eq.bass}dB</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-ink-secondary w-16 shrink-0">{lang === 'ar' ? 'الوسط Mid' : 'Mid'}</span>
                        <input
                          type="range"
                          min="-12"
                          max="12"
                          step="1"
                          value={eq.mid}
                          onChange={(e) => setEqMap((p) => ({ ...p, [speech.id]: { ...eq, mid: parseFloat(e.target.value) } }))}
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono tabular-nums w-10 text-end">{eq.mid > 0 ? `+${eq.mid}` : eq.mid}dB</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-ink-secondary w-16 shrink-0">{lang === 'ar' ? 'الحدة High' : 'Treble'}</span>
                        <input
                          type="range"
                          min="-12"
                          max="12"
                          step="1"
                          value={eq.treble}
                          onChange={(e) => setEqMap((p) => ({ ...p, [speech.id]: { ...eq, treble: parseFloat(e.target.value) } }))}
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono tabular-nums w-10 text-end">{eq.treble > 0 ? `+${eq.treble}` : eq.treble}dB</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-bold pt-2 border-t border-line/60">
                      <div className="flex items-center gap-2">
                        <span className="text-ink-secondary w-24 shrink-0">{lang === 'ar' ? 'دخول هادئ' : 'Fade In'}</span>
                        <input
                          type="range"
                          min="0"
                          max="2"
                          step="0.1"
                          value={fades.fadeIn}
                          onChange={(e) => setFadeMap((p) => ({ ...p, [speech.id]: { ...fades, fadeIn: parseFloat(e.target.value) } }))}
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono tabular-nums w-9 text-end">{fades.fadeIn.toFixed(1)}s</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-ink-secondary w-24 shrink-0">{lang === 'ar' ? 'خروج هادئ' : 'Fade Out'}</span>
                        <input
                          type="range"
                          min="0"
                          max="2.5"
                          step="0.1"
                          value={fades.fadeOut}
                          onChange={(e) => setFadeMap((p) => ({ ...p, [speech.id]: { ...fades, fadeOut: parseFloat(e.target.value) } }))}
                          className="studio-slider flex-1"
                        />
                        <span className="font-mono tabular-nums w-9 text-end">{fades.fadeOut.toFixed(1)}s</span>
                      </div>
                    </div>
                  </div>

                  {/* Export Subtitle & Caption Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
                    <span className="text-xs font-bold text-ink-muted">{lang === 'ar' ? 'تصدير ملفات الترجمة والكابشن (CapCut / Premiere / Reels):' : 'Export timed subtitles & caption:'}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => setCaptionSpeech(speech)} className="btn-tactile h-8 px-3.5 rounded-lg bg-ambermark/15 border border-ambermark/50 text-xs font-extrabold text-ambermark hover:bg-ambermark hover:text-black">
                        <i className="fas fa-hashtag me-1.5 text-[10px]" /> {lang === 'ar' ? 'كابشن وهاشتاجات' : 'Caption'}
                      </button>
                      <button type="button" onClick={() => handleExportSub(speech, 'srt')} className="btn-tactile h-8 px-3.5 rounded-lg bg-well border border-line-strong text-xs font-extrabold text-ink-primary hover:border-signal hover:text-signal">
                        <i className="fas fa-closed-captioning me-1.5 text-[10px]" /> SRT
                      </button>
                      <button type="button" onClick={() => handleExportSub(speech, 'vtt')} className="btn-tactile h-8 px-3.5 rounded-lg bg-well border border-line-strong text-xs font-extrabold text-ink-primary hover:border-signal hover:text-signal">
                        <i className="fas fa-closed-captioning me-1.5 text-[10px]" /> VTT
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </article>
          );
        })}

        {filteredHistory.length === 0 && (
          <div className="py-10 text-center text-sm font-bold text-ink-muted">{lang === 'ar' ? 'مفيش تسجيلات مطابقة للفلتر الحالي.' : 'No recordings match.'}</div>
        )}
      </div>

      {reelsSpeech && <ReelsExporterModal speech={reelsSpeech} lang={lang} onClose={() => setReelsSpeech(null)} />}
      {captionSpeech && <SocialCaptionModal speech={captionSpeech} lang={lang} onClose={() => setCaptionSpeech(null)} />}
    </div>
  );
};
