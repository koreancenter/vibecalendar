import { GoogleGenAI } from '@google/genai';
import { AllowedTtsVoice, ValidatedTtsRequest } from './security';

const TTS_MODEL_ID = 'gemini-3.8-flash-lite-tts';

// Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
let audioAiClient: GoogleGenAI | null = null;

function getAudioGeminiClient(customApiKey?: string): GoogleGenAI | null {
  const trimmedCustom = customApiKey?.trim();
  if (trimmedCustom) {
    return new GoogleGenAI({
      apiKey: trimmedCustom,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  if (!audioAiClient && process.env.GEMINI_API_KEY) {
    audioAiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return audioAiClient;
}

export function detectSpokenLanguageTag(text: string, fallbackLocale?: string): string {
  const hangulCount = (text.match(/[\uAC00-\uD7A3\u3130-\u318F]/g) || []).length;
  const kanaCount = (text.match(/[\u3040-\u309F\u30A0-\u30FF]/g) || []).length;
  const hanCount = (text.match(/[\u4E00-\u9FFF]/g) || []).length;
  const latinCount = (text.match(/[A-Za-z]/g) || []).length;

  if (kanaCount >= 2 || (kanaCount > 0 && kanaCount >= hangulCount)) {
    return 'ja-JP';
  }
  if (hangulCount >= 2 || (hangulCount > 0 && hangulCount >= latinCount / 2)) {
    return 'ko-KR';
  }
  if (hanCount >= 3 && hangulCount === 0) {
    return 'ja-JP';
  }
  if (latinCount >= 3 && hangulCount === 0 && kanaCount === 0) {
    return 'en-US';
  }

  const norm = (fallbackLocale || 'ko').toLowerCase();
  if (norm.startsWith('en')) return 'en-US';
  if (norm.startsWith('ja')) return 'ja-JP';
  return 'ko-KR';
}

function getSpeechStyleForLanguage(bcp47: string): string {
  if (bcp47 === 'en-US') {
    return 'Warm, clear, calm private calendar concierge speaking natural conversational English';
  }
  if (bcp47 === 'ja-JP') {
    return '丁寧で落ち着いた、自然で聞き取りやすいプライベートカレンダーコンシェルジュの声';
  }
  return '차분하고 자연스럽고 또렷한 한국어 프라이빗 캘린더 컨시어지 음성';
}

export interface SynthesizeSpeechResult {
  audioBase64: string;
  mimeType: string;
  language: string;
  voice: AllowedTtsVoice;
  model: string;
}

export async function executeGeminiTtsCommand(
  reqData: ValidatedTtsRequest,
  customApiKey?: string
): Promise<SynthesizeSpeechResult> {
  const audioAi = getAudioGeminiClient(customApiKey);
  if (!audioAi) {
    const err = new Error('GEMINI_API_KEY가 설정되어 있지 않습니다.') as Error & {
      status?: number;
      code?: string;
    };
    err.status = 503;
    err.code = 'MISSING_GEMINI_KEY';
    throw err;
  }

  const language = detectSpokenLanguageTag(reqData.text, reqData.locale);
  const style = getSpeechStyleForLanguage(language);

  const interaction = await audioAi.interactions.create({
    model: TTS_MODEL_ID,
    input: [
      {
        type: 'text',
        text: reqData.text,
        annotations: [
          {
            type: 'speech_metadata',
            style,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language,
          voice: reqData.voice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    const err = new Error('음성 데이터를 생성하지 못했습니다.') as Error & {
      status?: number;
    };
    err.status = 502;
    throw err;
  }

  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
    language,
    voice: reqData.voice,
    model: TTS_MODEL_ID,
  };
}
