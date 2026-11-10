'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';

interface LessonVoicePlayerProps {
  lessonId: string;
  title: string;
  summary: string;
  objectives?: string[];
  content: string;
  example?: string;
  takeaways?: string[];
  audioSrc?: string;
  className?: string;
}

function stripMarkupForSpeech(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<(script|style|svg|iframe)[^>]*>.*?<\/\1>/gis, '')
    .replace(/\[(Diagram|Illustration|Figure|Chart|Teaser)[^\]]*\]/gi, '')
    .replace(/Figure\s+\d+[:\.\-][^\.\n]*[\.\n]/gi, '')
    .replace(/<\/(p|h\d|li|tr|div|blockquote)>/gi, '. ')
    .replace(/<br\s*\/?>/gi, '. ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, ' and ')
    .replace(/&bull;/g, '. ')
    .replace(/&rarr;/g, ' to ')
    .replace(/[*_#`~]/g, '')
    .replace(/\$([0-9,]+(?:\.[0-9]+)?)\s*(Trillion|Billion|Million)?/gi, '$1 $2 dollars')
    .replace(/EUR\/USD/g, 'Euro U-S Dollar')
    .replace(/GBP\/USD/g, 'British Pound U-S Dollar')
    .replace(/USD\/JPY/g, 'U-S Dollar Japanese Yen')
    .replace(/XAU\/USD/g, 'Gold versus U-S Dollar')
    .replace(/XAUUSD/g, 'Gold versus U-S Dollar')
    .replace(/\s+/g, ' ')
    .replace(/\s*([,\.\?!])/g, '$1')
    .replace(/\.+/g, '.')
    .trim();
}

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export default function LessonVoicePlayer({
  lessonId,
  title,
  summary,
  objectives,
  content,
  example,
  takeaways,
  audioSrc: propAudioSrc,
  className = '',
}: LessonVoicePlayerProps) {
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  // Derive lesson number for clean branding badge
  const lessonNumMatch = lessonId.match(/\d+/);
  const lessonNumberDisplay = lessonNumMatch ? lessonNumMatch[0].padStart(2, '0') : null;

  // Determine static audio source
  const primaryAudioSrc = useMemo(() => {
    if (propAudioSrc) return propAudioSrc;
    if (lessonNumMatch) {
      return `/audio/lessons/lesson-${lessonNumMatch[0]}.mp3`;
    }
    return `/audio/lessons/${lessonId}.mp3`;
  }, [propAudioSrc, lessonId, lessonNumMatch]);

  // Compile full text fallback for dynamic on-demand synthesis if static MP3 fails
  const fullLessonText = useMemo(() => {
    const parts: string[] = [];
    parts.push(stripMarkupForSpeech(title));
    if (summary) parts.push(`In this lesson, ${stripMarkupForSpeech(summary)}`);
    if (objectives && objectives.length > 0) {
      const cleanObjs = objectives.map((o) => stripMarkupForSpeech(o).replace(/\.$/, '')).join(', ');
      parts.push(`Our primary learning objectives are: ${cleanObjs}.`);
    }
    if (content) parts.push(`Let us dive into the core concepts. ${stripMarkupForSpeech(content)}`);
    if (example) parts.push(`To see how this applies in the market, consider this practical example. ${stripMarkupForSpeech(example)}`);
    if (takeaways && takeaways.length > 0) {
      const cleanTakes = takeaways.map((t) => stripMarkupForSpeech(t).replace(/\.$/, '')).join('. ');
      parts.push(`To wrap up, keep these key takeaways in mind: ${cleanTakes}.`);
    }
    parts.push('Thank you for listening.');
    return parts.join('\n\n');
  }, [title, summary, objectives, content, example, takeaways]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  const attachAudioListeners = useCallback((audio: HTMLAudioElement) => {
    audio.onloadedmetadata = () => {
      setDuration(audio.duration);
      setIsLoading(false);
    };
    audio.ontimeupdate = () => {
      setCurrentTime(audio.currentTime);
    };
    audio.onended = () => {
      setIsPlaying(false);
      setIsPaused(false);
      setCurrentTime(0);
    };
    audio.onpause = () => {
      setIsPlaying(false);
      setIsPaused(true);
    };
    audio.onplay = () => {
      setIsPlaying(true);
      setIsPaused(false);
      setIsLoading(false);
    };
  }, []);

  const initAudio = useCallback(async (): Promise<HTMLAudioElement> => {
    if (audioRef.current) {
      return audioRef.current;
    }

    setIsLoading(true);
    setErrorNotice(null);

    // First attempt: Static broadcast-mastered lesson audio
    try {
      const headCheck = await fetch(primaryAudioSrc, { method: 'HEAD' });
      if (headCheck.ok) {
        const audio = new Audio(primaryAudioSrc);
        audio.playbackRate = playbackRate;
        audio.muted = isMuted;
        attachAudioListeners(audio);
        audioRef.current = audio;
        return audio;
      }
    } catch {
      // Proceed to dynamic fallback
    }

    // Dynamic on-demand synthesis API
    try {
      const res = await fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: fullLessonText,
          lessonId,
        }),
      });

      if (!res.ok) {
        throw new Error(`Narration service responded with code ${res.status}`);
      }

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      objectUrlRef.current = objectUrl;

      const audio = new Audio(objectUrl);
      audio.playbackRate = playbackRate;
      audio.muted = isMuted;
      attachAudioListeners(audio);
      audioRef.current = audio;
      return audio;
    } catch (err: unknown) {
      setIsLoading(false);
      const msg = err instanceof Error ? err.message : 'Audio stream currently unavailable';
      setErrorNotice(msg);
      throw err;
    }
  }, [primaryAudioSrc, playbackRate, isMuted, attachAudioListeners, fullLessonText, lessonId]);

  const handlePlayPause = useCallback(async () => {
    try {
      if (isPlaying && audioRef.current) {
        audioRef.current.pause();
        setIsPlaying(false);
        setIsPaused(true);
        return;
      }

      let audio = audioRef.current;
      if (!audio) {
        audio = await initAudio();
      }

      await audio.play();
      setIsPlaying(true);
      setIsPaused(false);
    } catch {
      setIsPlaying(false);
    }
  }, [isPlaying, initAudio]);

  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const target = parseFloat(e.target.value);
    setCurrentTime(target);
    if (audioRef.current) {
      audioRef.current.currentTime = target;
    }
  }, []);

  const handleSkip = useCallback((seconds: number) => {
    if (!audioRef.current) return;
    const maxTime = duration || audioRef.current.duration || 0;
    const newTime = Math.min(Math.max(audioRef.current.currentTime + seconds, 0), maxTime);
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  }, [duration]);

  const handleRateChange = useCallback((rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    if (audioRef.current) {
      audioRef.current.muted = nextMute;
    }
  }, [isMuted]);

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const speedOptions = [0.75, 1.0, 1.25, 1.5];

  return (
    <div
      className={`velarion-audio-desk ${className}`}
      style={{
        background: 'linear-gradient(135deg, rgba(11, 15, 25, 0.96) 0%, rgba(15, 23, 42, 0.98) 100%)',
        border: isPlaying ? '1px solid rgba(212, 175, 55, 0.55)' : '1px solid rgba(212, 175, 55, 0.22)',
        borderRadius: '10px',
        padding: '18px 22px',
        margin: '22px 0 30px',
        boxShadow: isPlaying ? '0 6px 26px rgba(212, 175, 55, 0.12)' : '0 4px 18px rgba(0, 0, 0, 0.35)',
        transition: 'all 0.25s ease',
      }}
    >
      <style>{`
        .velarion-audio-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #D4AF37;
          cursor: pointer;
          border: 2px solid #0B0F19;
          box-shadow: 0 0 6px rgba(212, 175, 55, 0.6);
          transition: transform 0.1s ease;
        }
        .velarion-audio-range::-webkit-slider-thumb:hover {
          transform: scale(1.18);
        }
        .velarion-audio-range::-moz-range-thumb {
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #D4AF37;
          cursor: pointer;
          border: 2px solid #0B0F19;
          box-shadow: 0 0 6px rgba(212, 175, 55, 0.6);
        }
      `}</style>

      {/* Header Bar with Velarion System Branding */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
          <img
            src="/velarion_emblem_dark.png"
            alt="Velarion"
            style={{ width: '20px', height: '20px', objectFit: 'contain' }}
          />
          <span style={{ fontSize: '12px', fontWeight: 800, letterSpacing: '0.8px', color: 'var(--text-primary)' }}>
            VELARION ACADEMY
          </span>
          <span style={{ height: '14px', width: '1px', background: 'rgba(212, 175, 55, 0.3)' }} />
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontFamily: 'var(--font-mono, monospace)',
              fontSize: '10.5px',
              fontWeight: 700,
              color: 'var(--accent-gold, #D4AF37)',
              letterSpacing: '0.7px',
              textTransform: 'uppercase',
            }}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: isPlaying ? 'var(--accent-gold, #D4AF37)' : 'rgba(148, 163, 184, 0.45)',
                boxShadow: isPlaying ? '0 0 8px var(--accent-gold, #D4AF37)' : 'none',
              }}
            />
            {lessonNumberDisplay ? `AUDIO BRIEF \u2022 LESSON ${lessonNumberDisplay}` : 'AUDIO BRIEF'}
          </span>
        </div>

        {/* Speed Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-muted, #64748B)', marginRight: '3px' }}>Speed:</span>
          {speedOptions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => handleRateChange(s)}
              style={{
                background: playbackRate === s ? 'var(--accent-gold, #D4AF37)' : 'rgba(30, 41, 59, 0.75)',
                color: playbackRate === s ? '#0B0F19' : 'var(--text-secondary, #94A3B8)',
                border: '1px solid rgba(212, 175, 55, 0.25)',
                borderRadius: '4px',
                padding: '3px 8px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Scrub Track & Timestamps */}
      <div style={{ marginBottom: '15px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span
            style={{
              fontSize: '11.5px',
              fontFamily: 'var(--font-mono, monospace)',
              color: 'var(--text-secondary, #94A3B8)',
              minWidth: '40px',
            }}
          >
            {formatTime(currentTime)}
          </span>

          <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              className="velarion-audio-range"
              style={{
                width: '100%',
                height: '5px',
                WebkitAppearance: 'none',
                appearance: 'none',
                background: `linear-gradient(to right, var(--accent-gold, #D4AF37) ${progressPercent}%, rgba(51, 65, 85, 0.55) ${progressPercent}%)`,
                borderRadius: '3px',
                outline: 'none',
                cursor: 'pointer',
              }}
            />
          </div>

          <span
            style={{
              fontSize: '11.5px',
              fontFamily: 'var(--font-mono, monospace)',
              color: 'var(--text-muted, #64748B)',
              minWidth: '40px',
              textAlign: 'right',
            }}
          >
            {duration > 0 ? formatTime(duration) : '--:--'}
          </span>
        </div>
      </div>

      {/* Control Actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Main Play / Pause Button */}
          <button
            type="button"
            onClick={handlePlayPause}
            disabled={isLoading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              backgroundColor: 'var(--accent-gold, #D4AF37)',
              color: '#0B0F19',
              border: 'none',
              borderRadius: '5px',
              padding: '8px 18px',
              fontSize: '12.5px',
              fontWeight: 800,
              cursor: isLoading ? 'wait' : 'pointer',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
              transition: 'all 0.15s ease',
            }}
          >
            {isLoading ? (
              <span>Loading Audio...</span>
            ) : isPlaying ? (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="9" y1="4" x2="9" y2="20" />
                  <line x1="15" y1="4" x2="15" y2="20" />
                </svg>
                <span>Pause Narration</span>
              </>
            ) : isPaused ? (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <polygon points="6 4 18 12 6 20 6 4" />
                </svg>
                <span>Resume Narration</span>
              </>
            ) : (
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <polygon points="6 4 18 12 6 20 6 4" />
                </svg>
                <span>Listen Narration</span>
              </>
            )}
          </button>

          {/* Jump Backward 10s */}
          <button
            type="button"
            onClick={() => handleSkip(-10)}
            title="Skip back 10 seconds"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              backgroundColor: 'rgba(30, 41, 59, 0.7)',
              color: 'var(--text-secondary, #94A3B8)',
              border: '1px solid rgba(212, 175, 55, 0.2)',
              borderRadius: '5px',
              padding: '7px 11px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M1 4v6h6" />
              <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
            </svg>
            <span>-10s</span>
          </button>

          {/* Jump Forward 10s */}
          <button
            type="button"
            onClick={() => handleSkip(10)}
            title="Skip ahead 10 seconds"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              backgroundColor: 'rgba(30, 41, 59, 0.7)',
              color: 'var(--text-secondary, #94A3B8)',
              border: '1px solid rgba(212, 175, 55, 0.2)',
              borderRadius: '5px',
              padding: '7px 11px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <span>+10s</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M23 4v6h-6" />
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
            </svg>
          </button>
        </div>

        {/* Volume / Mute Toggle */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleToggleMute}
            title={isMuted ? 'Unmute' : 'Mute'}
            style={{
              background: 'none',
              border: 'none',
              color: isMuted ? '#EF4444' : 'var(--text-muted, #94A3B8)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              padding: '6px',
            }}
          >
            {isMuted ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="1" y1="1" x2="23" y2="23" />
                <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
                <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23" />
                <line x1="12" y1="19" x2="12" y2="23" />
                <line x1="8" y1="23" x2="16" y2="23" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {errorNotice && (
        <div style={{ marginTop: '10px', fontSize: '11.5px', color: '#EF4444' }}>
          Notice: {errorNotice}
        </div>
      )}
    </div>
  );
}
