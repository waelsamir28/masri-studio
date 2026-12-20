import { VoicePreset, VoiceActor, DialectId, DialogueTurn, PronunciationRule } from "../types";

// Helper: Apply custom brand pronunciation dictionary rules to script text
export const applyPronunciationDictionary = (
  text: string,
  rules: PronunciationRule[]
): string => {
  if (!rules || rules.length === 0) return text;
  let result = text;
  for (const rule of rules) {
    const word = rule.word.trim();
    const pron = rule.pronunciation.trim();
    if (!word || !pron) continue;
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    result = result.replace(regex, pron);
  }
  return result;
};

// Helper: Convert base64 audio string into Blob & Object URL
const base64AudioToBlobResult = (base64: string, mimeType: string = 'audio/wav'): { blob: Blob; url: string } => {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return { blob, url: URL.createObjectURL(blob) };
};

// Helper to convert PCM to WAV (kept for client-side audio utilities)
export const pcmToWav = (pcmData: Uint8Array, sampleRate: number = 24000): Blob => {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmData.length;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);
  const bytes = new Uint8Array(buffer, 44);
  bytes.set(pcmData);
  return new Blob([buffer], { type: 'audio/wav' });
};

const writeString = (view: DataView, offset: number, string: string) => {
  for (let i = 0; i < string.length; i++) view.setUint8(offset + i, string.charCodeAt(i));
};

/**
 * Generates a creative text script based on a topic and selected dialect via server API
 */
export const generateTextScript = async (
  topic: string,
  length: 'SHORT' | 'MEDIUM' | 'LONG',
  lang: 'en' | 'ar',
  dialect: DialectId = 'cairo'
): Promise<string> => {
  const response = await fetch('/api/gemini/generate-script', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, length, lang, dialect }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'Failed to generate text script');
  }

  return (data.text || '').trim();
};

/**
 * Enhances existing text to match a specific character persona and dialect via server API
 */
export const enhanceScriptWithActor = async (
  currentText: string,
  actor: VoiceActor,
  lang: 'en' | 'ar',
  dialect: DialectId = 'cairo'
): Promise<string> => {
  try {
    const response = await fetch('/api/gemini/enhance-script', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentText, actor, lang, dialect }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.warn("Enhancement skipped due to server error:", data.error);
      return currentText;
    }

    return (data.text || currentText).trim();
  } catch (error) {
    console.warn("Enhancement skipped due to network error:", error);
    return currentText;
  }
};

/**
 * Applies smart Arabic diacritics (تشكيل ذكي) to clarify difficult words for TTS
 */
export const applySmartTashkeel = async (
  text: string,
  dialect: DialectId = 'cairo'
): Promise<string> => {
  const response = await fetch('/api/gemini/tashkeel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, dialect }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Failed to apply diacritics');
  }

  return (data.text || text).trim();
};

/**
 * Generates speech audio via server API with explicit dialect control and returns Blob + Object URL
 */
export const generateSpeechWithBlob = async (
  text: string,
  actor: VoiceActor,
  preset: VoicePreset | null,
  customTone: string,
  dialect: DialectId = 'cairo'
): Promise<{ blob: Blob; url: string }> => {
  const response = await fetch('/api/gemini/generate-speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, actor, preset, customTone, dialect }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'Audio generation failed on server');
  }

  if (!data.audioBase64) {
    throw new Error('Audio generation failed: No audio data returned from server.');
  }

  return base64AudioToBlobResult(data.audioBase64, data.mimeType || 'audio/wav');
};

/**
 * Generates speech audio and returns only a playable Object URL (convenience wrapper)
 */
export const generateSpeech = async (
  text: string,
  actor: VoiceActor,
  preset: VoicePreset | null,
  customTone: string,
  dialect: DialectId = 'cairo'
): Promise<string> => {
  const result = await generateSpeechWithBlob(text, actor, preset, customTone, dialect);
  return result.url;
};

/**
 * Generates a dual-speaker dialogue WAV audio via server API
 */
export const generateDialogueSpeech = async (
  turns: DialogueTurn[],
  actorA: VoiceActor,
  actorB: VoiceActor,
  dialectA: DialectId,
  dialectB: DialectId,
  toneA: string,
  toneB: string
): Promise<{ blob: Blob; url: string }> => {
  const response = await fetch('/api/gemini/generate-dialogue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ turns, actorA, actorB, dialectA, dialectB, toneA, toneB }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'Dialogue generation failed on server');
  }

  if (!data.audioBase64) {
    throw new Error('Dialogue generation failed: No audio data returned.');
  }

  return base64AudioToBlobResult(data.audioBase64, data.mimeType || 'audio/wav');
};

/**
 * Transcribes a recorded microphone audio Blob into colloquial Egyptian Arabic script via server API
 */
export const transcribeAudioBlob = async (
  audioBlob: Blob,
  dialect: DialectId = 'cairo'
): Promise<string> => {
  const arrayBuffer = await audioBlob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const audioBase64 = btoa(binary);

  const response = await fetch('/api/gemini/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64,
      mimeType: audioBlob.type || 'audio/webm',
      dialect,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Transcription failed');
  }

  return (data.text || '').trim();
};

/**
 * Generates a full structured dual-speaker dialogue scene via server API
 */
export const generateDialogueScript = async (
  topic: string,
  length: 'SHORT' | 'MEDIUM' | 'LONG',
  actorAName: string,
  actorBName: string,
  dialectA: DialectId,
  dialectB: DialectId
): Promise<{ turns: DialogueTurn[]; bgTrack: string }> => {
  const response = await fetch('/api/gemini/generate-dialogue-script', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, length, actorAName, actorBName, dialectA, dialectB }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Failed to generate dialogue scene');
  }

  return {
    turns: Array.isArray(data.turns) ? data.turns : [],
    bgTrack: data.bgTrack || 'podcast_warm',
  };
};

/**
 * Generates multi-speaker (2 to 4 actors) audio drama WAV via server API
 */
export const generateMultiSpeakerSpeech = async (
  turns: DialogueTurn[],
  speakers: Array<{ key: string; actor: VoiceActor; dialect: DialectId; tone: string }>
): Promise<{ blob: Blob; url: string }> => {
  const response = await fetch('/api/gemini/generate-dialogue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ turns, speakers }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Multi-speaker generation failed');
  }
  if (!data.audioBase64) {
    throw new Error('No audio returned for drama scene.');
  }
  return base64AudioToBlobResult(data.audioBase64, data.mimeType || 'audio/wav');
};

/**
 * Rewrites script to fit an exact target duration (15s / 30s / 60s)
 */
export const fitScriptToDuration = async (
  text: string,
  targetSeconds: 15 | 30 | 60,
  dialect: DialectId = 'cairo'
): Promise<string> => {
  const response = await fetch('/api/gemini/fit-duration', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, targetSeconds, dialect }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Failed to fit duration');
  }
  return (data.text || text).trim();
};

/**
 * Generates Egyptian Arabic hook title, social caption, and hashtags for Reels/TikTok/Shorts
 */
export const generateSocialCaption = async (
  text: string,
  dialect: DialectId = 'cairo'
): Promise<{ title: string; caption: string; hashtags: string[] }> => {
  const response = await fetch('/api/gemini/social-caption', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, dialect }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Failed to generate caption');
  }
  return {
    title: data.title || '',
    caption: data.caption || '',
    hashtags: Array.isArray(data.hashtags) ? data.hashtags : [],
  };
};
