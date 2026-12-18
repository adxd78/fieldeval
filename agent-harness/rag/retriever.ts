import { ENTERPRISE_KB_DOCS, type KnowledgeDoc } from '../kb/docs.ts';

export type RetrieverStrategy = 'basic_keyword' | 'hybrid_bm25_rerank';

export interface RetrievedDocChunk {
  id: string;
  source: string;
  page: number;
  section: string;
  content: string;
  score: number;
}

const STOPWORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'a', 'an', 'of', 'to', 'in', 'for', 'on',
  'with', 'at', 'by', 'from', 'and', 'or', 'as', 'it', 'that', 'this', 'what',
  'how', 'many', 'does', 'do', 'under', 'if', 'be', 'our', 'their', 'which',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff.%$-]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function bigrams(tokens: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    out.push(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return out;
}

/**
 * v1 Baseline Retriever: Naive raw term frequency on body content only, top-2.
 */
function retrieveBasicKeyword(query: string, docs: KnowledgeDoc[], topK: number): RetrievedDocChunk[] {
  const qTokens = tokenize(query);
  if (qTokens.length === 0) return [];

  const scored = docs.map((doc) => {
    const bodyTokens = tokenize(doc.content);
    const bodySet = new Set(bodyTokens);
    let hits = 0;
    for (const qt of qTokens) {
      if (bodySet.has(qt)) hits++;
    }
    const rawScore = hits / Math.max(1, qTokens.length);
    return { doc, score: Number(Math.min(0.99, rawScore).toFixed(2)) };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map(({ doc, score }) => ({
      id: doc.id,
      source: doc.source,
      page: doc.page,
      section: doc.section,
      content: doc.content,
      score,
    }));
}

/**
 * v2 Candidate Retriever: BM25 with IDF weighting + title/section/keyword field boost + bigram rerank.
 */
function retrieveHybridBm25(query: string, docs: KnowledgeDoc[], topK: number): RetrievedDocChunk[] {
  const qTokens = tokenize(query);
  const qBigrams = new Set(bigrams(qTokens));
  if (qTokens.length === 0) return [];

  const N = docs.length;
  const docTokenLists = docs.map((d) => tokenize(`${d.title} ${d.section} ${d.content} ${d.keywords.join(' ')}`));
  const avgLen =
    docTokenLists.reduce((sum, list) => sum + list.length, 0) / Math.max(1, docTokenLists.length);

  // Document frequency
  const df = new Map<string, number>();
  for (const tokens of docTokenLists) {
    for (const unique of new Set(tokens)) {
      df.set(unique, (df.get(unique) ?? 0) + 1);
    }
  }

  const k1 = 1.5;
  const b = 0.75;

  const rawScores = docs.map((doc, idx) => {
    const tokens = docTokenLists[idx];
    const dl = tokens.length;
    const tfMap = new Map<string, number>();
    for (const t of tokens) tfMap.set(t, (tfMap.get(t) ?? 0) + 1);

    let bm25 = 0;
    for (const qt of qTokens) {
      const freq = tfMap.get(qt) ?? 0;
      if (freq === 0) continue;
      const docFreq = df.get(qt) ?? 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      bm25 += idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + (b * dl) / avgLen)));
    }

    // Metadata / keyword / bigram rerank boost
    const metaTokens = new Set(tokenize(`${doc.title} ${doc.section} ${doc.keywords.join(' ')}`));
    let metaHits = 0;
    for (const qt of qTokens) {
      if (metaTokens.has(qt)) metaHits++;
    }

    const docBigrams = new Set(bigrams(tokens));
    let phraseHits = 0;
    for (const bg of qBigrams) {
      if (docBigrams.has(bg)) phraseHits++;
    }

    const totalScore = bm25 + metaHits * 0.65 + phraseHits * 1.1;
    return { doc, totalScore };
  });

  const maxScore = Math.max(...rawScores.map((r) => r.totalScore), 1e-6);

  return rawScores
    .filter((r) => r.totalScore > 0)
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, topK)
    .map(({ doc, totalScore }) => ({
      id: doc.id,
      source: doc.source,
      page: doc.page,
      section: doc.section,
      content: doc.content,
      score: Number(Math.min(0.99, Math.max(0.4, totalScore / maxScore)).toFixed(2)),
    }));
}

export function searchKnowledgeBase(
  query: string,
  strategy: RetrieverStrategy,
  topK?: number
): RetrievedDocChunk[] {
  if (strategy === 'basic_keyword') {
    return retrieveBasicKeyword(query, ENTERPRISE_KB_DOCS, topK ?? 2);
  }
  return retrieveHybridBm25(query, ENTERPRISE_KB_DOCS, topK ?? 4);
}
