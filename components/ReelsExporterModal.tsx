import React, { useEffect, useRef, useState } from 'react';
import { GeneratedSpeech, BACKGROUND_TRACKS, BackgroundTrackId } from '../types';
import { renderBackgroundTrackBuffer } from '../services/audioMixer';
import reelsBackdropImg from '../src/assets/images/reels_studio_backdrop_1797649683194.jpg';

interface ReelsExporterModalProps {
  speech: GeneratedSpeech;
  lang: 'en' | 'ar';
  onClose: () => void;
}

type ReelsThemeId = 'studio' | 'coral' | 'gold' | 'midnight';

const REELS_THEMES: Array<{
  id: ReelsThemeId;
  labelAr: string;
  labelEn: string;
  accent: string;
  bgTop: string;
  bgBottom: string;
  usePhoto: boolean;
}> = [
  { id: 'studio', labelAr: 'استوديو ليلي', labelEn: 'Studio Photo', accent: '#FF5436', bgTop: 'rgba(11,14,20,0.45)', bgBottom: 'rgba(11,14,20,0.92)', usePhoto: true },
  { id: 'coral', labelAr: 'أحمر برودكاست', labelEn: 'Broadcast Red', accent: '#FF6B4A', bgTop: '#1A0D10', bgBottom: '#0B090C', usePhoto: false },
  { id: 'gold', labelAr: 'ذهبي فاخر', labelEn: 'Warm Gold', accent: '#F5A524', bgTop: '#1A1610', bgBottom: '#0A0B0F', usePhoto: false },
  { id: 'midnight', labelAr: 'أزرق سينمائي', labelEn: 'Midnight Slate', accent: '#38BDF8', bgTop: '#0B1628', bgBottom: '#080B11', usePhoto: false },
];

