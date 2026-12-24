import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import type { GenerateContentResponse } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '20mb' }));

// Shared server-side Gemini client utility
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

// Dedicated v1beta Gemini client for TTS / audio (interactions API with speech_metadata & speech_config)
let cachedAudioClient: GoogleGenAI | null = null;
const getAudioGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedAudioClient) {
    cachedAudioClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAudioClient;
};

// Track models that have hit daily quota limits to avoid repeating failed attempts
const exhaustedModels = new Set<string>();

// In-memory cache for synthesized audio (especially preview phrases)
const audioCache = new Map<string, { audioBase64: string; mimeType: string }>();

// Server-side dialect definitions mapped cleanly to BCP-47 language codes & isolated style metadata
const DIALECT_CONFIG: Record<string, { languageCode: string; label: string; styleNote: string; scriptRule: string }> = {
  cairo: {
    languageCode: 'ar-EG',
    label: 'Colloquial Cairo Egyptian Arabic (العامية المصرية القاهرية)',
    styleNote: "Native Egyptian Arabic (ar-EG, colloquial Cairo Ammiya dialect, NOT Modern Standard Fusha, NOT English). Hard Egyptian 'G' for ج.",
    scriptRule: 'Use ONLY everyday spoken Cairo Egyptian Arabic (العامية المصرية القاهرية: دلوقتي، عشان، إزاي، ليه، ده/دي/دول، اللي، بتاع، مفيش، أوي، هـ، يلا). NEVER use Fusha (الآن، سوف، لماذا، الذي، مرحباً بكم).',
  },
  saidi: {
    languageCode: 'ar-EG',
    label: 'Upper Egyptian Saidi Arabic (اللهجة الصعيدية)',
    styleNote: "Native Upper Egyptian Saidi Arabic accent (ar-EG, southern Egypt). Authentic Saidi intonation, deep warm cadence, hard 'G' where typical in Saidi speech. NOT Modern Standard Fusha, NOT English.",
    scriptRule: 'Use authentic Upper Egyptian Saidi Arabic (اللهجة الصعيدية الدارجة: دلوجت/دلوقت، إكده، عاد، يا واد/يا أبوي، زين، همل، واصل، أني، منيحش) naturally and clearly.',
  },
  alex: {
    languageCode: 'ar-EG',
    label: 'Alexandrian Egyptian Arabic (اللهجة الإسكندرانية)',
    styleNote: "Native Alexandrian Egyptian Arabic accent (ar-EG, coastal Alexandria Egypt). Natural playful Alexandrian melody and relaxed pronunciation. Hard Egyptian 'G' for ج. NOT Fusha, NOT English.",
    scriptRule: 'Use authentic Alexandrian Egyptian Arabic (اللهجة الإسكندرانية: أيوه يا جدع، إيه الحلاوة دي، مش شايفك يعني، مشروع، يا اسطى، أوي) with coastal Egyptian warmth.',
  },
  fallahi: {
    languageCode: 'ar-EG',
    label: 'Nile Delta Rural Egyptian Arabic (اللهجة الفلاحي / الدلتا)',
    styleNote: "Native Nile Delta Egyptian Arabic accent (ar-EG, rural Egypt). Warm, friendly, hospitable Delta rhythm and vowel melody. NOT Modern Standard Fusha, NOT English.",
    scriptRule: 'Use authentic warm rural Nile Delta Egyptian Arabic (اللهجة الفلاحي اللطيفة: يا أخويا، يا ستي، والنبي، حلو قوي، عيني عليك) keeping it clear and endearing.',
  },
  gulf: {
    languageCode: 'ar-SA',
    label: 'Gulf / Saudi Arabic (اللهجة الخليجية)',
    styleNote: "Native Gulf Arabic accent (ar-SA, conversational Saudi/Gulf dialect). Authentic Gulf rhythm and pronunciation. NOT Egyptian, NOT English.",
    scriptRule: 'Use authentic everyday Gulf Arabic (اللهجة الخليجية الدارجة: الحين، وش، عشان، واجد/مرة، زين، هلا والله، تبي، كيفك). NEVER use Egyptian or stiff Fusha.',
  },
  levantine: {
    languageCode: 'ar-LB',
    label: 'Levantine Arabic (اللهجة الشامية)',
    styleNote: "Native Levantine Arabic accent (ar-LB, conversational Lebanese/Syrian dialect). Soft musical Levantine intonation. NOT Egyptian, NOT English.",
    scriptRule: 'Use authentic everyday Levantine Arabic (اللهجة الشامية الدارجة: هلق، شو، كيفك، كرمال، كتير، منيح، بدي، يلا). NEVER use Egyptian or stiff Fusha.',
  },
  fusha: {
    languageCode: 'ar-001',
    label: 'Modern Standard Arabic (العربية الفصحى)',
    styleNote: "Native Modern Standard Arabic (ar-001, crisp eloquent Classical/Broadcast Fusha pronunciation). Clear articulation and balanced pacing. NOT English.",
    scriptRule: 'Write in crisp, eloquent, natural Modern Standard Arabic (العربية الفصحى المعاصرة السليمة المناسبة للبرامج والإعلانات الرسمية).',
  },
};

