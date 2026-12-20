import { GeneratedSpeech, PronunciationRule, StudioFolder, VoicePersona } from '../types';

const DB_NAME = 'masri-voice-studio-db';
const DB_VERSION = 1;
const STORE_RECORDINGS = 'recordings';

const KEYS = {
  FAV_ACTORS: 'masri-fav-actors',
  CUSTOM_PREVIEW: 'masri-custom-preview',
  OUTRO_TAG: 'masri-brand-outro-tag',
  DICTIONARY: 'masri-pron-dictionary',
  FOLDERS: 'masri-studio-folders',
  PERSONAS: 'masri-voice-personas',
  THEME: 'masri-theme',
};

export const DEFAULT_PREVIEW_TEXT = 'أهلاً بيكم في ستوديو مصر... برعاية الجَمَّال للإعلان!';
export const DEFAULT_OUTRO_TAG = 'برعاية الجَمَّال للإعلان!';

export const DEFAULT_DICTIONARY_RULES: PronunciationRule[] = [
  { id: 'rule_gammal', word: 'الجمال', pronunciation: 'الجَمَّال' },
  { id: 'rule_ai', word: 'AI', pronunciation: 'إيه آي' },
  { id: 'rule_sms', word: 'SMS', pronunciation: 'إس إم إس' },
];

export const DEFAULT_FOLDERS: StudioFolder[] = [
  { id: 'folder_general', name: 'عام' },
  { id: 'folder_ads', name: 'إعلانات' },
  { id: 'folder_podcast', name: 'بودكاست' },
  { id: 'folder_clients', name: 'عملاء' },
];

interface StoredRecording extends Omit<GeneratedSpeech, 'audioUrl'> {
  audioBlob?: Blob;
}

const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_RECORDINGS)) {
        db.createObjectStore(STORE_RECORDINGS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
};

export const saveRecordingToDB = async (speech: GeneratedSpeech, audioBlob: Blob): Promise<void> => {
  try {
    const db = await openDB();
    const { audioUrl: _omit, ...rest } = speech;
    const record: StoredRecording = { ...rest, audioBlob };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
      tx.objectStore(STORE_RECORDINGS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not save recording to IndexedDB:', err);
  }
};

export const updateRecordingMetaInDB = async (speech: GeneratedSpeech): Promise<void> => {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
      const store = tx.objectStore(STORE_RECORDINGS);
      const getReq = store.get(speech.id);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredRecording | undefined;
        if (existing) {
          const { audioUrl: _omit, ...rest } = speech;
          store.put({ ...existing, ...rest });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not update recording metadata in IndexedDB:', err);
  }
};

export const loadRecordingsFromDB = async (): Promise<GeneratedSpeech[]> => {
  try {
    const db = await openDB();
    const rows = await new Promise<StoredRecording[]>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDINGS, 'readonly');
      const req = tx.objectStore(STORE_RECORDINGS).getAll();
      req.onsuccess = () => resolve((req.result || []) as StoredRecording[]);
      req.onerror = () => reject(req.error);
    });

    return rows
      .filter((r) => !!r.audioBlob)
      .sort((a, b) => b.timestamp - a.timestamp)
      .map(({ audioBlob, ...rest }) => ({
        ...rest,
        audioUrl: URL.createObjectURL(audioBlob!),
      }));
  } catch (err) {
    console.warn('Could not load recordings from IndexedDB:', err);
    return [];
  }
};

export const deleteRecordingFromDB = async (id: string): Promise<void> => {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
      tx.objectStore(STORE_RECORDINGS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not delete recording from IndexedDB:', err);
  }
};

export const clearAllRecordingsFromDB = async (): Promise<void> => {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
      tx.objectStore(STORE_RECORDINGS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not clear recordings from IndexedDB:', err);
  }
};

