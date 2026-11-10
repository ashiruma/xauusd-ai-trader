/**
 * Text Cleaner and Sentence Chunker for Web Speech API Synthesis.
 * Strips markdown, emojis, URLs, normalizes financial figures,
 * and splits text into short sentence chunks (150-200 chars) to prevent
 * Chromium 15-second speech synthesis freeze.
 */

export interface TextChunk {
  text: string;
  index: number;
}

/**
 * Remove markdown syntax, URLs, unicode emojis, and format financial numbers for natural speech.
 */
export function cleanSpeechText(input: string): string {
  if (!input) return '';

  return input
    // Remove markdown code blocks and inline code
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    // Remove HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Convert markdown links: [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove bare URLs
    .replace(/https?:\/\/\S+/g, '')
    // Remove markdown header hashes, bold/italic asterisks, blockquotes, tildes
    .replace(/[*_#~>]/g, ' ')
    // Replace markdown list bullets with natural pauses
    .replace(/^\s*[-+*]\s+/gm, ' ')
    // Remove unicode emojis and pictographs
    .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/gu, '')
    // Expand currency figures: $2,650.50 -> 2650 dollars and 50 cents
    .replace(/\$([0-9,]+(?:\.[0-9]{2})?)/g, (_match, rawAmount) => {
      const amount = rawAmount.replace(/,/g, '');
      const parts = amount.split('.');
      if (parts.length === 2 && parts[1] !== '00') {
        return `${parts[0]} dollars and ${parts[1]} cents`;
      }
      return `${parts[0]} dollars`;
    })
    // Replace abbreviations and arrows
    .replace(/&rarr;|->|-->/g, ' to ')
    .replace(/&larr;|<-|<--/g, ' from ')
    .replace(/&amp;/g, ' and ')
    .replace(/&bull;/g, ' ')
    // Normalize consecutive whitespace
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Split text into natural sentence or clause chunks capped at maxChunkLength (default 180 chars).
 * Chromium browsers silently drop speech synthesis utterances exceeding ~15 seconds.
 * Chunking into 150-180 character units ensures reliable playback.
 */
export function splitIntoSentenceChunks(text: string, maxChunkLength = 180): string[] {
  const cleaned = cleanSpeechText(text);
  if (!cleaned) return [];
  if (cleaned.length <= maxChunkLength) return [cleaned];

  // Match sentences ending in punctuation or end of string (non-backtracking)
  const rawSentences = cleaned.match(/[^.!?:]+(?:[.!?:]+|$)/g) || [cleaned];
  const chunks: string[] = [];
  let currentChunk = '';

  for (const sentence of rawSentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if (currentChunk.length + trimmed.length + 1 <= maxChunkLength) {
      currentChunk = currentChunk ? `${currentChunk} ${trimmed}` : trimmed;
    } else {
      if (currentChunk) {
        chunks.push(currentChunk);
      }
      if (trimmed.length > maxChunkLength) {
        // Split extra-long sentence across comma or word boundaries
        const words = trimmed.split(' ');
        let subChunk = '';
        for (const word of words) {
          if (subChunk.length + word.length + 1 <= maxChunkLength) {
            subChunk = subChunk ? `${subChunk} ${word}` : word;
          } else {
            if (subChunk) chunks.push(subChunk);
            subChunk = word;
          }
        }
        currentChunk = subChunk;
      } else {
        currentChunk = trimmed;
      }
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk);
  }

  return chunks;
}