export const ReelsExporterModal: React.FC<ReelsExporterModalProps> = ({ speech, lang, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [themeId, setThemeId] = useState<ReelsThemeId>('studio');
  const [bgTrack, setBgTrack] = useState<BackgroundTrackId>(speech.bgTrack || 'podcast_warm');
  const [bgVolume, setBgVolume] = useState<number>(speech.bgVolume ?? 0.16);
  const [brandLabel, setBrandLabel] = useState(lang === 'ar' ? 'ستوديو مصري' : 'Masri Voice Studio');
  const [isExporting, setIsExporting] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  const cleanText = speech.text.replace(/\([^)]{1,40}\)/g, ' ').replace(/\s{2,}/g, ' ').trim();
  const words = cleanText.split(/\s+/).filter(Boolean);
  const activeTheme = REELS_THEMES.find((t) => t.id === themeId) || REELS_THEMES[0];

  useEffect(() => {
    const img = new Image();
    img.src = reelsBackdropImg;
    img.onload = () => {
      bgImageRef.current = img;
      drawFrame(0.25, new Uint8Array(32).fill(80));
    };
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, []);

  useEffect(() => {
    if (!isPreviewing && !isExporting) {
      drawFrame(0.25, new Uint8Array(32).fill(70));
    }
  }, [themeId, brandLabel]);

  const drawFrame = (ratio: number, freqData: Uint8Array) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;

    ctx.clearRect(0, 0, W, H);

    // Background layer
    if (activeTheme.usePhoto && bgImageRef.current) {
      const img = bgImageRef.current;
      const scale = Math.max(W / img.width, H / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, activeTheme.bgTop);
    grad.addColorStop(1, activeTheme.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle accent border bar at top
    ctx.fillStyle = activeTheme.accent;
    ctx.fillRect(0, 0, W * Math.max(0.02, Math.min(1, ratio)), 8);

    // Brand tag at top
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.font = '800 24px Alexandria, Cairo, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText(brandLabel || 'ستوديو مصري', W / 2, 74);

    ctx.font = '700 18px Cairo, sans-serif';
    ctx.fillStyle = activeTheme.accent;
    ctx.fillText(
      speech.isDialogue && speech.secondActor
        ? `${speech.actor.nameAr} × ${speech.secondActor.nameAr}`
        : speech.actor.nameAr,
      W / 2,
      108
    );
    ctx.restore();

    // Synchronized bold Arabic caption window (shows 6–8 words around active word)
    const activeWordIdx = Math.min(words.length - 1, Math.floor(ratio * words.length));
    const chunkSize = 7;
    const chunkStart = Math.floor(Math.max(0, activeWordIdx) / chunkSize) * chunkSize;
    const visibleWords = words.slice(chunkStart, chunkStart + chunkSize);

    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Word wrap visible chunk into crisp lines
    const maxLineW = W - 90;
    const fontSize = 46;
    ctx.font = `900 ${fontSize}px Cairo, Alexandria, sans-serif`;

    const lines: string[][] = [[]];
    for (const w of visibleWords) {
      const candidate = [...lines[lines.length - 1], w].join(' ');
      if (ctx.measureText(candidate).width > maxLineW && lines[lines.length - 1].length > 0) {
        lines.push([w]);
      } else {
        lines[lines.length - 1].push(w);
      }
    }

    const lineH = 74;
    const blockStartY = H * 0.44 - ((lines.length - 1) * lineH) / 2;

    lines.forEach((lineWords, li) => {
      const y = blockStartY + li * lineH;
      const lineText = lineWords.join(' ');
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(lineText, W / 2, y + 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(lineText, W / 2, y);
    });
    ctx.restore();

    // Active word highlight bar underneath caption
    ctx.save();
    ctx.fillStyle = activeTheme.accent;
    ctx.beginPath();
    ctx.roundRect(W / 2 - 42, blockStartY + lines.length * lineH + 14, 84, 6, 3);
    ctx.fill();
    ctx.restore();

    // Animated bottom spectrum visualizer
    const bars = 28;
    const barGap = 8;
    const totalW = W - 96;
    const barW = (totalW - barGap * (bars - 1)) / bars;
    const baseY = H - 115;

    for (let i = 0; i < bars; i++) {
      const sample = freqData[Math.floor((i / bars) * freqData.length)] || 0;
      const norm = sample / 255;
      const barH = Math.max(10, norm * 105);
      const x = 48 + i * (barW + barGap);
      ctx.fillStyle = norm > 0.35 ? activeTheme.accent : 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.roundRect(x, baseY - barH / 2, barW, barH, barW / 2);
      ctx.fill();
    }
  };

  const runPlaybackOrExport = async (recordVideo: boolean) => {
    if (!speech.audioUrl || !canvasRef.current) return;
    setError(null);
    if (recordVideo) {
      if (downloadUrl) {
        URL.revokeObjectURL(downloadUrl);
        setDownloadUrl(null);
      }
      setIsExporting(true);
    } else {
      setIsPreviewing(true);
    }
    setProgress(0);

    let audioCtx: AudioContext | null = null;
    try {
      audioCtx = new AudioContext();
      if (audioCtx.state === 'suspended') await audioCtx.resume();

      const res = await fetch(speech.audioUrl);
      const ab = await res.arrayBuffer();
      const voiceBuf = await audioCtx.decodeAudioData(ab);

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      const freqData = new Uint8Array(analyser.frequencyBinCount);

      const dest = audioCtx.createMediaStreamDestination();
      const voiceSrc = audioCtx.createBufferSource();
      voiceSrc.buffer = voiceBuf;
      voiceSrc.connect(analyser);
      analyser.connect(audioCtx.destination);
      if (recordVideo) analyser.connect(dest);

      let bgSrc: AudioBufferSourceNode | null = null;
      if (bgTrack !== 'none' && bgVolume > 0) {
        const bgBuf = await renderBackgroundTrackBuffer(bgTrack, voiceBuf.duration + 0.3, voiceBuf.sampleRate);
        if (bgBuf) {
          bgSrc = audioCtx.createBufferSource();
          bgSrc.buffer = bgBuf;
          const bgGain = audioCtx.createGain();
          bgGain.gain.setValueAtTime(bgVolume, audioCtx.currentTime);
          bgSrc.connect(bgGain);
          bgGain.connect(analyser);
        }
      }

      let recorder: MediaRecorder | null = null;
      const chunks: Blob[] = [];

      if (recordVideo) {
        const canvasStream = canvasRef.current.captureStream(30);
        const combined = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...dest.stream.getAudioTracks(),
        ]);
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : 'video/webm';
        recorder = new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 2_500_000 });
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
      }

      const startTime = audioCtx.currentTime;
      if (recorder) recorder.start();
      voiceSrc.start(startTime);
      bgSrc?.start(startTime);

      await new Promise<void>((resolve) => {
        const tick = () => {
          if (!audioCtx) return resolve();
          const elapsed = audioCtx.currentTime - startTime;
          const ratio = Math.min(1, elapsed / Math.max(0.1, voiceBuf.duration));
          analyser.getByteFrequencyData(freqData);
          drawFrame(ratio, freqData);
          setProgress(Math.round(ratio * 100));

          if (elapsed >= voiceBuf.duration) {
            resolve();
            return;
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      });

      if (recorder) {
        const videoBlob = await new Promise<Blob>((resolve) => {
          recorder!.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
          recorder!.stop();
        });
        const url = URL.createObjectURL(videoBlob);
        setDownloadUrl(url);
      }
      bgSrc?.stop();
    } catch (e: any) {
      setError(e?.message || (lang === 'ar' ? 'تعذر تصدير الفيديو في المتصفح الحالي.' : 'Video export failed on this browser.'));
    } finally {
      setIsExporting(false);
      setIsPreviewing(false);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (audioCtx) await audioCtx.close().catch(() => {});
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => !isExporting && onClose()}
    >
      <div
        className="w-full max-w-4xl bg-panel border border-line-strong rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-line bg-elevated flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-extrabold text-lg text-ink-primary">
              {lang === 'ar' ? 'تحويل التسجيل لفيديو ريلز / تيك توك (9:16)' : 'Export Vertical Reels / TikTok Video (9:16)'}
            </h2>
            <p className="text-xs font-semibold text-ink-muted mt-0.5">
              {lang === 'ar'
                ? 'فيديو عمودي مع كلام متزامن، موجة صوتية حية، وموسيقى خلفية جاهز للنشر.'
                : 'Vertical video with synced Arabic captions, live spectrum bars, and background bed.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            className="btn-tactile w-10 h-10 rounded-xl bg-well border border-line text-ink-secondary hover:text-ink-primary disabled:opacity-40 inline-flex items-center justify-center shrink-0"
          >
            <i className="fas fa-times text-sm" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 overflow-y-auto items-start">
          {/* Canvas Preview */}
          <div className="md:col-span-5 flex flex-col items-center gap-3">
            <div className="w-full max-w-[270px] aspect-[9/16] rounded-2xl overflow-hidden border-2 border-line-strong shadow-panel bg-black">
              <canvas ref={canvasRef} width={540} height={960} className="w-full h-full block" />
            </div>
            {(isExporting || isPreviewing) && (
              <div className="w-full max-w-[270px] space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-ink-secondary font-mono tabular-nums">
                  <span>{isExporting ? (lang === 'ar' ? 'جارٍ تصدير الفيديو...' : 'Recording video...') : (lang === 'ar' ? 'معاينة حية...' : 'Previewing...')}</span>
                  <span>{progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-well overflow-hidden">
                  <div className="h-full bg-signal transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="md:col-span-7 space-y-5">
            <div className="space-y-2">
              <label className="text-sm font-extrabold text-ink-primary block">
                {lang === 'ar' ? 'شكل الخلفية' : 'Visual Theme'}
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {REELS_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setThemeId(t.id)}
                    className={`btn-tactile px-4 py-3 rounded-xl border-2 text-start font-bold text-sm flex items-center gap-2.5 ${
                      themeId === t.id
                        ? 'border-signal bg-signal-soft text-ink-primary'
                        : 'border-line bg-well text-ink-secondary hover:border-line-strong'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: t.accent }} />
                    <span>{lang === 'ar' ? t.labelAr : t.labelEn}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-extrabold text-ink-primary block">
                {lang === 'ar' ? 'اسم القناة / البراند أعلى الفيديو' : 'Channel / Brand Title'}
              </label>
              <input
                type="text"
                value={brandLabel}
                onChange={(e) => setBrandLabel(e.target.value)}
                dir="rtl"
                className="w-full px-4 py-2.5 rounded-xl bg-well border border-line-strong text-sm font-bold text-ink-primary focus:border-signal focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-extrabold text-ink-primary block">
                  {lang === 'ar' ? 'الموسيقى الخلفية' : 'Background Music'}
                </label>
                <select
                  value={bgTrack}
                  onChange={(e) => setBgTrack(e.target.value as BackgroundTrackId)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-well border border-line-strong text-sm font-bold text-ink-primary focus:border-signal focus:outline-none"
                >
                  {BACKGROUND_TRACKS.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {lang === 'ar' ? tr.labelAr : tr.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-sm font-extrabold text-ink-primary">
                  <span>{lang === 'ar' ? 'مستوى الموسيقى' : 'Music Level'}</span>
                  <span className="font-mono text-xs text-signal tabular-nums">{Math.round(bgVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="0.45"
                  step="0.02"
                  value={bgVolume}
                  onChange={(e) => setBgVolume(parseFloat(e.target.value))}
                  className="studio-slider w-full mt-3"
                />
              </div>
            </div>

            {error && (
              <div className="px-4 py-3 rounded-xl bg-signal-soft border border-signal text-sm font-bold text-ink-primary">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isExporting || isPreviewing}
                onClick={() => runPlaybackOrExport(false)}
                className="btn-tactile h-12 px-5 rounded-xl bg-well border-2 border-line-strong text-ink-primary hover:bg-elevated disabled:opacity-40 text-sm font-extrabold inline-flex items-center gap-2"
              >
                <i className="fas fa-play text-xs" />
                <span>{lang === 'ar' ? 'معاينة الفيديو' : 'Preview'}</span>
              </button>

              <button
                type="button"
                disabled={isExporting || isPreviewing}
                onClick={() => runPlaybackOrExport(true)}
                className="btn-tactile flex-1 h-12 px-6 rounded-xl bg-signal text-signal-ink hover:bg-signal-hover disabled:opacity-40 shadow-cta text-sm font-extrabold inline-flex items-center justify-center gap-2.5"
              >
                <i className={`fas ${isExporting ? 'fa-circle-notch fa-spin' : 'fa-video'} text-sm`} />
                <span>
                  {isExporting
                    ? (lang === 'ar' ? 'جارٍ التسجيل والتصدير...' : 'Exporting...')
                    : (lang === 'ar' ? 'توليد وتجهيز الفيديو (WebM)' : 'Render Video (WebM)')}
                </span>
              </button>
            </div>

            {downloadUrl && (
              <a
                href={downloadUrl}
                download={`MasriStudio_Reel_${speech.actor.name}.webm`}
                className="btn-tactile w-full h-12 rounded-xl bg-ink-primary text-canvas hover:opacity-90 text-sm font-extrabold inline-flex items-center justify-center gap-2.5"
              >
                <i className="fas fa-download text-sm" />
                <span>{lang === 'ar' ? 'تحميل فيديو الريلز الآن' : 'Download Reels Video'}</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
