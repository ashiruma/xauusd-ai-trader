'use client';

import { useVoiceReaderContext, VoiceReaderContextValue } from '@/components/providers/VoiceReaderProvider';

/**
 * Reusable hook for Web Speech API playback controls.
 * Integrates directly with the centralized VoiceManager coordinator.
 */
export function useVoiceReader(): VoiceReaderContextValue {
  return useVoiceReaderContext();
}