const getDialectConfig = (dialect?: string) => DIALECT_CONFIG[dialect || 'cairo'] || DIALECT_CONFIG.cairo;

// Retry helper with exponential backoff (skips retrying if quota is exhausted for the day)
const retryWithBackoff = async <T>(fn: () => Promise<T>, retries = 2, delay = 1000): Promise<T> => {
  try {
    return await fn();
  } catch (error: any) {
    const msg = error?.message || error?.toString() || JSON.stringify(error);
    const isDailyLimit = msg.includes('per day limit exceeded') || msg.includes('retryDelay') || msg.includes('requests per day');
    if (isDailyLimit) {
      // Do not wait or retry on daily exhaustion — fail fast so fallback model can be used immediately
      throw error;
    }

    const isRateLimit = msg.includes('429') || msg.includes('quota') || msg.includes('RESOURCE_EXHAUSTED');
    const isServerOverload = msg.includes('503') || msg.includes('overloaded');

    if (retries > 0 && (isRateLimit || isServerOverload)) {
      await new Promise(resolve => setTimeout(resolve, delay));
      return retryWithBackoff(fn, retries - 1, delay * 2);
    }
    throw error;
  }
};

const formatErrorMessage = (error: any): string => {
  const msg = error?.message || error?.toString() || 'Unknown error';
  if (msg.includes('429') || msg.includes('quota') || msg.includes('RESOURCE_EXHAUSTED')) {
    return '⚠️ Usage Limit Exceeded (429). Please wait a minute or check your API plan.';
  }
  if (msg.includes('500') || msg.includes('503') || msg.includes('internal') || msg.includes('overloaded')) {
    return '⚠️ AI Service Busy. Please try again.';
  }
  return `AI Error: ${msg.substring(0, 70)}`;
};

// Helper: Wrap raw PCM into WAV format if not already WAV
const pcmToWavBuffer = (pcmData: Buffer, sampleRate: number = 24000): Buffer => {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmData.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmData]);
};

// --- API ROUTES ---

// Health Check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', serverTime: new Date().toISOString() });
});

// Generate Text Script
app.post('/api/gemini/generate-script', async (req: Request, res: Response) => {
  try {
    const { topic, length, dialect } = req.body;
    if (!topic || typeof topic !== 'string') {
      return res.status(400).json({ error: 'Topic is required.' });
    }

    const ai = getGeminiClient();
    const dialectCfg = getDialectConfig(dialect);

    const lengthInstruction = {
      SHORT: '1-2 sentences, catchy and punchy.',
      MEDIUM: '2-4 sentences, engaging flow.',
      LONG: 'A full detailed monologue or story.',
    }[length as 'SHORT' | 'MEDIUM' | 'LONG'] || '2-4 sentences, engaging flow.';

    const prompt = `
      Act as a professional Arabic Creative Voice-Over Copywriter.
      Write a script EXCLUSIVELY in ${dialectCfg.label} about: "${topic}".
      Length: ${lengthInstruction}

      STRICT DIALECT RULES:
      - ${dialectCfg.scriptRule}
      - Insert natural spoken pauses using "..." and commas.
      - Add brief emotion markers in parentheses like (ضحكة) or (تنهيدة) when appropriate.
      - Use expressive punctuation (! ؟ -).
      - Return ONLY the script text with no intro or explanation.
    `;

    const response = await retryWithBackoff<GenerateContentResponse>(() =>
      ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [{ parts: [{ text: prompt }] }],
      })
    );

    const text = response.text || response.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return res.json({ text: text.trim() });
  } catch (error: any) {
    console.error('Error in /api/gemini/generate-script:', error);
    return res.status(500).json({ error: formatErrorMessage(error) });
  }
});

