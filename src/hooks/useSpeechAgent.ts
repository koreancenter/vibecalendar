import { useState, useRef, useEffect, useCallback } from 'react';
import { getBcp47Tag } from '../i18n';
import { useLocaleText } from '../i18n/useLocaleText';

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

export function useSpeechAgent({ onTranscript, showToast }: UseSpeechAgentOptions) {
  const { lang, lt } = useLocaleText();
  const [isListening, setIsListening] = useState(false);
  const [isTtsEnabled, setIsTtsEnabled] = useState(true);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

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
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [stopListening]);

  const speakText = useCallback(
    (text: string) => {
      if (!isTtsEnabled || !text || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = getBcp47Tag(lang);
        utterance.rate = 1.05;
        window.speechSynthesis.speak(utterance);
      } catch {
        // ignore synthesis errors
      }
    },
    [isTtsEnabled, lang]
  );

  const toggleTts = useCallback(() => {
    setIsTtsEnabled((prev) => {
      const next = !prev;
      if (!next && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      showToast(
        next
          ? lt('음성 안내를 켰습니다.', 'Voice readout enabled.', '音声読み上げをオンにしました。')
          : lt('음성 안내를 껐습니다.', 'Voice readout muted.', '音声読み上げをオフにしました。')
      );
      return next;
    });
  }, [lt, showToast]);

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
    isTtsEnabled,
    toggleTts,
    toggleVoiceInput,
    stopListening,
    speakText,
  };
}
