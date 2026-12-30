import type {
  AccessGateSensitivity,
  CloseFriendGateSecretBundle,
} from '../src/types/accessGate.ts';

export type StageOneMethod = 'exact' | 'variant' | 'keyword' | 'fuzzy' | 'none';

export interface StageOneMatchResult {
  matched: boolean;
  method: StageOneMethod;
  score: number;
  reason: string;
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'is', 'was',
  'were', 'are', 'my', 'his', 'our', 'we', 'he', 'she', 'it', 'that', 'this', 'with',
  'from', 'by', 'ko', 'ma', 'lai', 'le', 'ra', 'ni', 'ta', 'chai', 'ho', 'thiyo',
]);

/**
 * Normalize English, Romanized Nepali, and Devanagari text for fair comparison.
 * Preserves Devanagari Unicode code points (\u0900-\u097F).
 */
export function normalizeGateAnswer(raw: string): string {
  return raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\u0900-\u097F\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Soft phonetic fold for common Romanized Nepali spelling variations
 * (e.g. "koteshwor" vs "koteswor", "pokhara" vs "pokhura", "birendra" vs "birendr").
 */
export function foldPhoneticAscii(normalized: string): string {
  if (/[\u0900-\u097F]/.test(normalized)) {
    return normalized;
  }
  return normalized
    .replace(/sh/g, 's')
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/chh/g, 'c')
    .replace(/ch/g, 'c')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/w/g, 'v')
    .replace(/(.)\1+/g, '$1');
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function stringSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  const dist = levenshteinDistance(a, b);
  return Math.max(0, 1 - dist / maxLen);
}

function tokenizeContentWords(normalized: string): string[] {
  return normalized
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t));
}

function getThresholds(sensitivity: AccessGateSensitivity): {
  fuzzyDirect: number;
  fuzzyPhonetic: number;
  keywordRatio: number;
} {
  if (sensitivity === 'strict') {
    return { fuzzyDirect: 0.9, fuzzyPhonetic: 0.92, keywordRatio: 1 };
  }
  if (sensitivity === 'generous') {
    return { fuzzyDirect: 0.72, fuzzyPhonetic: 0.76, keywordRatio: 0.5 };
  }
  return { fuzzyDirect: 0.8, fuzzyPhonetic: 0.84, keywordRatio: 0.67 };
}

function matchesToken(userTokens: string[], targetToken: string, minSim: number): boolean {
  const targetFolded = foldPhoneticAscii(targetToken);
  for (const tok of userTokens) {
    if (tok === targetToken) return true;
    const tokFolded = foldPhoneticAscii(tok);
    if (tokFolded === targetFolded && targetFolded.length >= 2) return true;
    if (targetToken.length >= 4 && tok.length >= 4 && stringSimilarity(tok, targetToken) >= minSim) {
      return true;
    }
  }
  return false;
}

/**
 * Stage 1 deterministic matcher: exact -> variant -> keyword coverage -> fuzzy typo match.
 * Never reveals the expected answer or keywords in returned reasons.
 */
export function evaluateStageOneAnswer(
  submittedRaw: string,
  secret: CloseFriendGateSecretBundle,
): StageOneMatchResult {
  const userNorm = normalizeGateAnswer(submittedRaw);
  if (!userNorm) {
    return {
      matched: false,
      method: 'none',
      score: 0,
      reason: 'Please enter an answer to verify access.',
    };
  }

  const primaryNorm = normalizeGateAnswer(secret.primaryAnswer);
  const variantsNorm = (secret.acceptedVariants || [])
    .map((v) => normalizeGateAnswer(v))
    .filter(Boolean);
  const keywordsNorm = (secret.keywords || [])
    .map((k) => normalizeGateAnswer(k))
    .filter(Boolean);

  // 1. Exact primary answer
  if (primaryNorm && userNorm === primaryNorm) {
    return {
      matched: true,
      method: 'exact',
      score: 1,
      reason: 'Answer matched the saved memory.',
    };
  }

  // 2. Exact accepted variant
  if (variantsNorm.some((v) => v === userNorm)) {
    return {
      matched: true,
      method: 'variant',
      score: 0.98,
      reason: 'Answer matched an accepted variation of the saved memory.',
    };
  }

  const thresholds = getThresholds(secret.sensitivity || 'balanced');
  const userFolded = foldPhoneticAscii(userNorm);
  const allCandidates = [primaryNorm, ...variantsNorm].filter(Boolean);

  // 3. Whole-string fuzzy & phonetic similarity (strict/balanced/generous)
  let bestScore = 0;
  for (const cand of allCandidates) {
    const directSim = stringSimilarity(userNorm, cand);
    const phoneticSim = stringSimilarity(userFolded, foldPhoneticAscii(cand));
    const combined = Math.max(directSim, phoneticSim);
    if (combined > bestScore) bestScore = combined;

    if (cand.length >= 3 && (directSim >= thresholds.fuzzyDirect || phoneticSim >= thresholds.fuzzyPhonetic)) {
      return {
        matched: true,
        method: 'fuzzy',
        score: Number(combined.toFixed(3)),
        reason: 'Answer closely matched the saved memory.',
      };
    }

    // Substring containment for concise multi-word answers (prevent tiny 1-2 char false positives)
    if (
      cand.length >= 4 &&
      userNorm.length >= cand.length &&
      (userNorm.includes(cand) || (secret.sensitivity !== 'strict' && userFolded.includes(foldPhoneticAscii(cand))))
    ) {
      // Ensure word-boundary containment on ASCII strings
      const isAscii = /^[a-z0-9\s]+$/.test(cand);
      const boundaryHit = isAscii
        ? new RegExp(`(?:^|\\s)${cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s|$)`).test(userNorm)
        : userNorm.includes(cand);
      if (boundaryHit) {
        return {
          matched: true,
          method: 'fuzzy',
          score: Math.max(bestScore, 0.9),
          reason: 'Answer contained the expected memory detail.',
        };
      }
    }
  }

  // 4. Keyword coverage check
  const userTokens = tokenizeContentWords(userNorm);
  if (keywordsNorm.length > 0 && userTokens.length > 0) {
    let matchedCount = 0;
    for (const kw of keywordsNorm) {
      const kwTokens = tokenizeContentWords(kw);
      if (kwTokens.length === 0) continue;
      if (kwTokens.length === 1) {
        if (matchesToken(userTokens, kwTokens[0], thresholds.fuzzyDirect)) {
          matchedCount += 1;
        }
      } else {
        const hits = kwTokens.filter((t) => matchesToken(userTokens, t, thresholds.fuzzyDirect)).length;
        if (hits >= kwTokens.length) matchedCount += 1;
      }
    }
    const ratio = matchedCount / keywordsNorm.length;
    if (ratio > bestScore) bestScore = ratio;
    if (ratio >= thresholds.keywordRatio && matchedCount >= 1) {
      return {
        matched: true,
        method: 'keyword',
        score: Number(Math.max(ratio, 0.82).toFixed(3)),
        reason: 'Answer included the key details from the saved memory.',
      };
    }
  }

  return {
    matched: false,
    method: 'none',
    score: Number(bestScore.toFixed(3)),
    reason:
      'That answer did not closely match the memory saved for this content, so the private layer remains hidden.',
  };
}
