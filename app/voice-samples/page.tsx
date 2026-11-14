'use client';

import React, { useState, useRef } from 'react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

interface VoiceSample {
  id: string;
  name: string;
  category: string;
  badge: string;
  description: string;
  src: string;
  tone: string;
  isRecommended?: boolean;
}

const SAMPLES: VoiceSample[] = [
  {
    id: 'kokoro_michael',
    name: 'Michael (Kokoro Neural · ICT Emulation)',
    category: 'Local Open-Source Neural (Zero API Keys)',
    badge: 'ICT Style Mentor',
    description: 'Deep American mentor baritone running 100% locally on CPU with zero API costs. Features natural human breath pauses, vocal gravity, and deliberate cadences specifically emulating Michael J. Huddleston (Inner Circle Trader).',
    src: '/audio/samples/kokoro_michael_ict.mp3',
    tone: 'Deep Baritone, Deliberate Cadence',
    isRecommended: true,
  },
  {
    id: 'kokoro_george',
    name: 'George (Kokoro Neural · Photon Trading Style)',
    category: 'Local Open-Source Neural (Zero API Keys)',
    badge: 'Photon Trading Style',
    description: 'Calm, conversational British male voice with natural cadence variations and relaxed inflection, emulating the mechanical price action breakdown style of Photon Trading.',
    src: '/audio/samples/kokoro_george_photon.mp3',
    tone: 'Conversational British, Mechanical Precision',
    isRecommended: true,
  },
  {
    id: 'kokoro_lewis',
    name: 'Lewis (Kokoro Neural · British Institutional)',
    category: 'Local Open-Source Neural (Zero API Keys)',
    badge: 'Institutional Clarity',
    description: 'Crisp British male delivery with authoritative pacing, optimal for execution mechanics, broker spreads, and order routing lessons.',
    src: '/audio/samples/kokoro_lewis_photon.mp3',
    tone: 'Articulate British, Institutional Delivery',
  },
  {
    id: 'ryan_photon_paced',
    name: 'Ryan (Photon Paced British)',
    category: 'Edge Neural Paced Engine',
    badge: 'British Mentor',
    description: 'British cadence with structured punctuation pacing and measured, conversational delivery.',
    src: '/audio/samples/sample_ryan_photon_paced.mp3',
    tone: 'British Mentor, Paced Delivery',
  },
  {
    id: 'thomas_photon_paced',
    name: 'Thomas (Photon Paced Analytical)',
    category: 'Edge Neural Paced Engine',
    badge: 'Analytical British',
    description: 'Analytical British delivery with deliberate phrase pauses for technical breakdowns.',
    src: '/audio/samples/sample_thomas_photon_paced.mp3',
    tone: 'British Analytical, Structured',
  },
  {
    id: 'brian_mentor_paced',
    name: 'Brian (Deep Mentor Paced)',
    category: 'Edge Neural Paced Engine',
    badge: 'American Mentor',
    description: 'Resonant American baritone with natural pauses and warm, authoritative tone.',
    src: '/audio/samples/sample_brian_mentor_paced.mp3',
    tone: 'American Baritone, Paced',
  },
  {
    id: 'andrew',
    name: 'Andrew (Conversational US Neural)',
    category: 'Edge Neural Standard',
    badge: 'Fluid US',
    description: 'Clean US neural model with smooth, conversational flow.',
    src: '/audio/samples/sample_andrew.mp3',
    tone: 'Fluid, US Accent',
  },
  {
    id: 'christopher_mastered',
    name: 'Christopher (Warm Analog Mastered)',
    category: 'Edge Neural Mastered',
    badge: 'Analog Mastered',
    description: 'De-sibilized high frequencies, boosted chest resonance at 220Hz, and smoothed out mechanical harshness.',
    src: '/audio/samples/sample_christopher_mastered.mp3',
    tone: 'Humanized, Warm, Natural',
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
    <div style={{ backgroundColor: '#0B1511', minHeight: '100vh', color: '#E9EEE9' }}>
      <Navbar />
      <main style={{ maxWidth: '920px', margin: '0 auto', padding: '60px 24px 100px' }}>
        <div style={{ marginBottom: '40px', textAlign: 'center' }}>
          <div
            style={{
              fontFamily: 'var(--font-mono, monospace)',
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#D8B45E',
              marginBottom: '10px',
            }}
          >
            Velarion Forex Academy · Narration Engine Audition
          </div>
          <h1
            style={{
              fontFamily: 'var(--font-serif, "Playfair Display", serif)',
              fontSize: '34px',
              fontWeight: 600,
              color: '#F1EBDD',
              margin: '0 0 14px',
              letterSpacing: '-0.02em',
            }}
          >
            Humanized Teacher Voice Audition
          </h1>
          <p style={{ color: '#A9B7AD', fontSize: '15px', maxWidth: '680px', margin: '0 auto', lineHeight: 1.6 }}>
            Listen to our free, open-source neural voices running locally on CPU with zero API costs.
            Compare the <strong style={{ color: '#F1EBDD' }}>Michael</strong> (ICT style mentor) and <strong style={{ color: '#F1EBDD' }}>George</strong> (Photon Trading style mentor) against edge neural models.
          </p>
        </div>

        {/* Highlight Feature Card for Michael and George */}
        <div
          style={{
            background: '#172820',
            border: '1px solid #D8B45E',
            borderRadius: '10px',
            padding: '24px',
            marginBottom: '32px',
            boxShadow: '0 12px 30px rgba(0,0,0,0.3)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
            <span
              style={{
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: '11px',
                fontWeight: 700,
                color: '#0B1511',
                background: '#D8B45E',
                padding: '4px 10px',
                borderRadius: '4px',
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
              }}
            >
              Recommended · Zero API Key Local Neural TTS
            </span>
            <span style={{ fontSize: '12px', color: '#A9B7AD', fontFamily: 'var(--font-mono, monospace)' }}>
              Kokoro ONNX Engine · 82M Parameters
            </span>
          </div>
          <h2
            style={{
              fontFamily: 'var(--font-serif, "Playfair Display", serif)',
              fontSize: '20px',
              color: '#F1EBDD',
              margin: '0 0 8px',
            }}
          >
            Zero-Cost Institutional Audio Synthesis
          </h2>
          <p style={{ fontSize: '13.5px', color: '#A9B7AD', lineHeight: 1.6, margin: 0 }}>
            Because you do not have an ElevenLabs key, we deployed the state-of-the-art open-source <strong>Kokoro ONNX</strong> neural synthesis model directly in the Velarion engine. It runs locally on CPU, producing high-fidelity human vocal weight and natural breath cadences with zero external fees.
          </p>
        </div>

        {/* Voice Samples List */}
        <div style={{ display: 'grid', gap: '16px' }}>
          {SAMPLES.map((sample) => {
            const isCurrent = activeSample === sample.id;
            return (
              <div
                key={sample.id}
                style={{
                  background: isCurrent ? '#1D3228' : '#101D17',
                  border: isCurrent ? '2px solid #D8B45E' : sample.isRecommended ? '1px solid rgba(216, 180, 94, 0.4)' : '1px solid #2A4035',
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
                <div style={{ flex: '1', minWidth: '260px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: '#F1EBDD' }}>
                      {sample.name}
                    </h3>
                    <span
                      style={{
                        fontSize: '11px',
                        fontFamily: 'var(--font-mono, monospace)',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '4px',
                        background: sample.isRecommended ? 'rgba(216, 180, 94, 0.15)' : 'rgba(0, 168, 121, 0.15)',
                        color: sample.isRecommended ? '#D8B45E' : '#00A879',
                        border: sample.isRecommended ? '1px solid rgba(216, 180, 94, 0.4)' : '1px solid rgba(0, 168, 121, 0.4)',
                      }}
                    >
                      {sample.badge}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#D8B45E', marginBottom: '6px', fontFamily: 'var(--font-mono, monospace)' }}>
                    {sample.category} · {sample.tone}
                  </div>
                  <p style={{ fontSize: '13px', color: '#A9B7AD', margin: 0, lineHeight: 1.55 }}>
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
                      padding: '11px 22px',
                      borderRadius: '6px',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: 'none',
                      background: isCurrent ? '#00A879' : '#D8B45E',
                      color: isCurrent ? '#ffffff' : '#0B1511',
                      transition: 'background 0.2s ease, transform 0.1s ease',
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
