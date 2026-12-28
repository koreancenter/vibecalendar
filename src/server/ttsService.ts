import { GoogleGenAI } from '@google/genai';
import { AllowedTtsVoice, ValidatedTtsRequest } from './security';
import { detectDominantSpokenLanguageTag } from '../shared/speechLang';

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
  return detectDominantSpokenLanguageTag(text, fallbackLocale);
}

function getSpeechStyleForLanguage(bcp47: string): string {
  if (bcp47 === 'en-US') {
    return 'Speak in natural, fluent, native American English like a warm and calm private calendar concierge. If short Korean or Japanese proper nouns or titles appear in quotes, pronounce them naturally while keeping all English words strictly in authentic native English pronunciation (never with a Korean accent).';
  }
  if (bcp47 === 'ja-JP') {
    return '丁寧で落ち着いた、自然で聞き取りやすいネイティブな日本語のプライベートカレンダーコンシェルジュの声。英語や韓国語の固有名詞が含まれていても、文全体は自然な日本語のイントネーションで読み上げてください。';
  }
  return '차분하고 자연스럽고 또렷한 표준 한국어 프라이빗 캘린더 컨시어지 음성. 짧은 영어 단어나 고유명사가 포함되어 있으면 해당 부분은 자연스러운 영어 발음으로 읽되, 전체 문장은 매끄러운 한국어 억양으로 안내합니다.';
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