// Streaming Text Script
app.post('/api/gemini/generate-script-stream', async (req: Request, res: Response) => {
  try {
    const { topic, length, dialect } = req.body;
    if (!topic || typeof topic !== 'string') {
      return res.status(400).json({ error: 'Topic is required.' });
    }

    const ai = getGeminiClient();
    const dialectCfg = getDialectConfig(dialect);

    const lengthInstruction = {
      SHORT: '1-2 sentences, catchy and punchy.',
      MEDIUM: '2-4 sentences, engaging flow.',
      LONG: 'A full detailed monologue or story.',
    }[length as 'SHORT' | 'MEDIUM' | 'LONG'] || '2-4 sentences, engaging flow.';

    const prompt = `
      Act as a professional Arabic Creative Voice-Over Copywriter.
      Write a script EXCLUSIVELY in ${dialectCfg.label} about: "${topic}".
      Length: ${lengthInstruction}

      STRICT DIALECT RULES:
      - ${dialectCfg.scriptRule}
      - Insert natural spoken pauses using "..." and commas.
      - Add brief emotion markers in parentheses like (ضحكة) or (تنهيدة) when appropriate.
      - Use expressive punctuation (! ؟ -).
      - Return ONLY the script text with no intro or explanation.
    `;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const stream = await ai.models.generateContentStream({
      model: 'gemini-3.8-flash',
      contents: [{ parts: [{ text: prompt }] }],
    });

    for await (const chunk of stream) {
      const chunkText = chunk.text || chunk.candidates?.[0]?.content?.parts?.[0]?.text;
      if (chunkText) {
        res.write(`data: ${JSON.stringify({ text: chunkText })}\n\n`);
      }
    }

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (error: any) {
    console.error('Error in /api/gemini/generate-script-stream:', error);
    if (!res.headersSent) {
      return res.status(500).json({ error: formatErrorMessage(error) });
    }
    res.write(`data: ${JSON.stringify({ error: formatErrorMessage(error) })}\n\n`);
    res.end();
  }
});

// Enhance Script With Character Actor
app.post('/api/gemini/enhance-script', async (req: Request, res: Response) => {
  try {
    const { currentText, actor, dialect } = req.body;
    if (!currentText || !actor) {
      return res.status(400).json({ error: 'currentText and actor are required.' });
    }

    const ai = getGeminiClient();
    const dialectCfg = getDialectConfig(dialect);

    const prompt = `
      Rewrite and ENHANCE the following text for a cinematic voice-over performance in ${dialectCfg.label}.
      Target Character: ${actor.name} (${actor.description})
      
      Original Text: "${currentText}"
      
      INSTRUCTIONS FOR ENHANCEMENT:
      1. DIALECT CONVERSION: ${dialectCfg.scriptRule} Keep the exact original meaning intact.
      2. PUNCTUATION: Add "..." for natural dramatic pauses, "," for breathing, and "-" for sudden shifts.
      3. EMOTION: Insert brief emotional cues between parentheses like (ضحكة خفيفة), (تنهيدة), (بصوت واثق), (بهمس) where it improves the performance.
      4. STYLE: Use "!" for excitement and "؟" for curiosity.
      5. CHARACTER: Make the vocabulary and attitude match ${actor.nameAr || actor.name}'s personality perfectly.
      
      Return ONLY the enhanced script text. Do not add explanations.
    `;

    const response = await retryWithBackoff<GenerateContentResponse>(() =>
      ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [{ parts: [{ text: prompt }] }],
      })
    );

    const text = response.text || response.candidates?.[0]?.content?.parts?.[0]?.text;
    return res.json({ text: (text ? text.trim() : currentText) });
  } catch (error: any) {
    console.warn('Enhancement failed:', error);
    // Return original text on enhancement failure to avoid disrupting user flow
    return res.json({ text: req.body.currentText || '' });
  }
});

// Convert Arabic emotional parenthetical cues into Gemini 3.8 native vocal bursts + extracted style notes
const convertArabicVocalCues = (input: string): { text: string; extraStyles: string[] } => {
  let text = input;
  const extraStyles: string[] = [];

  // Native vocal bursts supported by Gemini 3.8 TTS
  const burstMap: Array<{ pattern: RegExp; burst: string }> = [
    { pattern: /\(\s*(?:ضحكة(?:\s+خفيفة|\s+عالية|\s+شريرة)?|ضحك|يضحك|بتضحك)\s*\)/g, burst: '<laugh>' },
    { pattern: /\(\s*(?:تنهيدة|يتنهد|بتتنهد|نفس\s+عميق|نفس)\s*\)/g, burst: '<breath>' },
    { pattern: /\(\s*(?:شهقة|يشهق|بتشهق|مفاجأة\s+بشهقة)\s*\)/g, burst: '<gasp>' },
    { pattern: /\(\s*(?:كحة|سعال|يكح|بتكح)\s*\)/g, burst: '<cough>' },
    { pattern: /\(\s*(?:تثاؤب|يتثاءب|بتتثاءب)\s*\)/g, burst: '<yawn>' },
  ];

  for (const { pattern, burst } of burstMap) {
    text = text.replace(pattern, ` ${burst} `);
  }

  // Extract remaining parenthetical Arabic acting directions so they guide style without being read aloud
  const directionMap: Array<{ pattern: RegExp; style: string }> = [
    { pattern: /همس|بهمس|يهمس|بتهمس/, style: 'softly whispering' },
    { pattern: /حماس|طاقة|متحمس/, style: 'high energy and excitement' },
    { pattern: /تشويق|إثارة|غموض/, style: 'suspenseful and intriguing' },
    { pattern: /واثق|قوية|ثقة/, style: 'confident and commanding' },
    { pattern: /بسرعة|سريع/, style: 'fast paced' },
    { pattern: /ببطء|بطء|تأكيد/, style: 'slow and deliberate' },
    { pattern: /تعجب|مفاجأة/, style: 'surprised and amazed' },
    { pattern: /استفهام|تساؤل/, style: 'curious and questioning' },
    { pattern: /منادي|صوت عالي/, style: 'loud calling projection' },
    { pattern: /رسمي|إخباري/, style: 'formal broadcast anchor' },
    { pattern: /خوف|توتر|مرعوب/, style: 'anxious and fearful' },
    { pattern: /غضب|زعيق|غاضب/, style: 'angry and intense' },
    { pattern: /حزين|بكاء/, style: 'emotional and sad' },
  ];

  text = text.replace(/\(([^)]{1,60})\)/g, (_full, inner: string) => {
    const clean = inner.trim();
    for (const d of directionMap) {
      if (d.pattern.test(clean)) {
        if (!extraStyles.includes(d.style)) extraStyles.push(d.style);
      }
    }
    return ' ';
  });

  // Normalize extra spaces
  text = text.replace(/\s{2,}/g, ' ').trim();
  return { text, extraStyles };
};

