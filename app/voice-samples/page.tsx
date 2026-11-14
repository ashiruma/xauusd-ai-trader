'use client';

import React, { useState, useRef } from 'react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

const SAMPLES = [
  {
    id: 'christopher_mastered',
    name: 'Christopher (Warm Analog Mastered)',
    description: 'De-sibilized high frequencies, boosted chest resonance at 220Hz, and smoothed out mechanical harshness to make Christopher sound like a real person in a studio.',
    src: '/audio/samples/sample_christopher_mastered.mp3',
    tone: 'Humanized, Warm, Natural',
  },
  {
    id: 'christopher_natural',
    name: 'Christopher (Unmodified Speed & Pitch)',
    description: 'Christopher at natural 100% cadence without the artificial pitch drop that caused digital robotic artifacts in the first sample.',
    src: '/audio/samples/sample_christopher_natural.mp3',
    tone: 'Natural Cadence, Conversational',
  },
  {
    id: 'andrew',
    name: 'Andrew (Very Fluid, Conversational US)',
    description: 'One of the newest neural models with realistic human breathing inflection and warm sentence cadence. Extremely low robotic feel.',
    src: '/audio/samples/sample_andrew.mp3',
    tone: 'Fluid, Lifelike, Relaxed',
  },
  {
    id: 'eric',
    name: 'Eric (Deep Warm Baritone)',
    description: 'Smooth, natural low-pitch voice with organic cadence and warm presence.',
    src: '/audio/samples/sample_eric.mp3',
    tone: 'Deep, Resonant, Warm',
  },
  {
    id: 'roger',
    name: 'Roger (Mature, Sophisticated Mentor)',
    description: 'Older, distinguished conversational professor tone. Very human cadence.',
    src: '/audio/samples/sample_roger.mp3',
    tone: 'Distinguished, Mature, Clear',
  },
  {
    id: 'ryan',
    name: 'Ryan (Refined British)',
    description: 'British cadence, high clarity and diction.',
    src: '/audio/samples/sample_ryan.mp3',
    tone: 'Articulate, Eloquent',
  },
];

export default function VoiceSamplesPage() {
  const [activeSample, setActiveSample] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const playSample = (src: string, id: string) => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (activeSample === id) {
      setActiveSample(null);
      return;
    }
    const audio = new Audio(src);
    audioRef.current = audio;
    audio.onended = () => setActiveSample(null);
    audio.play();
    setActiveSample(id);
  };

  return (
    <div style={{ backgroundColor: 'var(--bg-base)', minHeight: '100vh', color: 'var(--text-primary)' }}>
      <Navbar />
      <main style={{ maxWidth: '840px', margin: '0 auto', padding: '60px 24px 100px' }}>
        <div style={{ marginBottom: '36px', textAlign: 'center' }}>
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: 'var(--bullion-gold)',
              marginBottom: '8px',
            }}
          >
            Velarion Forex Academy Narration Review
          </div>
          <h1
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize: '32px',
              fontWeight: 500,
              color: 'var(--text-primary)',
              margin: '0 0 12px',
            }}
          >
            Humanized Teacher Voice Audition
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', maxWidth: '620px', margin: '0 auto' }}>
            We removed the artificial pitch downshift that created robotic digital buzz, and applied analog vocal mastering (removing synthetic sibilance, adding chest resonance). Compare Christopher against the most lifelike alternative neural voices:
          </p>
        </div>

        <div style={{ display: 'grid', gap: '16px' }}>
          {SAMPLES.map((sample) => {
            const isCurrent = activeSample === sample.id;
            return (
              <div
                key={sample.id}
                style={{
                  background: isCurrent ? 'var(--bg-card-hover)' : 'var(--bg-card)',
                  border: isCurrent ? '2px solid var(--accent-gold)' : '1px solid var(--border-default)',
                  borderRadius: '8px',
                  padding: '20px 24px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '20px',
                  flexWrap: 'wrap',
                  transition: 'all 0.2s ease',
                }}
              >
                <div style={{ flex: '1', minWidth: '240px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                      {sample.name}
                    </h3>
                    <span
                      style={{
                        fontSize: '10.5px',
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '4px',
                        background: 'var(--accent-gold-subtle)',
                        color: 'var(--text-gold)',
                        border: '1px solid var(--border-accent)',
                      }}
                    >
                      {sample.tone}
                    </span>
                  </div>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                    {sample.description}
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <button
                    type="button"
                    onClick={() => playSample(sample.src, sample.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 20px',
                      borderRadius: '6px',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: 'none',
                      background: isCurrent ? 'var(--accent-green)' : 'var(--bullion-gold)',
                      color: isCurrent ? '#ffffff' : '#0A1410',
                      transition: 'background 0.2s ease',
                    }}
                  >
                    {isCurrent ? (
                      <>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                          <rect x="6" y="4" width="4" height="16" />
                          <rect x="14" y="4" width="4" height="16" />
                        </svg>
                        <span>Pause Sample</span>
                      </>
                    ) : (
                      <>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                          <polygon points="5 3 19 12 5 21 5 3" />
                        </svg>
                        <span>Play Sample</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </main>
      <Footer />
    </div>
  );
}
