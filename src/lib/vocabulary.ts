import rawVocab from "@/data/hsk-vocabulary.json";
import type { HskLevel, HskStandard, VocabEntry } from "@/lib/types";

const VOCABULARY: VocabEntry[] = rawVocab as VocabEntry[];

export const HSK3_BAND_INFO: Record<
  HskLevel,
  { label: string; badge: string; cefr: string; speakingRequired: boolean; focus: string }
> = {
  1: {
    label: "HSK 1",
    badge: "Band 1 · Elementary",
    cefr: "A1",
    speakingRequired: false,
    focus: "Everyday greetings, numbers, family, and basic daily routines.",
  },
  2: {
    label: "HSK 2",
    badge: "Band 2 · Elementary+",
    cefr: "A2",
    speakingRequired: false,
    focus: "Travel, shopping, schedules, and simple connected dialogues.",
  },
  3: {
    label: "HSK 3",
    badge: "Band 3 · Intermediate",
    cefr: "B1",
    speakingRequired: true,
    focus: "Study, work, opinions, and mandatory same-day HSK 3 Speaking.",
  },
  4: {
    label: "HSK 4",
    badge: "Band 4 · Upper-Intermediate",
    cefr: "B2",
    speakingRequired: true,
    focus: "University admission benchmark, nuanced arguments, and fluent reading.",
  },
  5: {
    label: "HSK 5",
    badge: "Band 5 · Advanced",
    cefr: "C1",
    speakingRequired: true,
    focus: "Academic texts, news media, formal writing, and structured oral responses.",
  },
  6: {
    label: "HSK 6",
    badge: "Band 6 · Proficient",
    cefr: "C1+",
    speakingRequired: true,
    focus: "Idiomatic comprehension, summary writing, and professional discourse.",
  },
  7: {
    label: "HSK 7–9",
    badge: "Bands 7–9 · Mastery",
    cefr: "C2",
    speakingRequired: true,
    focus: "Single 200-min computer exam with advanced translation & academic synthesis.",
  },
};

export function getWordsByLevel(level: HskLevel, standard: HskStandard = "hsk3"): VocabEntry[] {
  if (standard === "hsk2") {
    const capped = Math.min(level, 6);
    return VOCABULARY.filter((w) => w.hsk2 === capped);
  }
  return VOCABULARY.filter((w) => w.hsk3 === level);
}

export function getLevelStats(standard: HskStandard = "hsk3"): Array<{
  level: HskLevel;
  label: string;
  count: number;
  cefr: string;
  speakingRequired: boolean;
}> {
  const levels: HskLevel[] = standard === "hsk3" ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6];
  return levels.map((lvl) => ({
    level: lvl,
    label: HSK3_BAND_INFO[lvl].label,
    count: getWordsByLevel(lvl, standard).length,
    cefr: HSK3_BAND_INFO[lvl].cefr,
    speakingRequired: HSK3_BAND_INFO[lvl].speakingRequired,
  }));
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically selects a daily rotating batch of words for a given ISO date, level, and offset.
 * Using `rotationOffset > 0` lets learners cycle through extra batches on the same day.
 */
export function getDailyRotation(params: {
  level: HskLevel;
  standard: HskStandard;
  dateKey: string;
  count?: number;
  rotationOffset?: number;
}): {
  dateKey: string;
  level: HskLevel;
  standard: HskStandard;
  totalInLevel: number;
  rotationOffset: number;
  words: VocabEntry[];
} {
  const { level, standard, dateKey, count = 8, rotationOffset = 0 } = params;
  const pool = getWordsByLevel(level, standard);
  if (pool.length === 0) {
    return {
      dateKey,
      level,
      standard,
      totalInLevel: 0,
      rotationOffset,
      words: [],
    };
  }

  const seed = hashSeed(`${dateKey}:${standard}:${level}:${rotationOffset}`);
  const rng = mulberry32(seed);
  const indices = Array.from({ length: pool.length }, (_, i) => i);

  // Partial Fisher-Yates shuffle for O(count) selection
  const target = Math.min(count, pool.length);
  const selected: VocabEntry[] = [];
  for (let i = 0; i < target; i++) {
    const j = i + Math.floor(rng() * (indices.length - i));
    [indices[i], indices[j]] = [indices[j], indices[i]];
    selected.push(pool[indices[i]]);
  }

  return {
    dateKey,
    level,
    standard,
    totalInLevel: pool.length,
    rotationOffset,
    words: selected,
  };
}

export function searchVocabulary(params: {
  standard: HskStandard;
  level?: HskLevel | "all";
  query?: string;
  page?: number;
  pageSize?: number;
}): {
  items: VocabEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
} {
  const { standard, level = "all", query = "", page = 1, pageSize = 24 } = params;
  const normalizedQuery = query.trim().toLowerCase();

  let filtered =
    level === "all"
      ? VOCABULARY.filter((w) => (standard === "hsk3" ? w.hsk3 !== null : w.hsk2 !== null))
      : getWordsByLevel(level, standard);

  if (normalizedQuery) {
    const compactQuery = normalizedQuery.replace(/\s+/g, "");
    filtered = filtered.filter(
      (w) =>
        w.hanzi.includes(normalizedQuery) ||
        w.traditional.includes(normalizedQuery) ||
        w.pinyin.toLowerCase().includes(normalizedQuery) ||
        w.pinyinPlain.includes(normalizedQuery) ||
        (compactQuery.length > 0 && w.pinyinPlain.replace(/\s+/g, "").includes(compactQuery)) ||
        w.meanings.some((m) => m.toLowerCase().includes(normalizedQuery))
    );
  }

  const total = filtered.length;
  const safePageSize = Math.min(Math.max(pageSize, 6), 60);
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const start = (safePage - 1) * safePageSize;

  return {
    items: filtered.slice(start, start + safePageSize),
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
  };
}

export function getTotalVocabularyCount(): number {
  return VOCABULARY.length;
}