// Strip RIFF/WAVE header to get raw PCM bytes (for concatenating multiple WAV clips cleanly)
const extractRawPcm = (wavOrPcm: Buffer): { pcm: Buffer; sampleRate: number } => {
  if (
    wavOrPcm.length >= 44 &&
    wavOrPcm.subarray(0, 4).toString('ascii') === 'RIFF' &&
    wavOrPcm.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    const sampleRate = wavOrPcm.readUInt32LE(24) || 24000;
    // Locate 'data' chunk safely
    let offset = 12;
    while (offset + 8 <= wavOrPcm.length) {
      const chunkId = wavOrPcm.subarray(offset, offset + 4).toString('ascii');
      const chunkSize = wavOrPcm.readUInt32LE(offset + 4);
      if (chunkId === 'data') {
        const start = offset + 8;
        const end = Math.min(start + chunkSize, wavOrPcm.length);
        return { pcm: wavOrPcm.subarray(start, end), sampleRate };
      }
      offset += 8 + chunkSize;
    }
    return { pcm: wavOrPcm.subarray(44), sampleRate };
  }
  return { pcm: wavOrPcm, sampleRate: 24000 };
};

// Smart Egyptian Diacritics (Tashkeel) Endpoint
app.post('/api/gemini/tashkeel', async (req: Request, res: Response) => {
  try {
    const { text, dialect } = req.body;
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text is required.' });
    }

    const ai = getGeminiClient();
    const dialectCfg = getDialectConfig(dialect);

    const prompt = `
      You are an expert Arabic linguist and voice-over director specializing in ${dialectCfg.label}.
      Add helpful, accurate diacritics (تشكيل خفيف وذكي) ONLY where it guarantees exact natural pronunciation for TTS — especially tricky words, ambiguous verbs, doubled letters (shadda), brand/proper names (e.g., الجَمَّال, حَاضِر, قَدِّمْ), and colloquial words that TTS might otherwise misread as Fusha.

      STRICT RULES:
      - Keep EVERY word in the original dialect exactly as written (do NOT rewrite into Fusha and do NOT change vocabulary).
      - Preserve all punctuation, "...", line breaks, and parenthetical cues like (ضحكة) or (تنهيدة) EXACTLY as they are.
      - Do NOT over-tashkeel simple unambiguous words awkwardly — focus on clear, natural spoken Egyptian/Arabic TTS clarity.
      - Return ONLY the diacritized text with zero intro, quotes, or explanation.

      Text:
      ${text.trim()}
    `;

    const response = await retryWithBackoff<GenerateContentResponse>(() =>
      ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [{ parts: [{ text: prompt }] }],
      })
    );

    const output = (response.text || response.candidates?.[0]?.content?.parts?.[0]?.text || text).trim();
    return res.json({ text: output });
  } catch (error: any) {
    console.error('Error in /api/gemini/tashkeel:', error);
    return res.status(500).json({ error: formatErrorMessage(error) });
  }
});

