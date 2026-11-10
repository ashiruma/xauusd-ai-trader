'use client';

import React, { useCallback, useState, useRef, useEffect } from 'react';
import { useVoiceReader } from '@/hooks/useVoiceReader';
import { AudioPriority } from '@/lib/voice/voice-manager';

interface VoiceReaderButtonProps {
  id?: string;
  textToRead: string;
  audioSrc?: string;
  label?: string;
  size?: 'xs' | 'sm' | 'md';
  rate?: number;
  pitch?: number;
  priority?: AudioPriority;
  className?: string;
}

export default function VoiceReaderButton({
  id = 'voice-btn-default',
  textToRead,
  audioSrc,
  label = 'Listen',
  size = 'sm',
  rate = 1.0,
  pitch = 1.0,
  priority = 'NORMAL',
  className = '',
}: VoiceReaderButtonProps) {
  const { isSupported, playbackState, currentId, speak, pause, resume, stop } = useVoiceReader();

  const [filePlaying, setFilePlaying] = useState(false);
  const [filePaused, setFilePaused] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const isCurrent = currentId === id;
  const isTtsPlaying = isCurrent && playbackState === 'playing';
  const isTtsPaused = isCurrent && playbackState === 'paused';

  const isPlaying = filePlaying || isTtsPlaying;
  const isPaused = filePaused || isTtsPaused;

  const handleClick = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();

      // If an audio file is specified, prioritize playing the studio mastered MP3
      if (audioSrc) {
        if (filePlaying && audioRef.current) {
          audioRef.current.pause();
          setFilePlaying(false);
          setFilePaused(true);
          return;
        }
        if (filePaused && audioRef.current) {
          try {
            await audioRef.current.play();
            setFilePlaying(true);
            setFilePaused(false);
            return;
          } catch {
            // fall through to recreate
          }
        }

        // Initialize and play studio MP3
        try {
          if (!audioRef.current) {
            const audio = new Audio(audioSrc);
            audio.playbackRate = rate;
            audio.onended = () => {
              setFilePlaying(false);
              setFilePaused(false);
            };
            audio.onerror = () => {
              setFilePlaying(false);
              setFilePaused(false);
            };
            audioRef.current = audio;
          }
          await audioRef.current.play();
          setFilePlaying(true);
          setFilePaused(false);
          return;
        } catch {
          // If local audio file failed, continue to /api/voice/tts below
        }
      }

      // Dynamic playback from Finance Uncensored TTS API (Ryan Voice)
      try {
        if (!audioRef.current) {
          const res = await fetch('/api/voice/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: textToRead }),
          });
          if (res.ok) {
            const blob = await res.blob();
            const blobUrl = URL.createObjectURL(blob);
            const audio = new Audio(blobUrl);
            audio.playbackRate = rate;
            audio.onended = () => {
              setFilePlaying(false);
              setFilePaused(false);
              URL.revokeObjectURL(blobUrl);
            };
            audioRef.current = audio;
            await audio.play();
            setFilePlaying(true);
            setFilePaused(false);
            return;
          }
        } else if (filePaused) {
          await audioRef.current.play();
          setFilePlaying(true);
          setFilePaused(false);
          return;
        } else if (filePlaying) {
          audioRef.current.pause();
          setFilePlaying(false);
          setFilePaused(true);
          return;
        }
      } catch (err) {
        console.warn('Voice API synthesis error:', err);
      }
    },
    [
      audioSrc,
      filePlaying,
      filePaused,
      id,
      isSupported,
      isTtsPlaying,
      isTtsPaused,
      textToRead,
      rate,
      pitch,
      priority,
      speak,
      pause,
      resume,
    ]
  );

  const handleStop = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        setFilePlaying(false);
        setFilePaused(false);
      }
      stop();
    },
    [stop]
  );

  if (!isSupported) {
    return null;
  }

  const isExtraSmall = size === 'xs';
  const isSmall = size === 'sm';
  const iconSize = isExtraSmall ? 11 : isSmall ? 13 : 15;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
      <button
        type="button"
        onClick={handleClick}
        aria-label={
          isPlaying
            ? 'Pause Voice Reader'
            : isPaused
            ? 'Resume Voice Reader'
            : `Listen to ${label}`
        }
        title={
          isPlaying
            ? 'Pause audio reading'
            : isPaused
            ? 'Resume audio reading'
            : 'Play audio voice reading'
        }
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: isExtraSmall ? '4px' : '6px',
          padding: isExtraSmall ? '2px 8px' : isSmall ? '4px 10px' : '6px 14px',
          fontSize: isExtraSmall ? '10px' : isSmall ? '11px' : '12.5px',
          fontWeight: 600,
          borderRadius: '6px',
          border: isPlaying
            ? '1px solid #10B981'
            : isPaused
            ? '1px solid #F59E0B'
            : '1px solid var(--border-subtle, #334155)',
          backgroundColor: isPlaying
            ? 'rgba(16, 185, 129, 0.15)'
            : isPaused
            ? 'rgba(245, 158, 11, 0.15)'
            : 'rgba(15, 23, 42, 0.6)',
          color: isPlaying
            ? '#10B981'
            : isPaused
            ? '#F59E0B'
            : 'var(--text-secondary, #94A3B8)',
          cursor: 'pointer',
          transition: 'all 0.15s ease',
        }}
      >
        {isPlaying ? (
          <>
            <svg
              width={iconSize}
              height={iconSize}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="9" y1="4" x2="9" y2="20" />
              <line x1="15" y1="4" x2="15" y2="20" />
            </svg>
            <span>Pause</span>
          </>
        ) : isPaused ? (
          <>
            <svg
              width={iconSize}
              height={iconSize}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="6 4 18 12 6 20 6 4" fill="currentColor" />
            </svg>
            <span>Resume</span>
          </>
        ) : (
          <>
            <svg
              width={iconSize}
              height={iconSize}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
            <span>{label}</span>
          </>
        )}
      </button>

      {(isPlaying || isPaused) && (
        <button
          type="button"
          onClick={handleStop}
          aria-label="Stop audio reading"
          title="Stop audio reading"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: isExtraSmall ? '2px 4px' : '4px 6px',
            fontSize: isExtraSmall ? '10px' : '11px',
            borderRadius: '4px',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            backgroundColor: 'rgba(239, 68, 68, 0.12)',
            color: '#EF4444',
            cursor: 'pointer',
          }}
        >
          <svg
            width={iconSize - 2}
            height={iconSize - 2}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" />
          </svg>
        </button>
      )}
    </div>
  );
}