// LocalStorage helpers
export const loadFavoriteActorIds = (): string[] => {
  try {
    const raw = localStorage.getItem(KEYS.FAV_ACTORS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const saveFavoriteActorIds = (ids: string[]): void => {
  try {
    localStorage.setItem(KEYS.FAV_ACTORS, JSON.stringify(ids));
  } catch {}
};

export const loadCustomPreviewText = (): string => {
  try {
    return localStorage.getItem(KEYS.CUSTOM_PREVIEW) || DEFAULT_PREVIEW_TEXT;
  } catch {
    return DEFAULT_PREVIEW_TEXT;
  }
};

export const saveCustomPreviewText = (text: string): void => {
  try {
    const clean = text.trim();
    if (!clean) {
      localStorage.removeItem(KEYS.CUSTOM_PREVIEW);
    } else {
      localStorage.setItem(KEYS.CUSTOM_PREVIEW, clean);
    }
  } catch {}
};

export const loadDictionaryRules = (): PronunciationRule[] => {
  try {
    const raw = localStorage.getItem(KEYS.DICTIONARY);
    if (!raw) return DEFAULT_DICTIONARY_RULES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_DICTIONARY_RULES;
  } catch {
    return DEFAULT_DICTIONARY_RULES;
  }
};

export const saveDictionaryRules = (rules: PronunciationRule[]): void => {
  try {
    localStorage.setItem(KEYS.DICTIONARY, JSON.stringify(rules));
  } catch {}
};

export const loadFolders = (): StudioFolder[] => {
  try {
    const raw = localStorage.getItem(KEYS.FOLDERS);
    if (!raw) return DEFAULT_FOLDERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_FOLDERS;
  } catch {
    return DEFAULT_FOLDERS;
  }
};

export const saveFolders = (folders: StudioFolder[]): void => {
  try {
    localStorage.setItem(KEYS.FOLDERS, JSON.stringify(folders));
  } catch {}
};

export const loadPersonas = (): VoicePersona[] => {
  try {
    const raw = localStorage.getItem(KEYS.PERSONAS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const savePersonas = (personas: VoicePersona[]): void => {
  try {
    localStorage.setItem(KEYS.PERSONAS, JSON.stringify(personas));
  } catch {}
};

export const loadOutroTag = (): string => {
  try {
    return localStorage.getItem(KEYS.OUTRO_TAG) || DEFAULT_OUTRO_TAG;
  } catch {
    return DEFAULT_OUTRO_TAG;
  }
};

export const saveOutroTag = (tag: string): void => {
  try {
    const clean = tag.trim();
    if (!clean) {
      localStorage.removeItem(KEYS.OUTRO_TAG);
    } else {
      localStorage.setItem(KEYS.OUTRO_TAG, clean);
    }
  } catch {}
};

const blobToBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
};

const base64ToBlob = (base64: string, mimeType: string = 'audio/wav'): Blob => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
};

export interface StudioBackupPayload {
  version: number;
  exportedAt: string;
  settings: {
    favoriteActorIds: string[];
    previewText: string;
    outroTag: string;
    dictionaryRules: PronunciationRule[];
    folders: StudioFolder[];
    personas: VoicePersona[];
  };
  recordings: Array<{
    meta: Omit<GeneratedSpeech, 'audioUrl'>;
    audioBase64: string;
    mimeType: string;
  }>;
}

export const exportFullBackup = async (): Promise<{ blob: Blob; recordingCount: number }> => {
  const db = await openDB();
  const rows = await new Promise<StoredRecording[]>((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readonly');
    const req = tx.objectStore(STORE_RECORDINGS).getAll();
    req.onsuccess = () => resolve((req.result || []) as StoredRecording[]);
    req.onerror = () => reject(req.error);
  });

  const recordings: StudioBackupPayload['recordings'] = [];
  for (const row of rows) {
    if (!row.audioBlob) continue;
    const { audioBlob, ...meta } = row;
    const audioBase64 = await blobToBase64(audioBlob);
    recordings.push({
      meta,
      audioBase64,
      mimeType: audioBlob.type || 'audio/wav',
    });
  }

  const payload: StudioBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: {
      favoriteActorIds: loadFavoriteActorIds(),
      previewText: loadCustomPreviewText(),
      outroTag: loadOutroTag(),
      dictionaryRules: loadDictionaryRules(),
      folders: loadFolders(),
      personas: loadPersonas(),
    },
    recordings,
  };

  const json = JSON.stringify(payload);
  return {
    blob: new Blob([json], { type: 'application/json;charset=utf-8' }),
    recordingCount: recordings.length,
  };
};

export const importFullBackup = async (
  file: File
): Promise<{ recordingCount: number; folderCount: number; personaCount: number; ruleCount: number }> => {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<StudioBackupPayload>;

  if (!parsed || typeof parsed !== 'object' || !parsed.settings || !Array.isArray(parsed.recordings)) {
    throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف.');
  }

  const { settings, recordings } = parsed;

  if (Array.isArray(settings.favoriteActorIds)) saveFavoriteActorIds(settings.favoriteActorIds);
  if (typeof settings.previewText === 'string') saveCustomPreviewText(settings.previewText);
  if (typeof settings.outroTag === 'string') saveOutroTag(settings.outroTag);
  if (Array.isArray(settings.dictionaryRules)) saveDictionaryRules(settings.dictionaryRules);
  if (Array.isArray(settings.folders) && settings.folders.length > 0) saveFolders(settings.folders);
  if (Array.isArray(settings.personas)) savePersonas(settings.personas);

  const db = await openDB();
  let restoredCount = 0;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
    const store = tx.objectStore(STORE_RECORDINGS);
    for (const item of recordings) {
      if (!item?.meta?.id || !item?.audioBase64) continue;
      const audioBlob = base64ToBlob(item.audioBase64, item.mimeType || 'audio/wav');
      store.put({ ...item.meta, audioBlob });
      restoredCount++;
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return {
    recordingCount: restoredCount,
    folderCount: Array.isArray(settings.folders) ? settings.folders.length : 0,
    personaCount: Array.isArray(settings.personas) ? settings.personas.length : 0,
    ruleCount: Array.isArray(settings.dictionaryRules) ? settings.dictionaryRules.length : 0,
  };
};