// Transcribe Microphone Audio into Colloquial Egyptian Arabic Script
app.post('/api/gemini/transcribe', async (req: Request, res: Response) => {
  try {
    const { audioBase64, mimeType, dialect } = req.body;
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ error: 'audioBase64 is required.' });
    }

    const audioAi = getAudioGeminiClient();
    const dialectCfg = getDialectConfig(dialect);
    const safeMime = typeof mimeType === 'string' && mimeType.startsWith('audio/') ? mimeType : 'audio/webm';

    const prompt = `Transcribe this spoken audio accurately in ${dialectCfg.label}. Keep natural colloquial Arabic spelling and punctuation. Return ONLY the transcribed text with zero intro or notes.`;

    let text = '';
    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio' as const,
            data: audioBase64,
            mime_type: safeMime,
          },
          {
            type: 'text' as const,
            text: prompt,
          },
        ],
        store: false,
      });
      text = (interaction?.output_text || '').trim();
    } catch (primaryErr: any) {
      console.warn('gemini-3.5-transcribe fallback to gemini-3.8-flash:', (primaryErr?.message || '').substring(0, 120));
      const ai = getGeminiClient();
      const response = await retryWithBackoff<GenerateContentResponse>(() =>
        ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: [
            {
              parts: [
                { inlineData: { data: audioBase64, mimeType: safeMime } },
                { text: prompt },
              ],
            },
          ],
        })
      );
      text = (response.text || response.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    }

    return res.json({ text });
  } catch (error: any) {
    console.error('Error in /api/gemini/transcribe:', error);
    return res.status(500).json({ error: formatErrorMessage(error) });
  }
});

// Generate Full Multi-Turn Dialogue Scene (for Dual-Speaker Dialogue Mode)
app.post('/api/gemini/generate-dialogue-script', async (req: Request, res: Response) => {
  try {
    const { topic, length, actorAName, actorBName, dialectA, dialectB } = req.body;
    if (!topic || typeof topic !== 'string') {
      return res.status(400).json({ error: 'Topic is required.' });
    }

    const ai = getGeminiClient();
    const cfgA = getDialectConfig(dialectA || 'cairo');
    const cfgB = getDialectConfig(dialectB || 'cairo');
    const turnCount = length === 'SHORT' ? '4 lines' : length === 'LONG' ? '8 lines' : '6 lines';

    const prompt = `
      Write a natural, lively voice-over dialogue scene between TWO speakers about: "${topic}".
      Total length: ${turnCount} alternating naturally between speaker "A" and speaker "B".
      - Speaker A (${actorAName || 'Host'}): speaks strictly in ${cfgA.label}. ${cfgA.scriptRule}
      - Speaker B (${actorBName || 'Guest'}): speaks strictly in ${cfgB.label}. ${cfgB.scriptRule}
      - Sprinkle brief natural Arabic cues like (ضحكة) or (تنهيدة) and pauses "..." where it sounds authentic.
      - Pick the best background music mood ID from: "none", "ad_upbeat", "drama_pad", "comedy_pluck", "podcast_warm", "oriental_oud".

      Return STRICT valid JSON ONLY (no markdown fences, no commentary) matching:
      {
        "bgTrack": "podcast_warm",
        "turns": [
          { "speaker": "A", "text": "..." },
          { "speaker": "B", "text": "..." }
        ]
      }
    `;

    const response = await retryWithBackoff<GenerateContentResponse>(() =>
      ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [{ parts: [{ text: prompt }] }],
        config: { responseMimeType: 'application/json' },
      })
    );

    const raw = (response.text || response.candidates?.[0]?.content?.parts?.[0]?.text || '{}').trim();
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    let parsed: any = {};
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new Error('AI returned invalid dialogue format. Please try again.');
    }

    const turns = Array.isArray(parsed.turns)
      ? parsed.turns
          .filter((t: any) => t && (t.speaker === 'A' || t.speaker === 'B') && String(t.text || '').trim())
          .map((t: any, i: number) => ({
            id: `gen_${Date.now()}_${i}`,
            speaker: t.speaker as 'A' | 'B',
            text: String(t.text).trim(),
          }))
      : [];

    const allowedTracks = ['none', 'ad_upbeat', 'drama_pad', 'comedy_pluck', 'podcast_warm', 'oriental_oud'];
    const bgTrack = allowedTracks.includes(parsed.bgTrack) ? parsed.bgTrack : 'podcast_warm';

    return res.json({ turns, bgTrack });
  } catch (error: any) {
    console.error('Error in /api/gemini/generate-dialogue-script:', error);
    return res.status(500).json({ error: formatErrorMessage(error) });
  }
});

// Fit Script to Exact Target Duration (15s / 30s / 60s)
app.post('/api/gemini/fit-duration', async (req: Request, res: Response) => {
  try {
    const { text, targetSeconds, dialect } = req.body;
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text is required.' });
    }
    const sec = Number(targetSeconds) || 30;
    const targetWords = Math.round(sec * 2.25); // natural Egyptian Arabic VO pace
    const ai = getGeminiClient();
    const dialectCfg = getDialectConfig(dialect);

    const prompt = `
      Rewrite the following voice-over script in ${dialectCfg.label} so that when spoken aloud naturally, it takes APPROXIMATELY ${sec} seconds (around ${targetWords} words, +/- 4 words).
      - ${dialectCfg.scriptRule}
      - Keep the exact core message, persuasive hook, and call-to-action intact.
      - Keep pauses "..." and brief Arabic cues like (ضحكة) if natural.
      - Return ONLY the rewritten script text with zero intro or explanation.

      Script:
      ${text.trim()}
    `;

    const response = await retryWithBackoff<GenerateContentResponse>(() =>
      ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [{ parts: [{ text: prompt }] }],
      })
    );
    const out = (response.text || response.candidates?.[0]?.content?.parts?.[0]?.text || text).trim();
    return res.json({ text: out });
  } catch (error: any) {
    console.error('Error in /api/gemini/fit-duration:', error);
    return res.status(500).json({ error: formatErrorMessage(error) });
  }
});

