/**
 * Deterministic tokenisation — the single rule behind the L1 inverted index.
 *
 * Mirror of `openmemory/src/openmemory/tokens.py`. Both hosts compute terms with this
 * exact algorithm, which is why the index is a plain table (`info_term`) instead of
 * SQLite FTS5: FTS5 availability depends on build flags (stdlib `sqlite3` usually has
 * it, `node:sqlite` makes no promise), and "the index works on one host and not the
 * other" is precisely what a shared database cannot tolerate.
 *
 * Rules (change both sides or neither)
 * ===================================
 * 1. Lowercase everything.
 * 2. **Latin / digits**: every run of `[a-z0-9_]` of length >= 2 is a term.
 * 3. **CJK**: every run of U+4E00–U+9FFF is split into overlapping 2-grams; a
 *    single-character run is its own term.
 * 4. Deduplicate, preserving first-seen order (a term is indexed once per document).
 *
 * Order matters: all Latin terms (in text order) come first, then all CJK terms.
 * `tests/fixtures/seed.json` pins the cases both sides must reproduce.
 */

const LATIN_RE = /[a-z0-9_]{2,}/g;
const CJK_RE = /[\u4e00-\u9fff]+/g;

/**
 * Terms dropped at *query* time (never at index time).
 *
 * They are too common to discriminate; dropping them keeps the "how many query terms
 * did this hit" score from collapsing to a constant. Mirrors `tokens.STOPWORDS`.
 */
export const STOPWORDS: ReadonlySet<string> = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "you",
  "are",
  "was",
  "not",
  "but",
  "它",
  "我们",
]);

/** Split text into terms (deduplicated, order preserved). */
export function tokenize(text: string): string[] {
  if (!text) return [];
  const low = text.toLowerCase();
  const out: string[] = [];
  const seen = new Set<string>();

  const push = (term: string): void => {
    if (seen.has(term)) return;
    seen.add(term);
    out.push(term);
  };

  for (const match of low.matchAll(LATIN_RE)) {
    push(match[0]);
  }
  for (const match of low.matchAll(CJK_RE)) {
    // Array.from: Python slices by code point; strings are indexed by UTF-16 unit.
    // The CJK ranges are all BMP, but keeping the rule identical is cheaper than
    // reasoning about which characters can appear here in the future.
    const run = Array.from(match[0]);
    if (run.length === 1) {
      push(run[0] as string);
      continue;
    }
    for (let index = 0; index < run.length - 1; index += 1) {
      push(`${run[index]}${run[index + 1]}`);
    }
  }
  return out;
}

/** Query-side tokenisation: `tokenize` with stopwords removed. */
export function queryTerms(text: string): string[] {
  return tokenize(text).filter((term) => !STOPWORDS.has(term));
}
