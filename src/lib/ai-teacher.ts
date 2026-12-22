import crypto from "node:crypto";
import { z } from "zod";
import type {
  HskLevel,
  HskStandard,
  QuestionFocus,
  QuizQuestion,
  QuizSessionResponse,
  VocabEntry,
} from "@/lib/types";
import { getWordsByLevel, HSK3_BAND_INFO } from "@/lib/vocabulary";

export const QuizRequestSchema = z.object({
  level: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
    z.literal(7),
  ]),
  standard: z.enum(["hsk3", "hsk2"]).default("hsk3"),
  focus: z.enum(["mixed", "meaning", "pinyin", "context"]).default("mixed"),
  count: z.number().int().min(3).max(10).default(5),
  weakWordIds: z.array(z.string()).max(40).optional().default([]),
});

const LlmQuestionSchema = z.object({
  type: z.enum(["meaning", "pinyin", "context"]),
  targetHanzi: z.string().min(1),
  prompt: z.string().min(6),
  chineseSentence: z.string().optional(),
  options: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1), z.string().min(1)]),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(8),
  studyTip: z.string().min(5),
});

const LlmQuizBatchSchema = z.object({
  questions: z.array(LlmQuestionSchema).min(1),
});

function pickRandom<T>(arr: T[], count: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

function pickDistractors(target: VocabEntry, pool: VocabEntry[], count = 3): VocabEntry[] {
  const samePos = pool.filter(
    (w) =>
      w.id !== target.id &&
      w.meanings[0]?.toLowerCase() !== target.meanings[0]?.toLowerCase() &&
      w.pinyin !== target.pinyin &&
      w.pos.some((p) => target.pos.includes(p))
  );
  const fallback = pool.filter(
    (w) =>
      w.id !== target.id &&
      w.meanings[0]?.toLowerCase() !== target.meanings[0]?.toLowerCase() &&
      w.pinyin !== target.pinyin
  );

  const chosen = pickRandom(samePos, count);
  if (chosen.length < count) {
    const ids = new Set(chosen.map((c) => c.id));
    for (const candidate of pickRandom(fallback, count * 2)) {
      if (!ids.has(candidate.id)) {
        chosen.push(candidate);
        ids.add(candidate.id);
        if (chosen.length === count) break;
      }
    }
  }
  return chosen;
}

function buildContextSentence(word: VocabEntry): { sentence: string; translationHint: string } {
  const primaryPos = word.pos[0] ?? "";
  const meaning = word.meanings[0];

  if (primaryPos.startsWith("v")) {
    return {
      sentence: "在准备HSK 3.0考试时，我们经常需要____这个重要的内容。",
      translationHint: `Verb meaning "${meaning}" fits after 需要 (need to).`,
    };
  }
  if (primaryPos.startsWith("a")) {
    return {
      sentence: "老师认为这篇文章的表达方式非常____，值得仔细学习。",
      translationHint: `Adjective meaning "${meaning}" fits naturally after 非常 (very).`,
    };
  }
  if (primaryPos.startsWith("d") || primaryPos.startsWith("p") || primaryPos.startsWith("c")) {
    return {
      sentence: "她每天坚持复习生词，____在模拟考试中取得了很好的成绩。",
      translationHint: `Connector/adverb meaning "${meaning}" links the two clauses.`,
    };
  }
  return {
    sentence: "在今天的中文课上，老师重点讲解了关于“____”的用法和例句。",
    translationHint: `The noun/expression meaning "${meaning}" completes the lesson topic.`,
  };
}

function buildDeterministicQuestion(
  target: VocabEntry,
  pool: VocabEntry[],
  qType: "meaning" | "pinyin" | "context",
  index: number,
  level: HskLevel
): QuizQuestion {
  const distractors = pickDistractors(target, pool, 3);
  const bandMeta = HSK3_BAND_INFO[level];

  if (qType === "pinyin") {
    const rawOptions = [target.pinyin, ...distractors.map((d) => d.pinyin)];
    const shuffled = pickRandom(rawOptions, 4) as [string, string, string, string];
    const correctIndex = shuffled.indexOf(target.pinyin);
    return {
      id: `q_${index + 1}_${target.id}`,
      type: "pinyin",
      targetWordId: target.id,
      targetHanzi: target.hanzi,
      targetPinyin: target.pinyin,
      prompt: `Select the exact Pinyin pronunciation and tone marks for 「${target.hanzi}」 (${target.meanings[0]}):`,
      options: shuffled,
      correctIndex,
      explanation: `「${target.hanzi}」 is read "${target.pinyin}" and means "${target.meanings.join("; ")}".`,
      studyTip: bandMeta.speakingRequired
        ? `HSK 3.0 ${bandMeta.label} includes mandatory same-day speaking—read "${target.pinyin}" aloud twice to lock in tones.`
        : `Pay close attention to the tone contour in "${target.pinyin}" and radical 「${target.radical || "—"}」.`,
    };
  }

  if (qType === "context") {
    const ctx = buildContextSentence(target);
    const rawOptions = [
      `${target.hanzi} (${target.pinyin})`,
      ...distractors.map((d) => `${d.hanzi} (${d.pinyin})`),
    ];
    const correctLabel = `${target.hanzi} (${target.pinyin})`;
    const shuffled = pickRandom(rawOptions, 4) as [string, string, string, string];
    const correctIndex = shuffled.indexOf(correctLabel);
    return {
      id: `q_${index + 1}_${target.id}`,
      type: "context",
      targetWordId: target.id,
      targetHanzi: target.hanzi,
      targetPinyin: target.pinyin,
      prompt: `Choose the ${bandMeta.label} word meaning "${target.meanings[0]}" that best completes the sentence:`,
      chineseSentence: ctx.sentence,
      options: shuffled,
      correctIndex,
      explanation: `${ctx.translationHint} 「${target.hanzi}」 (${target.pinyin}) = ${target.meanings.join("; ")}.`,
      studyTip: `In HSK 3.0 reading cloze tasks, check the part of speech (${target.pos.join(", ") || "vocab"}) around the blank first.`,
    };
  }

  const rawOptions = [target.meanings[0], ...distractors.map((d) => d.meanings[0])];
  const shuffled = pickRandom(rawOptions, 4) as [string, string, string, string];
  const correctIndex = shuffled.indexOf(target.meanings[0]);
  return {
    id: `q_${index + 1}_${target.id}`,
    type: "meaning",
    targetWordId: target.id,
    targetHanzi: target.hanzi,
    targetPinyin: target.pinyin,
    prompt: `What is the best meaning of 「${target.hanzi}」 (${target.pinyin}) in ${bandMeta.label}?`,
    options: shuffled,
    correctIndex,
    explanation: `「${target.hanzi}」 (${target.pinyin}) means: ${target.meanings.join("; ")}. Radical: 「${target.radical || "—"}」.`,
    studyTip: `Notice the radical 「${target.radical || "—"}」—grouping ${bandMeta.label} characters by radical accelerates recall.`,
  };
}

async function tryGeminiGeneration(
  targets: VocabEntry[],
  level: HskLevel,
  standard: HskStandard,
  focus: QuestionFocus
): Promise<QuizQuestion[] | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const bandLabel = HSK3_BAND_INFO[level].label;
  const wordSummary = targets.map((w) => ({
    hanzi: w.hanzi,
    pinyin: w.pinyin,
    meanings: w.meanings,
    pos: w.pos,
  }));

  const promptText = [
    `You are an expert Mandarin Chinese HSK 3.0 (${bandLabel}, standard=${standard}) exam coach.`,
    `Create exactly ${targets.length} authentic multiple-choice HSK exam questions—one for each target word below.`,
    `Question focus mode: "${focus}". If "mixed", vary across "meaning", "pinyin", and "context" (with natural, idiomatic HSK ${bandLabel} Chinese fill-in-the-blank sentences using ____).`,
    `Return ONLY valid JSON matching: {"questions": [{"type": "meaning"|"pinyin"|"context", "targetHanzi": string, "prompt": string, "chineseSentence"?: string, "options": [string, string, string, string], "correctIndex": 0|1|2|3, "explanation": string, "studyTip": string}]}.`,
    `Target words: ${JSON.stringify(wordSummary)}`,
  ].join("\n");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: "application/json",
        },
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    const parsed = LlmQuizBatchSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) return null;

    const byHanzi = new Map(targets.map((w) => [w.hanzi, w]));
    return parsed.data.questions.map((q, idx) => {
      const matched = byHanzi.get(q.targetHanzi) ?? targets[idx % targets.length];
      return {
        id: `ai_${idx + 1}_${matched.id}`,
        type: q.type,
        targetWordId: matched.id,
        targetHanzi: matched.hanzi,
        targetPinyin: matched.pinyin,
        prompt: q.prompt,
        chineseSentence: q.chineseSentence,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        studyTip: q.studyTip,
      };
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateHskQuiz(input: z.infer<typeof QuizRequestSchema>): Promise<QuizSessionResponse> {
  const pool = getWordsByLevel(input.level, input.standard);
  const weakSet = new Set(input.weakWordIds);

  const prioritizedWeak = pool.filter((w) => weakSet.has(w.id));
  const remaining = pool.filter((w) => !weakSet.has(w.id));

  const targets = [
    ...pickRandom(prioritizedWeak, Math.min(prioritizedWeak.length, input.count)),
    ...pickRandom(remaining, Math.max(0, input.count - prioritizedWeak.length)),
  ].slice(0, input.count);

  const aiQuestions = await tryGeminiGeneration(targets, input.level, input.standard, input.focus);
  if (aiQuestions && aiQuestions.length > 0) {
    return {
      sessionId: `quiz_${crypto.randomBytes(6).toString("hex")}`,
      level: input.level,
      standard: input.standard,
      focus: input.focus,
      provider: "gemini",
      providerNote: "Generated live via Google Gemini API with Zod schema validation.",
      generatedAt: new Date().toISOString(),
      questions: aiQuestions,
    };
  }

  const cycleTypes: Array<"meaning" | "pinyin" | "context"> = ["context", "meaning", "pinyin"];
  const questions = targets.map((word, idx) => {
    const qType =
      input.focus === "mixed" ? cycleTypes[idx % cycleTypes.length] : input.focus;
    return buildDeterministicQuestion(word, pool, qType, idx, input.level);
  });

  return {
    sessionId: `quiz_${crypto.randomBytes(6).toString("hex")}`,
    level: input.level,
    standard: input.standard,
    focus: input.focus,
    provider: "corpus_deterministic",
    providerNote:
      "Powered by the $0 deterministic HSK 3.0 corpus engine (set GEMINI_API_KEY in .env to enable live Gemini sentence generation).",
    generatedAt: new Date().toISOString(),
    questions,
  };
}