// Generate Social Media Title, Caption & Egyptian Hashtags from Script
app.post('/api/gemini/social-caption', async (req: Request, res: Response) => {
  try {
    const { text, dialect } = req.body;
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text is required.' });
    }
    const ai = getGeminiClient();
    const dialectCfg = getDialectConfig(dialect);

    const prompt = `
      Act as a top Egyptian social media strategist for Reels, TikTok, and YouTube Shorts.
      Based on this voice-over script, write:
      1. A short punchy hook title (max 8 words) in ${dialectCfg.label}.
      2. A short engaging caption (2-3 lines) encouraging comments/shares in ${dialectCfg.label}.
      3. 8 relevant hashtags (mix of Arabic Egyptian and popular tags).

      Return STRICT valid JSON ONLY (no markdown fences) matching:
      {
        "title": "...",
        "caption": "...",
        "hashtags": ["#...", "#..."]
      }

      Script:
      ${text.trim()}
    `;

    const response = await retryWithBackoff<GenerateContentResponse>(() =>
      ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: [{ parts: [{ text: prompt }] }],
        config: { responseMimeType: 'application/json' },
      })
    );

    const raw = (response.text || response.candidates?.[0]?.content?.parts?.[0]?.text || '{}').trim();
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    const parsed = JSON.parse(cleaned);
    return res.json({
      title: String(parsed.title || '').trim(),
      caption: String(parsed.caption || '').trim(),
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.map((h: any) => String(h).trim()).filter(Boolean) : [],
    });
  } catch (error: any) {
    console.error('Error in /api/gemini/social-caption:', error);
    return res.status(500).json({ error: formatErrorMessage(error) });
  }
});

