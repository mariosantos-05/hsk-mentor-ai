import { afterEach, describe, expect, it } from "vitest";
import { generateHskQuiz, QuizRequestSchema } from "@/lib/ai-teacher";
import { getBrazilExamSchedule } from "@/lib/exams";
import {
  getDailyRotation,
  getLevelStats,
  getTotalVocabularyCount,
  getWordsByLevel,
  searchVocabulary,
} from "@/lib/vocabulary";

describe("HSK 3.0 & 2.0 Vocabulary Corpus", () => {
  it("loads the full HSK 3.0 corpus across Bands 1-6 and Band 7-9", () => {
    const total = getTotalVocabularyCount();
    expect(total).toBeGreaterThanOrEqual(11000);

    const stats = getLevelStats("hsk3");
    expect(stats).toHaveLength(7);
    expect(stats.map((s) => s.level)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(stats[0].count).toBeGreaterThanOrEqual(450);
    expect(stats[6].label).toBe("HSK 7–9");
    expect(stats[6].count).toBeGreaterThanOrEqual(5000);

    // HSK 3.0 mandates same-day speaking starting at Band 3
    expect(stats[0].speakingRequired).toBe(false);
    expect(stats[1].speakingRequired).toBe(false);
    expect(stats[2].speakingRequired).toBe(true);
    expect(stats[6].speakingRequired).toBe(true);
  });

  it("supports toggling to the classic HSK 2.0 6-level taxonomy", () => {
    const stats = getLevelStats("hsk2");
    expect(stats).toHaveLength(6);
    expect(stats.every((s) => s.count > 100)).toBe(true);
  });

  it("returns deterministic daily rotation batches and shuffles cleanly with rotationOffset", () => {
    const first = getDailyRotation({
      level: 3,
      standard: "hsk3",
      dateKey: "2026-12-22",
      count: 8,
      rotationOffset: 0,
    });
    const repeat = getDailyRotation({
      level: 3,
      standard: "hsk3",
      dateKey: "2026-12-22",
      count: 8,
      rotationOffset: 0,
    });
    const nextBatch = getDailyRotation({
      level: 3,
      standard: "hsk3",
      dateKey: "2026-12-22",
      count: 8,
      rotationOffset: 1,
    });

    expect(first.words).toHaveLength(8);
    expect(first.words.map((w) => w.id)).toEqual(repeat.words.map((w) => w.id));
    expect(new Set(first.words.map((w) => w.id)).size).toBe(8);
    expect(first.words.map((w) => w.id)).not.toEqual(nextBatch.words.map((w) => w.id));
  });

  it("searches by Hanzi, tone-stripped Pinyin, and English meaning with pagination", () => {
    const byHanzi = searchVocabulary({ standard: "hsk3", level: "all", query: "学习" });
    expect(byHanzi.total).toBeGreaterThanOrEqual(1);
    expect(byHanzi.items.some((w) => w.hanzi === "学习")).toBe(true);

    const byPlainPinyin = searchVocabulary({ standard: "hsk3", level: 1, query: "xuexi" });
    expect(byPlainPinyin.items.some((w) => w.hanzi === "学习")).toBe(true);

    const byEnglish = searchVocabulary({
      standard: "hsk3",
      level: 1,
      query: "study",
      page: 1,
      pageSize: 10,
    });
    expect(byEnglish.items.length).toBeLessThanOrEqual(10);
    expect(byEnglish.total).toBeGreaterThanOrEqual(1);
  });
});

describe("AI Exam Teacher Agent ($0 Corpus Engine + Zod Validation)", () => {
  const originalGeminiKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalGeminiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalGeminiKey;
    }
  });

  it("validates quiz request payloads strictly via Zod", () => {
    const valid = QuizRequestSchema.safeParse({
      level: 4,
      standard: "hsk3",
      focus: "mixed",
      count: 5,
    });
    expect(valid.success).toBe(true);

    const invalidLevel = QuizRequestSchema.safeParse({ level: 9, count: 5 });
    expect(invalidLevel.success).toBe(false);

    const invalidCount = QuizRequestSchema.safeParse({ level: 3, count: 50 });
    expect(invalidCount.success).toBe(false);
  });

  it("generates well-formed 4-option questions and prioritizes weak words in $0 fallback mode", async () => {
    delete process.env.GEMINI_API_KEY;
    const band3Words = getWordsByLevel(3, "hsk3");
    const targetWeakIds = band3Words.slice(0, 2).map((w) => w.id);

    const session = await generateHskQuiz({
      level: 3,
      standard: "hsk3",
      focus: "mixed",
      count: 6,
      weakWordIds: targetWeakIds,
    });

    expect(session.provider).toBe("corpus_deterministic");
    expect(session.questions).toHaveLength(6);

    const generatedTargetIds = new Set(session.questions.map((q) => q.targetWordId));
    for (const weakId of targetWeakIds) {
      expect(generatedTargetIds.has(weakId)).toBe(true);
    }

    for (const q of session.questions) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThanOrEqual(3);
      expect(q.explanation.length).toBeGreaterThan(10);
      expect(q.studyTip.length).toBeGreaterThan(10);
      if (q.type === "context") {
        expect(q.chineseSentence).toContain("____");
      }
    }
  });

  it("respects single-focus modes (context, meaning, pinyin)", async () => {
    delete process.env.GEMINI_API_KEY;
    for (const focus of ["context", "meaning", "pinyin"] as const) {
      const session = await generateHskQuiz({
        level: 4,
        standard: "hsk3",
        focus,
        count: 3,
        weakWordIds: [],
      });
      expect(session.questions.every((q) => q.type === focus)).toBe(true);
    }
  });
});

describe("Brazil HSK 3.0 Exam Radar", () => {
  it("computes upcoming 2027 dates, countdowns, and Paper/iBT registration statuses accurately", () => {
    const referenceDate = new Date("2026-12-22T15:00:00Z");
    const schedule = getBrazilExamSchedule({ now: referenceDate, onlyUpcoming: true });

    expect(schedule.calendarYear).toBe(2027);
    expect(schedule.dates.length).toBeGreaterThanOrEqual(12);
    expect(schedule.nextExam).not.toBeNull();

    // For 2027-01-09 on 2026-12-22: paper deadline (2026-12-13) is closed, iBT (2026-12-30) is closing_soon
    const janSitting = schedule.dates.find((d) => d.id === "hsk-2027-01-09");
    expect(janSitting).toBeDefined();
    expect(janSitting?.paperStatus).toBe("closed");
    expect(janSitting?.ibtStatus).toBe("closing_soon");
    expect(janSitting?.daysUntilExam).toBeGreaterThan(0);

    // HSK 7-9 computer-only sittings have unavailable paper registration
    const advSitting = schedule.dates.find((d) => d.id === "hsk-2027-05-23-adv");
    expect(advSitting?.paperStatus).toBe("unavailable");
    expect(advSitting?.ibtStatus).toBe("open");
  });

  it("filters Brazilian Confucius Institute test centers by state (including UnB in DF)", () => {
    const allCenters = getBrazilExamSchedule({ stateFilter: "ALL" });
    expect(allCenters.brazilCenters.length).toBeGreaterThanOrEqual(14);

    const dfOnly = getBrazilExamSchedule({ stateFilter: "DF" });
    expect(dfOnly.brazilCenters).toHaveLength(1);
    expect(dfOnly.brazilCenters[0].city).toBe("Brasília");
    expect(dfOnly.brazilCenters[0].name).toContain("UnB");
  });
});
