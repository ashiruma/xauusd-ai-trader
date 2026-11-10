/**
 * Centralized Web Speech API Voice Coordinator (Singleton).
 * Manages utterance lifecycle, sentence chunk chaining, voice selection,
 * priority interruption (ALERT > LESSON > NORMAL), and Chrome 10s keepalive.
 */

import { splitIntoSentenceChunks } from './text-cleaner';

export type PlaybackState = 'idle' | 'playing' | 'paused';
export type AudioPriority = 'NORMAL' | 'LESSON' | 'ALERT';

export interface SpeakOptions {
  id: string;
  text: string;
  priority?: AudioPriority;
  rate?: number;
  pitch?: number;
  volume?: number;
  onChunkChange?: (chunkIndex: number, totalChunks: number) => void;
  onEnd?: () => void;
  onError?: (err: string) => void;
  onStateChange?: (state: PlaybackState) => void;
}

export interface VoiceManagerState {
  currentId: string | null;
  state: PlaybackState;
  progress: number;
  currentChunk: number;
  totalChunks: number;
}

export type VoiceManagerSubscriber = (state: VoiceManagerState) => void;

class VoiceManager {
  private currentSessionId: number = 0;
  private currentId: string | null = null;
  private currentPriority: AudioPriority = 'NORMAL';
  private state: PlaybackState = 'idle';
  private chunks: string[] = [];
  private currentChunkIndex: number = 0;
  private currentOptions: SpeakOptions | null = null;

  private voices: SpeechSynthesisVoice[] = [];
  private selectedVoice: SpeechSynthesisVoice | null = null;

  // Active utterance reference to protect from V8 garbage collection mid-speech
  private activeUtterances: Set<SpeechSynthesisUtterance> = new Set();

  // Chrome 15-second freeze keepalive interval timer
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;