// Generate Speech Audio (TTS) — strictly separates spoken Arabic text from style/dialect metadata
app.post('/api/gemini/generate-speech', async (req: Request, res: Response) => {
  try {
    const { text, actor, preset, customTone, dialect } = req.body;
    if (!text || !actor) {
      return res.status(400).json({ error: 'text and actor are required.' });
    }

    const audioAi = getAudioGeminiClient();
    const ai = getGeminiClient();
    const geminiVoiceName = actor.geminiModel || 'Kore';
    const dialectCfg = getDialectConfig(dialect);

    // Pure spoken text with automatic vocal bursts (<laugh>, <breath>, <gasp>) — no English prose instructions!
    const rawText = String(text).trim();
    if (!rawText) {
      return res.status(400).json({ error: 'Script text cannot be empty.' });
    }
    const { text: spokenText, extraStyles } = convertArabicVocalCues(rawText);
    const finalSpokenText = spokenText || rawText;

    let styleDescription = 'Natural conversational tone';
    if (customTone && typeof customTone === 'string' && customTone.trim().length > 0) {
      styleDescription = customTone.trim();
    } else if (preset && preset.systemPrompt) {
      styleDescription = preset.systemPrompt;
    }

    // Separate style & dialect direction metadata (never read aloud)
    const cuesSuffix = extraStyles.length > 0 ? ` Performance cues: ${extraStyles.join(', ')}.` : '';
    const speechStyle = `${dialectCfg.styleNote} ${styleDescription}${cuesSuffix}`;

    const cacheKey = `dialect-v5::${dialect || 'cairo'}::${finalSpokenText}::${geminiVoiceName}::${speechStyle}`;
    const cached = audioCache.get(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const interactionModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
    let lastError: any = null;
    let base64Audio: string | null = null;

    // 1. Primary: Gemini 3.8 TTS via Interactions API with explicit speech_metadata + BCP-47 language code
    for (const model of interactionModels) {
      if (exhaustedModels.has(model)) {
        continue;
      }

      try {
        const interaction = await retryWithBackoff<any>(() =>
          audioAi.interactions.create({
            model,
            input: [
              {
                type: 'text',
                text: finalSpokenText,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: speechStyle,
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [
                {
                  language: dialectCfg.languageCode,
                  voice: geminiVoiceName,
                },
              ],
            },
            store: false,
          }),
          2,
          800
        );

        const data = interaction?.output_audio?.data;
        if (data) {
          base64Audio = data;
          break;
        }
      } catch (err: any) {
        lastError = err;
        const msg = err?.message || err?.toString() || '';
        if (msg.includes('per day limit exceeded') || msg.includes('RESOURCE_EXHAUSTED')) {
          exhaustedModels.add(model);
        }
        console.warn(`Interactions TTS with ${model} failed, trying next:`, msg.substring(0, 140));
      }
    }

    // 2. Fallback: generateContent with pure Arabic text ONLY + separate speechMetadata (never mixes English into text)
    if (!base64Audio && !exhaustedModels.has('gemini-3.1-flash-tts-preview')) {
      try {
        const fallbackCleanText = finalSpokenText.replace(/<(laugh|breath|gasp|cough|yawn)>/g, ' ').replace(/\s{2,}/g, ' ').trim();
        const response = await retryWithBackoff<GenerateContentResponse>(() =>
          ai.models.generateContent({
            model: 'gemini-3.1-flash-tts-preview',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: fallbackCleanText,
                    speechMetadata: {
                      style: speechStyle,
                    },
                  } as any,
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: geminiVoiceName },
                },
              },
            },
          }),
          2,
          800
        );

        const candidate = response.candidates?.[0];
        const contentPart = candidate?.content?.parts?.[0];
        const data = contentPart?.inlineData?.data;
        if (data) {
          base64Audio = data;
        } else if (contentPart?.text) {
          throw new Error(`Model Error: ${contentPart.text}`);
        }
      } catch (err: any) {
        lastError = err;
        const msg = err?.message || err?.toString() || '';
        if (msg.includes('per day limit exceeded') || msg.includes('RESOURCE_EXHAUSTED')) {
          exhaustedModels.add('gemini-3.1-flash-tts-preview');
        }
        console.warn('Fallback generateContent TTS failed:', msg.substring(0, 140));
      }
    }

    if (!base64Audio) {
      throw lastError || new Error('Audio generation failed: No audio data returned.');
    }

    const audioBuffer = Buffer.from(base64Audio, 'base64');
    
    // Check if the received audio already has a RIFF/WAVE header
    const hasRiffHeader =
      audioBuffer.length >= 12 &&
      audioBuffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      audioBuffer.subarray(8, 12).toString('ascii') === 'WAVE';

    const finalWavBuffer = hasRiffHeader
      ? audioBuffer
      : pcmToWavBuffer(audioBuffer, 24000);

    const payload = {
      audioBase64: finalWavBuffer.toString('base64'),
      mimeType: 'audio/wav',
    };

    audioCache.set(cacheKey, payload);
    return res.json(payload);
  } catch (error: any) {
    console.error('Error in /api/gemini/generate-speech:', error);
    return res.status(500).json({ error: formatErrorMessage(error) });
  }
});

