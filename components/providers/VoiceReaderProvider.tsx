'use client';

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { voiceManager, PlaybackState, SpeakOptions, VoiceManagerState } from '@/lib/voice/voice-manager';

export interface VoiceReaderContextValue {
  isSupported: boolean;
  playbackState: PlaybackState;
  currentId: string | null;
  progress: number;
  currentChunk: number;
  totalChunks: number;
  rate: number;
  setRate: (rate: number) => void;
  speak: (options: SpeakOptions) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  toggle: (options: SpeakOptions) => void;
}

const VoiceReaderContext = createContext<VoiceReaderContextValue | null>(null);

export function VoiceReaderProvider({ children }: { children: React.ReactNode }) {
  const [managerState, setManagerState] = useState<VoiceManagerState>({
    currentId: null,
    state: 'idle',
    progress: 0,
    currentChunk: 0,
    totalChunks: 0,
  });
  const [rate, setRateState] = useState<number>(1.0);
  const [isSupported, setIsSupported] = useState<boolean>(false);

  useEffect(() => {
    setIsSupported(voiceManager.isSupported());

    const unsubscribe = voiceManager.subscribe((next) => {
      setManagerState(next);
    });

    return () => {
      unsubscribe();
      voiceManager.stop(false);
    };
  }, []);

  const setRate = useCallback((newRate: number) => {
    setRateState(newRate);
    voiceManager.setRate(newRate);
  }, []);

  const speak = useCallback(
    (options: SpeakOptions) => {
      voiceManager.speak({
        ...options,
        rate: options.rate || rate,
      });
    },
    [rate]
  );

  const pause = useCallback(() => {
    voiceManager.pause();
  }, []);

  const resume = useCallback(() => {
    voiceManager.resume();
  }, []);

  const stop = useCallback(() => {
    voiceManager.stop();
  }, []);

  const toggle = useCallback(
    (options: SpeakOptions) => {
      if (managerState.currentId === options.id) {
        if (managerState.state === 'playing') {
          voiceManager.pause();
        } else if (managerState.state === 'paused') {
          voiceManager.resume();
        } else {
          speak(options);
        }
      } else {
        speak(options);
      }
    },
    [managerState.currentId, managerState.state, speak]
  );

  const value = useMemo<VoiceReaderContextValue>(
    () => ({
      isSupported,
      playbackState: managerState.state,
      currentId: managerState.currentId,
      progress: managerState.progress,
      currentChunk: managerState.currentChunk,
      totalChunks: managerState.totalChunks,
      rate,
      setRate,
      speak,
      pause,
      resume,
      stop,
      toggle,
    }),
    [isSupported, managerState, rate, setRate, speak, pause, resume, stop, toggle]
  );

  return <VoiceReaderContext.Provider value={value}>{children}</VoiceReaderContext.Provider>;
}

export function useVoiceReaderContext(): VoiceReaderContextValue {
  const ctx = useContext(VoiceReaderContext);
  if (!ctx) {
    // Graceful fallback for components rendered outside provider
    return {
      isSupported: false,
      playbackState: 'idle',
      currentId: null,
      progress: 0,
      currentChunk: 0,
      totalChunks: 0,
      rate: 1.0,
      setRate: () => {},
      speak: () => {},
      pause: () => {},
      resume: () => {},
      stop: () => {},
      toggle: () => {},
    };
  }
  return ctx;
}