  // Subscriber callbacks for React state synchronization
  private subscribers: Set<VoiceManagerSubscriber> = new Set();

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.initVoices();
      if (typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
        window.speechSynthesis.onvoiceschanged = () => this.initVoices();
      }
    }
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public getState(): PlaybackState {
    return this.state;
  }

  public getCurrentId(): string | null {
    return this.currentId;
  }

  public getSnapshot(): VoiceManagerState {
    const total = this.chunks.length;
    const progress = total > 0 ? Math.min(100, Math.round(((this.currentChunkIndex + 1) / total) * 100)) : 0;
    return {
      currentId: this.currentId,
      state: this.state,
      progress,
      currentChunk: this.currentChunkIndex + 1,
      totalChunks: total,
    };
  }

  public subscribe(subscriber: VoiceManagerSubscriber): () => void {
    this.subscribers.add(subscriber);
    subscriber(this.getSnapshot());
    return () => {
      this.subscribers.delete(subscriber);
    };
  }

  private notify() {
    const snapshot = this.getSnapshot();
    this.subscribers.forEach((sub) => {
      try {
        sub(snapshot);
      } catch {
        // Ignore subscriber handler errors
      }
    });
    if (this.currentOptions?.onStateChange) {
      this.currentOptions.onStateChange(this.state);
    }
  }

  private initVoices() {
    if (!this.isSupported()) return;
    try {
      this.voices = window.speechSynthesis.getVoices();
      if (this.voices.length > 0) {
        // Preferred natural documentary narrator voices (Microsoft Natural/Neural, Google Studio, Apple Male)
        const preferredPatterns = [
          /guy.*natural/i,
          /christopher.*natural/i,
          /brian.*natural/i,
          /ryan.*natural/i,
          /andrew.*natural/i,
          /natural/i,
          /neural/i,
          /online \(natural\)/i,
          /google uk english male/i,
          /google us english/i,
          /daniel/i,
          /oliver/i,
          /arthur/i,
        ];

        let bestVoice: SpeechSynthesisVoice | null = null;
        for (const pattern of preferredPatterns) {
          const match = this.voices.find(
            (v) => v.lang.startsWith('en') && pattern.test(v.name)
          );
          if (match) {
            bestVoice = match;
            break;
          }
        }

        // Filter out legacy robotic desktop voices (e.g. "Microsoft David Desktop") if alternatives exist
        if (!bestVoice) {
          bestVoice =
            this.voices.find(
              (v) => v.lang.startsWith('en') && !/desktop/i.test(v.name)
            ) ||
            this.voices.find((v) => v.lang.startsWith('en')) ||
            this.voices.find((v) => v.default) ||
            this.voices[0] ||
            null;
        }

        this.selectedVoice = bestVoice;
      }
    } catch {
      // Ignore voice list loading exceptions
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    if (!this.isSupported()) return;

    // Chrome bug workaround: every 10s, pause and immediately resume to keep the speech engine alive
    this.heartbeatInterval = setInterval(() => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      }
    }, 10000);
  }

  private stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Speak input text. Handles chunking, priority interruptions, and sequential playback.
   */
  public speak(options: SpeakOptions): void {
    if (!this.isSupported()) {
      if (options.onError) {
        options.onError('Speech synthesis is not supported on this platform.');
      }
      return;
    }

    const priority = options.priority || 'NORMAL';

    // If currently speaking and new item is an ALERT, interrupt immediately
    if (this.state !== 'idle') {
      if (priority === 'ALERT') {
        this.stop(false);
      } else if (this.currentId === options.id) {
        // Same item already playing -> toggle pause/resume instead
        if (this.state === 'playing') {
          this.pause();
          return;
        } else if (this.state === 'paused') {
          this.resume();
          return;
        }
      } else {
        // Interrupted by another normal or lesson speech
        this.stop(false);
      }
    }

    const chunks = splitIntoSentenceChunks(options.text);
    if (chunks.length === 0) {
      if (options.onEnd) options.onEnd();
      return;
    }

    this.currentSessionId += 1;
    this.currentId = options.id;
    this.currentPriority = priority;
    this.chunks = chunks;
    this.currentChunkIndex = 0;
    this.currentOptions = options;
    this.state = 'playing';

    this.startHeartbeat();
    this.notify();
    this.playCurrentChunk();
  }

  private playCurrentChunk(): void {
    if (!this.isSupported() || this.state !== 'playing') return;

    if (this.currentChunkIndex >= this.chunks.length) {
      this.onFinished();
      return;
    }

    const sessionId = this.currentSessionId;
    const chunkIndex = this.currentChunkIndex;
    const chunkText = this.chunks[this.currentChunkIndex];
    const utterance = new SpeechSynthesisUtterance(chunkText);

    if (this.selectedVoice) {
      utterance.voice = this.selectedVoice;
    }

    utterance.rate = this.currentOptions?.rate || 0.94;
    utterance.pitch = this.currentOptions?.pitch ?? 0.90;
    utterance.volume = this.currentOptions?.volume || 1.0;

    // Retain reference to prevent garbage collection mid-utterance
    this.activeUtterances.add(utterance);

    if (this.currentOptions?.onChunkChange) {
      this.currentOptions.onChunkChange(this.currentChunkIndex, this.chunks.length);
    }
    this.notify();

    utterance.onend = () => {
      this.activeUtterances.delete(utterance);
      if (this.currentSessionId !== sessionId || this.currentChunkIndex !== chunkIndex) {
        return;
      }
      if (this.state === 'playing') {
        this.currentChunkIndex += 1;
        this.playCurrentChunk();
      }
    };

    utterance.onerror = (e) => {
      this.activeUtterances.delete(utterance);
      if (this.currentSessionId !== sessionId || this.currentChunkIndex !== chunkIndex) {
        return;
      }
      if (e.error === 'interrupted' || e.error === 'canceled') {
        return;
      }
      if (this.currentOptions?.onError) {
        this.currentOptions.onError(`Voice playback error: ${e.error}`);
      }
      if (this.state === 'playing') {
        this.currentChunkIndex += 1;
        this.playCurrentChunk();
      }
    };

    window.speechSynthesis.speak(utterance);
  }

  public pause(): void {
    if (!this.isSupported() || this.state !== 'playing') return;
    try {
      window.speechSynthesis.pause();
      this.state = 'paused';
      this.stopHeartbeat();
      this.notify();
    } catch {
      // Ignore pause failure
    }
  }

  public resume(): void {
    if (!this.isSupported() || this.state !== 'paused') return;
    try {
      window.speechSynthesis.resume();
      this.state = 'playing';
      this.startHeartbeat();
      this.notify();
    } catch {
      // Fallback: re-trigger current chunk if browser resume fails
      this.state = 'playing';
      this.playCurrentChunk();
    }
  }

  public stop(notifyEnd: boolean = true): void {
    if (!this.isSupported()) return;

    this.currentSessionId += 1;
    this.stopHeartbeat();
    this.activeUtterances.clear();

    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel error
    }

    const prevOptions = this.currentOptions;

    this.currentId = null;
    this.currentPriority = 'NORMAL';
    this.chunks = [];
    this.currentChunkIndex = 0;
    this.currentOptions = null;
    this.state = 'idle';

    this.notify();

    if (notifyEnd && prevOptions?.onEnd) {
      prevOptions.onEnd();
    }
  }

  public setRate(rate: number): void {
    if (this.currentOptions) {
      this.currentOptions.rate = rate;
    }
  }

  private onFinished(): void {
    this.currentSessionId += 1;
    this.stopHeartbeat();
    this.activeUtterances.clear();

    const prevOptions = this.currentOptions;
    this.currentId = null;
    this.currentPriority = 'NORMAL';
    this.chunks = [];
    this.currentChunkIndex = 0;
    this.currentOptions = null;
    this.state = 'idle';

    this.notify();

    if (prevOptions?.onEnd) {
      prevOptions.onEnd();
    }
  }
}

// Global coordinator singleton
export const voiceManager = new VoiceManager();