// Multi-Speaker Dialogue & Audio Drama TTS (supports 2 to 4 speakers)
app.post('/api/gemini/generate-dialogue', async (req: Request, res: Response) => {
  try {
    const { turns, speakers, actorA, actorB, dialectA, dialectB, toneA, toneB } = req.body;
    if (!Array.isArray(turns) || turns.length === 0) {
      return res.status(400).json({ error: 'turns are required.' });
    }

    // Build normalized speaker dictionary (supports both new 4-speaker `speakers` array and legacy A/B payload)
    type SpkMeta = { key: string; name: string; voice: string; cfg: ReturnType<typeof getDialectConfig>; style: string };
    const spkMap = new Map<string, SpkMeta>();

    if (Array.isArray(speakers) && speakers.length > 0) {
      speakers.slice(0, 4).forEach((s: any) => {
        const key = String(s.key || 'A');
        const cfg = getDialectConfig(s.dialect || 'cairo');
        spkMap.set(key, {
          key,
          name: `Speaker${key}`,
          voice: s.actor?.geminiModel || 'Charon',
          cfg,
          style: `${cfg.styleNote} ${(s.tone || 'Natural expressive voice actor').trim()}`,
        });
      });
    } else if (actorA && actorB) {
      const cfgA = getDialectConfig(dialectA || 'cairo');
      const cfgB = getDialectConfig(dialectB || 'cairo');
      spkMap.set('A', { key: 'A', name: 'SpeakerA', voice: actorA.geminiModel || 'Charon', cfg: cfgA, style: `${cfgA.styleNote} ${(toneA || 'Warm conversational host').trim()}` });
      spkMap.set('B', { key: 'B', name: 'SpeakerB', voice: actorB.geminiModel || 'Kore', cfg: cfgB, style: `${cfgB.styleNote} ${(toneB || 'Engaged lively co-host').trim()}` });
    }

    if (spkMap.size === 0) {
      return res.status(400).json({ error: 'Speaker configuration is required.' });
    }

    const validTurns = turns
      .filter((t: any) => t && spkMap.has(String(t.speaker)) && String(t.text || '').trim().length > 0)
      .slice(0, 20);

    if (validTurns.length === 0) {
      return res.status(400).json({ error: 'Dialogue must contain at least one spoken line.' });
    }

    const audioAi = getAudioGeminiClient();
    const usedKeys = Array.from(new Set(validTurns.map((t: any) => String(t.speaker))));
    const usedSpeakers = usedKeys.map((k) => spkMap.get(k)!);

    let finalWavBuffer: Buffer | null = null;
    let lastError: any = null;

    // 1. Primary: native Gemini 3.8 multi-speaker API (best for 2 speakers)
    if (usedSpeakers.length <= 2 && !exhaustedModels.has('gemini-3.8-flash-tts')) {
      try {
        const inputBlocks = validTurns.map((t: any) => {
          const spk = spkMap.get(String(t.speaker))!;
          const { text: converted, extraStyles } = convertArabicVocalCues(String(t.text));
          const combinedStyle = extraStyles.length > 0 ? `${spk.style} ${extraStyles.join(', ')}.` : spk.style;
          return {
            type: 'text' as const,
            text: `${spk.name}: ${converted || String(t.text).trim()}`,
            annotations: [
              {
                type: 'speech_metadata' as const,
                speaker: spk.name,
                style: combinedStyle,
              },
            ],
          };
        });

        const interaction = await retryWithBackoff<any>(() =>
          audioAi.interactions.create({
            model: 'gemini-3.8-flash-tts',
            input: inputBlocks,
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: {
                speakers: usedSpeakers.map((s) => ({ speaker: s.name, voice: s.voice })),
              },
            },
            store: false,
          }),
          2,
          800
        );

        const data = interaction?.output_audio?.data;
        if (data) {
          const buf = Buffer.from(data, 'base64');
          const hasRiff =
            buf.length >= 12 &&
            buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
            buf.subarray(8, 12).toString('ascii') === 'WAVE';
          finalWavBuffer = hasRiff ? buf : pcmToWavBuffer(buf, 24000);
        }
      } catch (err: any) {
        lastError = err;
        console.warn('Native multi-speaker TTS failed, switching to turn-by-turn stitching:', (err?.message || '').substring(0, 140));
      }
    }

    // 2. General path for 3–4 speaker audio drama (or fallback): synthesize each turn cleanly & stitch PCM with 260ms gap
    if (!finalWavBuffer) {
      const pcmParts: Buffer[] = [];
      let sampleRate = 24000;

      for (const turn of validTurns) {
        const spk = spkMap.get(String(turn.speaker))!;
        const { text: converted, extraStyles } = convertArabicVocalCues(String(turn.text));
        const turnText = converted || String(turn.text).trim();
        const turnStyle = extraStyles.length > 0 ? `${spk.style} ${extraStyles.join(', ')}.` : spk.style;

        let turnBase64: string | null = null;
        for (const model of ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']) {
          if (exhaustedModels.has(model)) continue;
          try {
            const inter = await retryWithBackoff<any>(() =>
              audioAi.interactions.create({
                model,
                input: [
                  {
                    type: 'text' as const,
                    text: turnText,
                    annotations: [{ type: 'speech_metadata' as const, style: turnStyle }],
                  },
                ],
                response_format: { type: 'audio' },
                generation_config: {
                  speech_config: [{ language: spk.cfg.languageCode, voice: spk.voice }],
                },
                store: false,
              }),
              2,
              800
            );
            if (inter?.output_audio?.data) {
              turnBase64 = inter.output_audio.data;
              break;
            }
          } catch (e: any) {
            lastError = e;
            const m = e?.message || '';
            if (m.includes('per day limit exceeded') || m.includes('RESOURCE_EXHAUSTED')) {
              exhaustedModels.add(model);
            }
          }
        }

        if (!turnBase64) {
          throw lastError || new Error('Could not synthesize drama turn.');
        }

        const { pcm, sampleRate: sr } = extractRawPcm(Buffer.from(turnBase64, 'base64'));
        sampleRate = sr;
        if (pcmParts.length > 0) {
          pcmParts.push(Buffer.alloc(Math.floor(sampleRate * 0.26) * 2));
        }
        pcmParts.push(pcm);
      }

      finalWavBuffer = pcmToWavBuffer(Buffer.concat(pcmParts), sampleRate);
    }

    return res.json({
      audioBase64: finalWavBuffer.toString('base64'),
      mimeType: 'audio/wav',
    });
  } catch (error: any) {
    console.error('Error in /api/gemini/generate-dialogue:', error);
    return res.status(500).json({ error: formatErrorMessage(error) });
  }
});

// Setup Vite middleware in dev or static files in production
const setupServer = async () => {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
};

export default app;

if (!process.env.VERCEL) {
  setupServer().catch(err => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
