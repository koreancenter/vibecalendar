import { useState, useRef, useEffect, useCallback } from 'react';
import { getBcp47Tag } from '../i18n';
import { useLocaleText } from '../i18n/useLocaleText';
import { synthesizeAgentSpeech } from '../services/agentApi';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  length: number;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

interface UseSpeechAgentOptions {
  onTranscript: (text: string) => void;
  showToast: (msg: string) => void;
}

function detectClientSpokenLang(text: string, fallbackBcp47: string): string {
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
  return fallbackBcp47;
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^[#>*-]+\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickBestBrowserVoice(targetBcp47: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const targetLower = targetBcp47.toLowerCase();
  const baseLang = targetLower.split('-')[0];

  const matching = voices.filter((v) => {
    const vl = v.lang.toLowerCase();
    return vl === targetLower || vl.startsWith(`${baseLang}-`) || vl === baseLang;
  });
  if (!matching.length) return null;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    let score = 0;
    const name = v.name.toLowerCase();
    if (v.lang.toLowerCase() === targetLower) score += 20;
    if (/natural|neural|online|enhanced|premium|siri|google|yuna|sora|kyoko|samantha/.test(name)) {
      score += 30;
    }
    if (v.localService === false) score += 10;
    if (v.default) score += 2;
    return score;
  };

  return matching.sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || null;
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function useSpeechAgent({ onTranscript, showToast }: UseSpeechAgentOptions) {
  const { lang, lt } = useLocaleText();
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isTtsEnabled, setIsTtsEnabled] = useState(true);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const speechRequestSeqRef = useRef(0);

  const stopSpeaking = useCallback(() => {
    speechRequestSeqRef.current += 1;
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.src = '';
      } catch {
        // ignore audio teardown errors
      }
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsSpeaking(false);
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore already stopped instance
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  const speakWithBrowserFallback = useCallback(
    (cleanedText: string, fallbackBcp47: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const targetLang = detectClientSpokenLang(cleanedText, fallbackBcp47);
        const utterance = new SpeechSynthesisUtterance(cleanedText);
        utterance.lang = targetLang;
        const bestVoice = pickBestBrowserVoice(targetLang);
        if (bestVoice) {
          utterance.voice = bestVoice;
        }
        utterance.rate = 0.98;
        utterance.pitch = 1.0;
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    []
  );

  const speakText = useCallback(
    (text: string) => {
      if (!isTtsEnabled || !text) return;
      const cleanedText = stripMarkdownForSpeech(text).slice(0, 1400);
      if (!cleanedText) return;

      stopSpeaking();
      const requestId = speechRequestSeqRef.current;
      const fallbackBcp47 = getBcp47Tag(lang);
      const detectedLang = detectClientSpokenLang(cleanedText, fallbackBcp47);
      const controller = new AbortController();
      ttsAbortRef.current = controller;

      void (async () => {
        try {
          const result = await synthesizeAgentSpeech({
            text: cleanedText,
            locale: detectedLang,
            voice: 'Kore',
            signal: controller.signal,
          });

          if (controller.signal.aborted || requestId !== speechRequestSeqRef.current) {
            return;
          }

          if (!result) {
            speakWithBrowserFallback(cleanedText, detectedLang);
            return;
          }

          const blob = base64ToBlob(result.audioBase64, result.mimeType);
          const url = URL.createObjectURL(blob);
          audioUrlRef.current = url;
          const audio = new Audio(url);
          audioRef.current = audio;

          const cleanupAudio = () => {
            if (audioUrlRef.current === url) {
              URL.revokeObjectURL(url);
              audioUrlRef.current = null;
            }
            if (audioRef.current === audio) {
              audioRef.current = null;
            }
            if (requestId === speechRequestSeqRef.current) {
              setIsSpeaking(false);
            }
          };

          audio.onplay = () => {
            if (requestId === speechRequestSeqRef.current) {
              setIsSpeaking(true);
            }
          };
          audio.onended = cleanupAudio;
          audio.onerror = () => {
            cleanupAudio();
            if (requestId === speechRequestSeqRef.current) {
              speakWithBrowserFallback(cleanedText, detectedLang);
            }
          };

          await audio.play();
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          if (requestId === speechRequestSeqRef.current) {
            speakWithBrowserFallback(cleanedText, detectedLang);
          }
        }
      })();
    },
    [isTtsEnabled, lang, speakWithBrowserFallback, stopSpeaking]
  );

  const toggleTts = useCallback(() => {
    setIsTtsEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopSpeaking();
      }
      showToast(
        next
          ? lt('음성 안내를 켰습니다.', 'Voice readout enabled.', '音声読み上げをオンにしました。')
          : lt('음성 안내를 껐습니다.', 'Voice readout muted.', '音声読み上げをオフにしました。')
      );
      return next;
    });
  }, [lt, showToast, stopSpeaking]);

  const toggleVoiceInput = useCallback(() => {
    const win = window as unknown as WindowWithSpeech;
    const SpeechRecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      showToast(
        lt(
          '사용 중인 브라우저가 음성 인식을 지원하지 않습니다. Chrome 브라우저를 권장합니다.',
          'Speech recognition is not supported in this browser. Chrome is recommended.',
          'このブラウザは音声認識に対応していません。Chromeブラウザを推奨します。'
        )
      );
      return;
    }

    if (isListening) {
      stopListening();
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = getBcp47Tag(lang);
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onstart = () => {
        setIsListening(true);
        showToast(
          lt(
            '음성을 듣고 있습니다. 말씀해 주세요.',
            'Listening... Please speak now.',
            '音声を聞き取っています。お話しください。'
          )
        );
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        onTranscript(transcript);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        setIsListening(false);
        if (event.error === 'not-allowed') {
          showToast(
            lt(
              '마이크 권한이 허용되지 않았습니다.',
              'Microphone permission was denied.',
              'マイクの権限が許可されていません。'
            )
          );
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          showToast(
            lt(
              `음성 인식 오류: ${event.error}`,
              `Speech recognition error: ${event.error}`,
              `音声認識エラー: ${event.error}`
            )
          );
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      setIsListening(false);
      const message =
        err instanceof Error
          ? err.message
          : lt('알 수 없는 오류', 'Unknown error', '不明なエラー');
      showToast(
        lt(
          `마이크 시작 실패: ${message}`,
          `Failed to start microphone: ${message}`,
          `マイクの起動に失敗しました: ${message}`
        )
      );
    }
  }, [isListening, lang, lt, onTranscript, showToast, stopListening]);

  return {
    isListening,
    isSpeaking,
    isTtsEnabled,
    toggleTts,
    toggleVoiceInput,
    stopListening,
    stopSpeaking,
    speakText,
  };
}
