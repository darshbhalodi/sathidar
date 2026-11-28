import { useState, useRef, useCallback, useEffect } from 'react';
import { transcribeAudioWithGroq } from '../services/groqService';
import {
  isTauri,
  stopSpeaking,
  type SpeechRecognitionInstance
} from '../services/speechService';

export interface UseVoiceInputOptions {
  enableAudioLevel?: boolean;
  onTranscript: (transcript: string) => void | Promise<void>;
  onStatusLog?: (message: string) => void;
}

export interface UseVoiceInputReturn {
  isListening: boolean;
  interimText: string;
  audioLevel: number;
  startListening: () => Promise<void>;
  stopListening: () => Promise<void>;
  toggleListening: () => void;
}

export function useVoiceInput({
  enableAudioLevel = false,
  onTranscript,
  onStatusLog
}: UseVoiceInputOptions): UseVoiceInputReturn {
  const [isListening, setIsListening] = useState<boolean>(false);
  const [interimText, setInterimText] = useState<string>('');
  const [audioLevel, setAudioLevel] = useState<number>(0);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const animationFrameRef = useRef<number | null>(null);
  const isStoppingRef = useRef<boolean>(false);
  const isListeningRef = useRef<boolean>(false);
  const lastProcessedTranscriptRef = useRef<string>('');

  const onTranscriptRef = useRef(onTranscript);
  const onStatusLogRef = useRef(onStatusLog);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    onStatusLogRef.current = onStatusLog;
  }, [onStatusLog]);

  const stopAudioCapture = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      try {
        void audioContextRef.current.close();
      } catch {
        // Ignore cleanup errors
      }
      audioContextRef.current = null;
    }

    analyserRef.current = null;
    setAudioLevel(0);
  }, []);

  const stopListening = useCallback(async () => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;
    isListeningRef.current = false;
    setIsListening(false);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      recognitionRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;

    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm'
        });
        audioChunksRef.current = [];

        const minAudioBytes = isTauri ? 400 : 2000;
        if (audioBlob.size > minAudioBytes && !lastProcessedTranscriptRef.current) {
          try {
            setInterimText('Groq Whisper Neural Processing...');
            onStatusLogRef.current?.('🎙️ Transcribing with Groq Whisper Neural STT...');
            const whisperText = await transcribeAudioWithGroq(audioBlob);
            setInterimText('');
            if (whisperText.trim()) {
              lastProcessedTranscriptRef.current = whisperText.trim();
              await onTranscriptRef.current(whisperText.trim());
            } else {
              onStatusLogRef.current?.('ℹ️ No clear speech detected in audio stream.');
            }
          } catch (err: unknown) {
            console.warn('Groq Whisper STT notice:', err);
            setInterimText('');
            onStatusLogRef.current?.(
              '⚠️ Speech transcription failed. Please try again or type your command.'
            );
          }
        } else {
          setInterimText('');
        }

        stopAudioCapture();
        isStoppingRef.current = false;
      };

      try {
        recorder.stop();
      } catch {
        stopAudioCapture();
        setInterimText('');
        isStoppingRef.current = false;
      }
    } else {
      stopAudioCapture();
      setInterimText('');
      isStoppingRef.current = false;
    }
  }, [stopAudioCapture]);

  const startListening = useCallback(async () => {
    lastProcessedTranscriptRef.current = '';
    isStoppingRef.current = false;
    audioChunksRef.current = [];

    stopSpeaking();

    if (!navigator.mediaDevices?.getUserMedia) {
      onStatusLogRef.current?.(
        '❌ Microphone capture is not supported in this browser/environment.'
      );
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      mediaStreamRef.current = stream;
    } catch (err: unknown) {
      const errorObj = err instanceof Error ? err : null;
      const errName = errorObj?.name ?? '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        onStatusLogRef.current?.(
          '❌ Microphone permission denied. Grant microphone access in browser or OS settings.'
        );
      } else {
        onStatusLogRef.current?.(
          `❌ Microphone access error: ${errorObj?.message || 'Device not ready'}.`
        );
      }
      return;
    }

    if (enableAudioLevel) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume();
          }
          audioContextRef.current = audioCtx;

          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.5;
          source.connect(analyser);
          analyserRef.current = analyser;

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const updateAudioLevel = () => {
            if (!analyserRef.current) return;
            analyserRef.current.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              sum += dataArray[i];
            }
            const avg = sum / dataArray.length;
            setAudioLevel(Math.min(1, avg / 90));
            animationFrameRef.current = requestAnimationFrame(updateAudioLevel);
          };
          updateAudioLevel();
        }
      } catch (err: unknown) {
        console.warn('Audio analyser initialization notice:', err);
      }
    }

    try {
      const options: MediaRecorderOptions = {};
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        options.mimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/webm')) {
        options.mimeType = 'audio/webm';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        options.mimeType = 'audio/mp4';
      }

      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };
      mediaRecorder.start(250);
      mediaRecorderRef.current = mediaRecorder;
    } catch (err: unknown) {
      console.warn('MediaRecorder initialization notice:', err);
    }

    // On Tauri desktop (WebView2), Web Speech API is unreliable; use MediaRecorder + Groq Whisper as primary.
    if (isTauri) {
      isListeningRef.current = true;
      setIsListening(true);
      setInterimText('Recording audio for Groq Whisper STT...');
      onStatusLogRef.current?.(
        '🎙️ Desktop Whisper STT active. Speak your command, then click HALT/Mic to transcribe.'
      );
      return;
    }

    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    let webSpeechActive = false;

    if (SpeechRecognitionCtor) {
      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onstart = () => {
          isListeningRef.current = true;
          setIsListening(true);
          setInterimText('Listening for voice command...');
        };

        recognition.onresult = (event) => {
          let currentInterim = '';
          let currentFinal = '';

          for (let i = 0; i < event.results.length; i++) {
            const result = event.results[i];
            if (result.isFinal) {
              currentFinal += result[0].transcript;
            } else {
              currentInterim += result[0].transcript;
            }
          }

          const displayText = currentFinal || currentInterim;
          if (displayText) {
            setInterimText(`"${displayText.trim()}"`);
          }

          const finalTrimmed = currentFinal.trim();
          if (finalTrimmed && finalTrimmed !== lastProcessedTranscriptRef.current) {
            lastProcessedTranscriptRef.current = finalTrimmed;
            void stopListening();
            void onTranscriptRef.current(finalTrimmed);
          }
        };

        recognition.onerror = (event) => {
          console.warn('Web Speech notice:', event.error);
          if (event.error === 'not-allowed') {
            onStatusLogRef.current?.('⚠️ Speech recognition blocked by permissions.');
            void stopListening();
          } else if (event.error === 'network') {
            onStatusLogRef.current?.(
              '🔄 Web Speech offline in current container. Groq Whisper STT will process on halt.'
            );
          }
        };

        recognition.onend = () => {
          if (!isStoppingRef.current && isListeningRef.current) {
            isListeningRef.current = false;
            setIsListening(false);
          }
        };

        recognition.start();
        recognitionRef.current = recognition;
        webSpeechActive = true;
      } catch (err: unknown) {
        console.warn('Web Speech start notice:', err);
      }
    }

    isListeningRef.current = true;
    setIsListening(true);
    setInterimText('Listening for voice command...');
    if (!webSpeechActive) {
      onStatusLogRef.current?.(
        '🎙️ Neural Audio Capture active. Speak now, then click Halt/Mic to send.'
      );
    }
  }, [enableAudioLevel, stopListening]);

  const toggleListening = useCallback(() => {
    if (isListeningRef.current) {
      void stopListening();
    } else {
      void startListening();
    }
  }, [startListening, stopListening]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
      stopAudioCapture();
    };
  }, [stopAudioCapture]);

  return {
    isListening,
    interimText,
    audioLevel,
    startListening,
    stopListening,
    toggleListening
  };
}
