type Answer<T> = { data: T; dataAt: number };

const KEEP_MS = 5 * 60 * 1000;
const kept = new Map<string, { at: number; answer: Promise<Answer<unknown>> }>();

/**
 * When AniList refuses the server: the small built-in catalog, dated 0 so that the browser replaces it at once.
 * The answer is the same for every visitor: kept five minutes under `key`, so that only one of them waits for it.
 */
export function orCatalog<T>(key: string, load: (strict: boolean) => Promise<T>): Promise<Answer<T>> {
  const found = kept.get(key);
  if (found && Date.now() - found.at < KEEP_MS) return found.answer as Promise<Answer<T>>;
  const answer = ask(load);
  kept.set(key, { at: Date.now(), answer });
  answer.catch(() => kept.delete(key));
  return answer;
}

async function ask<T>(load: (strict: boolean) => Promise<T>): Promise<Answer<T>> {
  try {
    // On Render, an answer can only be an old one kept since the build: its real age is unknown
    return { data: await load(true), dataAt: process.env.RENDER ? 0 : Date.now() };
  } catch {
    return { data: await load(false), dataAt: 0 };
  }
}
