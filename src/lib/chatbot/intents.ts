import { KNOWLEDGE, KNOWLEDGE_FALLBACK, matchKnowledge } from './knowledge';

export interface Intent {
  name: string;
  keywords: string[];
  response: string;
  quickReplies: string[];
  /** Stable knowledge topic id (absent on the fallback). */
  topic?: string;
  /** 0–1 score from the deterministic matcher. */
  confidence?: number;
}

/**
 * Knowledge-backed rule engine. It never claims to have performed an action —
 * it answers questions and points at the real authenticated flows. When no
 * topic is confident it offers a complaint or a human instead of guessing.
 */
export const FALLBACK: Intent = {
  name: KNOWLEDGE_FALLBACK.name,
  keywords: [],
  response: KNOWLEDGE_FALLBACK.response,
  quickReplies: KNOWLEDGE_FALLBACK.quickReplies,
};

/** Catalogue in the original Intent shape, kept for consumers that list topics. */
export const INTENTS: Intent[] = KNOWLEDGE.map((entry) => ({
  name: entry.name,
  keywords: entry.keywords,
  response: entry.answer,
  quickReplies: entry.quickReplies ?? FALLBACK.quickReplies,
  topic: entry.id,
}));

export interface DetailedIntent extends Intent {
  link?: { label: string; href: string };
  category?: string;
}

export function matchIntentDetailed(input: string): DetailedIntent {
  const match = matchKnowledge(input);
  if (!match) return { ...FALLBACK };
  const { entry, confidence } = match;
  return {
    name: entry.name,
    keywords: entry.keywords,
    response: entry.answer,
    quickReplies: entry.quickReplies ?? FALLBACK.quickReplies,
    topic: entry.id,
    confidence,
    link: entry.link,
    category: entry.category,
  };
}

export function matchIntent(input: string): Intent {
  return matchIntentDetailed(input);
}
