"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  MapPin,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Volume2,
} from "lucide-react";
import type {
  BrazilTestCenter,
  ExamDateWithStatus,
  ExamSyncStatus,
  HskLevel,
  HskStandard,
  QuestionFocus,
  QuizSessionResponse,
  VocabEntry,
} from "@/lib/types";

type ActiveTab = "study" | "vault" | "teacher" | "exams";

interface LevelStat {
  level: HskLevel;
  label: string;
  count: number;
  cefr: string;
  speakingRequired: boolean;
}

interface InitialData {
  totalCorpusWords: number;
  dateKey: string;
  initialLevelStats: LevelStat[];
  initialRotation: {
    level: HskLevel;
    standard: HskStandard;
    totalInLevel: number;
    words: VocabEntry[];
    bandInfo: {
      label: string;
      badge: string;
      cefr: string;
      speakingRequired: boolean;
      focus: string;
    };
  };
  initialExams: {
    calendarYear: number;
    standard: string;
    lastVerifiedAt: string;
    primarySource: string;
    notes: string[];
    nextExam: ExamDateWithStatus | null;
    dates: ExamDateWithStatus[];
    brazilCenters: BrazilTestCenter[];
    allStates: string[];
    syncStatus: ExamSyncStatus | null;
  };
}

const MASTERED_STORAGE_KEY = "hsk_mentor_mastered_v1";
const WEAK_STORAGE_KEY = "hsk_mentor_weak_v1";

function speakMandarin(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "zh-CN";
  utterance.rate = 0.86;
  window.speechSynthesis.speak(utterance);
}

function formatDateBr(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function StatusTag({ status }: { status: ExamDateWithStatus["paperStatus"] }) {
  if (status === "open") return <span className="tag tag-jade">Open</span>;
  if (status === "closing_soon") return <span className="tag tag-amber">Closing soon</span>;
  if (status === "closed") return <span className="tag">Closed</span>;
  return <span className="tag">N/A</span>;
}

const EMPTY_JSON_ARRAY = "[]";
const STORAGE_SYNC_EVENT = "hsk-mentor-storage-sync";

function useStoredIdSet(storageKey: string): [Set<string>, (updater: (prev: Set<string>) => Set<string>) => void] {
  const subscribe = useCallback((onStoreChange: () => void) => {
    const handler = () => onStoreChange();
    window.addEventListener("storage", handler);
    window.addEventListener(STORAGE_SYNC_EVENT, handler);
    return () => {
      window.removeEventListener("storage", handler);
      window.removeEventListener(STORAGE_SYNC_EVENT, handler);
    };
  }, []);

  const getSnapshot = useCallback(() => {
    try {
      return localStorage.getItem(storageKey) ?? EMPTY_JSON_ARRAY;
    } catch {
      return EMPTY_JSON_ARRAY;
    }
  }, [storageKey]);

  const raw = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_JSON_ARRAY);

  const idSet = useMemo(() => {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set<string>(parsed) : new Set<string>();
    } catch {
      return new Set<string>();
    }
  }, [raw]);

  const updateSet = useCallback(
    (updater: (prev: Set<string>) => Set<string>) => {
      try {
        const currentRaw = localStorage.getItem(storageKey) ?? EMPTY_JSON_ARRAY;
        const parsed = JSON.parse(currentRaw);
        const current = Array.isArray(parsed) ? new Set<string>(parsed) : new Set<string>();
        const next = updater(current);
        localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
        window.dispatchEvent(new Event(STORAGE_SYNC_EVENT));
      } catch {
        // Ignore storage errors
      }
    },
    [storageKey]
  );

  return [idSet, updateSet];
}

export default function HskMentorApp({ initial }: { initial: InitialData }) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("study");
  const [standard, setStandard] = useState<HskStandard>("hsk3");
  const [selectedLevel, setSelectedLevel] = useState<HskLevel>(initial.initialRotation.level);
  const [levelStats, setLevelStats] = useState<LevelStat[]>(initial.initialLevelStats);

  // Study rotation state
  const [rotationOffset, setRotationOffset] = useState(0);
  const [rotationWords, setRotationWords] = useState<VocabEntry[]>(initial.initialRotation.words);
  const [bandInfo, setBandInfo] = useState(initial.initialRotation.bandInfo);
  const [selectedWordIdx, setSelectedWordIdx] = useState(0);
  const [hideAnswer, setHideAnswer] = useState(false);
  const [rotationLoading, setRotationLoading] = useState(false);

  // Persisted mastery & missed-word state (SSR-safe external store)
  const [masteredIds, updateMasteredIds] = useStoredIdSet(MASTERED_STORAGE_KEY);
  const [weakIds, updateWeakIds] = useStoredIdSet(WEAK_STORAGE_KEY);

  // Vault state
  const [vaultQuery, setVaultQuery] = useState("");
  const [vaultLevel, setVaultLevel] = useState<string>("3");
  const [vaultPage, setVaultPage] = useState(1);
  const [vaultItems, setVaultItems] = useState<VocabEntry[]>([]);
  const [vaultTotal, setVaultTotal] = useState(0);
  const [vaultTotalPages, setVaultTotalPages] = useState(1);
  const [vaultLoading, setVaultLoading] = useState(false);

  // AI Teacher state
  const [quizFocus, setQuizFocus] = useState<QuestionFocus>("mixed");
  const [quizCount, setQuizCount] = useState(5);
  const [useWeakWords, setUseWeakWords] = useState(true);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizSession, setQuizSession] = useState<QuizSessionResponse | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  // Brazil Exam Radar state
  const [examData, setExamData] = useState(initial.initialExams);
  const [stateFilter, setStateFilter] = useState("ALL");
  const [syncingExams, setSyncingExams] = useState(false);

  const toggleMastered = useCallback(
    (wordId: string) => {
      updateMasteredIds((prev) => {
        const next = new Set(prev);
        if (next.has(wordId)) next.delete(wordId);
        else next.add(wordId);
        return next;
      });
    },
    [updateMasteredIds]
  );

  const recordWeakWord = useCallback(
    (wordId: string, isCorrect: boolean) => {
      updateWeakIds((prev) => {
        const next = new Set(prev);
        if (isCorrect) next.delete(wordId);
        else next.add(wordId);
        return next;
      });
    },
    [updateWeakIds]
  );

  // Fetch daily rotation whenever level, standard, or rotationOffset changes
  const fetchRotation = useCallback(
    async (lvl: HskLevel, std: HskStandard, offset: number) => {
      setRotationLoading(true);
      try {
        const res = await fetch(
          `/api/vocabulary/daily?level=${lvl}&standard=${std}&count=8&offset=${offset}&date=${initial.dateKey}`
        );
        const data = await res.json();
        setRotationWords(data.words ?? []);
        if (data.bandInfo) setBandInfo(data.bandInfo);
        setSelectedWordIdx(0);
      } finally {
        setRotationLoading(false);
      }
    },
    [initial.dateKey]
  );

  // Fetch vocabulary vault
  const fetchVault = useCallback(async () => {
    setVaultLoading(true);
    try {
      const params = new URLSearchParams({
        standard,
        level: vaultLevel,
        q: vaultQuery,
        page: String(vaultPage),
        pageSize: "24",
      });
      const res = await fetch(`/api/vocabulary?${params.toString()}`);
      const data = await res.json();
      setVaultItems(data.items ?? []);
      setVaultTotal(data.total ?? 0);
      setVaultTotalPages(data.totalPages ?? 1);
      if (data.levelStats) setLevelStats(data.levelStats);
    } finally {
      setVaultLoading(false);
    }
  }, [standard, vaultLevel, vaultPage, vaultQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchVault();
    }, 160);
    return () => clearTimeout(timer);
  }, [fetchVault]);

  const handleSelectStandard = (nextStd: HskStandard) => {
    setStandard(nextStd);
    const nextLvl: HskLevel = nextStd === "hsk2" && selectedLevel === 7 ? 6 : selectedLevel;
    setSelectedLevel(nextLvl);
    setVaultLevel(String(nextLvl));
    setVaultPage(1);
    setRotationOffset(0);
    void fetchRotation(nextLvl, nextStd, 0);
  };

  const handleSelectLevel = (lvl: HskLevel) => {
    setSelectedLevel(lvl);
    setVaultLevel(String(lvl));
    setVaultPage(1);
    setRotationOffset(0);
    void fetchRotation(lvl, standard, 0);
  };

  const handleShuffleRotation = () => {
    const nextOffset = rotationOffset + 1;
    setRotationOffset(nextOffset);
    void fetchRotation(selectedLevel, standard, nextOffset);
  };

  const handleGenerateQuiz = async () => {
    setQuizLoading(true);
    setAnswers({});
    try {
      const res = await fetch("/api/agent/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          level: selectedLevel,
          standard,
          focus: quizFocus,
          count: quizCount,
          weakWordIds: useWeakWords ? Array.from(weakIds) : [],
        }),
      });
      const data = (await res.json()) as QuizSessionResponse;
      setQuizSession(data);
    } finally {
      setQuizLoading(false);
    }
  };

  const handleSelectOption = (questionId: string, optionIdx: number, correctIdx: number, wordId: string) => {
    if (answers[questionId] !== undefined) return;
    setAnswers((prev) => ({ ...prev, [questionId]: optionIdx }));
    recordWeakWord(wordId, optionIdx === correctIdx);
  };

  const handleSyncExams = async () => {
    setSyncingExams(true);
    try {
      const res = await fetch("/api/exams/sync", { method: "POST" });
      const data = await res.json();
      setExamData(data);
    } finally {
      setSyncingExams(false);
    }
  };

  const activeWord = rotationWords[selectedWordIdx] ?? rotationWords[0] ?? null;

  const quizScore = useMemo(() => {
    if (!quizSession) return { answered: 0, correct: 0 };
    let answered = 0;
    let correct = 0;
    for (const q of quizSession.questions) {
      if (answers[q.id] !== undefined) {
        answered += 1;
        if (answers[q.id] === q.correctIndex) correct += 1;
      }
    }
    return { answered, correct };
  }, [quizSession, answers]);

  const filteredCenters = useMemo(() => {
    if (stateFilter === "ALL") return examData.brazilCenters;
    return examData.brazilCenters.filter((c) => c.state === stateFilter);
  }, [examData.brazilCenters, stateFilter]);

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <div className="brand-lockup">
            <div className="brand-seal" aria-hidden="true">
              汉
            </div>
            <div>
              <div className="brand-title">HSK Mentor AI</div>
              <div className="brand-sub">HSK 3.0 Mandarin Coach &amp; Brazil Exam Radar</div>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Main sections">
            <button
              id="tab-study"
              type="button"
              className={`nav-tab ${activeTab === "study" ? "active" : ""}`}
              onClick={() => setActiveTab("study")}
            >
              <Sparkles size={15} /> Daily Rotation
            </button>
            <button
              id="tab-vault"
              type="button"
              className={`nav-tab ${activeTab === "vault" ? "active" : ""}`}
              onClick={() => setActiveTab("vault")}
            >
              <BookOpen size={15} /> Vocabulary Vault
            </button>
            <button
              id="tab-teacher"
              type="button"
              className={`nav-tab ${activeTab === "teacher" ? "active" : ""}`}
              onClick={() => setActiveTab("teacher")}
            >
              <GraduationCap size={15} /> AI Exam Teacher
            </button>
            <button
              id="tab-exams"
              type="button"
              className={`nav-tab ${activeTab === "exams" ? "active" : ""}`}
              onClick={() => setActiveTab("exams")}
            >
              <Calendar size={15} /> Brazil Exam Radar
            </button>
          </nav>
        </div>
      </header>

      <main className="main-shell">
        <section className="hero-strip">
          <div>
            <h1>Master Mandarin for HSK 3.0</h1>
            <p>
              Explore all <strong>{initial.totalCorpusWords.toLocaleString()}</strong> official HSK
              3.0 &amp; 2.0 words, drill daily rotating vocabulary, take AI-generated mock exams,
              and track live 2027 test dates across Brazil&apos;s 14 Confucius Institutes.
            </p>
          </div>

          <div className="hero-controls">
            <div className="segmented" role="group" aria-label="HSK Standard">
              <button
                id="std-hsk3"
                type="button"
                className={standard === "hsk3" ? "active" : ""}
                onClick={() => handleSelectStandard("hsk3")}
              >
                HSK 3.0 (2027)
              </button>
              <button
                id="std-hsk2"
                type="button"
                className={standard === "hsk2" ? "active" : ""}
                onClick={() => handleSelectStandard("hsk2")}
              >
                HSK 2.0 Classic
              </button>
            </div>
            <span className="tag tag-jade">
              <CheckCircle2 size={13} /> {masteredIds.size} mastered
            </span>
          </div>
        </section>

        <div className="band-bar" role="group" aria-label="Select HSK band">
          {levelStats.map((item) => (
            <button
              key={item.level}
              id={`band-btn-${item.level}`}
              type="button"
              className={`band-pill ${selectedLevel === item.level ? "active" : ""}`}
              onClick={() => handleSelectLevel(item.level)}
            >
              <span className="band-name">{item.label}</span>
              <span className="band-count">{item.count.toLocaleString()}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: DAILY ROTATION */}
        {activeTab === "study" && (
          <section aria-label="Daily rotating vocabulary">
            <div className="section-header">
              <div>
                <h2>
                  Today&apos;s Rotation · {bandInfo.label}{" "}
                  <span className="tag tag-cinnabar">{bandInfo.cefr}</span>
                </h2>
                <div className="section-meta">
                  Daily seed <span className="mono">{initial.dateKey}</span> · Batch #
                  {rotationOffset + 1} · {bandInfo.focus}
                </div>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  id="toggle-recall-btn"
                  type="button"
                  className="btn"
                  onClick={() => setHideAnswer((v) => !v)}
                >
                  {hideAnswer ? <Eye size={15} /> : <EyeOff size={15} />}
                  {hideAnswer ? "Reveal Answers" : "Recall Mode"}
                </button>
                <button
                  id="shuffle-rotation-btn"
                  type="button"
                  className="btn btn-primary"
                  onClick={handleShuffleRotation}
                  disabled={rotationLoading}
                >
                  <Shuffle size={15} />
                  {rotationLoading ? "Rotating…" : "Next Batch (8 Words)"}
                </button>
              </div>
            </div>

            {activeWord && (
              <div className="study-grid">
                <article className="spotlight-card">
                  <div className="spotlight-top">
                    <span className="tag">{bandInfo.badge}</span>
                    {bandInfo.speakingRequired && (
                      <span className="tag tag-amber">HSK 3.0 Speaking Required</span>
                    )}
                  </div>

                  <div className="spotlight-hanzi-wrap">
                    <div className="spotlight-hanzi hanzi">{activeWord.hanzi}</div>
                    {!hideAnswer ? (
                      <div className="spotlight-pinyin mono">{activeWord.pinyin}</div>
                    ) : (
                      <div className="spotlight-pinyin mono" style={{ opacity: 0.45 }}>
                        [ Pinyin hidden — click Reveal Answers ]
                      </div>
                    )}
                  </div>

                  {!hideAnswer ? (
                    <div className="spotlight-meanings">{activeWord.meanings.join(" · ")}</div>
                  ) : (
                    <div className="section-meta">
                      Try recalling the pronunciation and English meaning aloud before revealing.
                    </div>
                  )}

                  <div className="spotlight-meta-row">
                    {activeWord.traditional !== activeWord.hanzi && (
                      <span className="tag">
                        Traditional: <span className="hanzi">{activeWord.traditional}</span>
                      </span>
                    )}
                    {activeWord.radical && (
                      <span className="tag">
                        Radical: <span className="hanzi">{activeWord.radical}</span>
                      </span>
                    )}
                    {activeWord.pos.length > 0 && (
                      <span className="tag mono">POS: {activeWord.pos.join(", ")}</span>
                    )}
                    {activeWord.hsk3 && (
                      <span className="tag tag-cinnabar">
                        HSK 3.0 · Band {activeWord.hsk3 === 7 ? "7–9" : activeWord.hsk3}
                      </span>
                    )}
                    {activeWord.hsk2 && <span className="tag">HSK 2.0 · Lvl {activeWord.hsk2}</span>}
                  </div>

                  <div className="spotlight-actions">
                    <button
                      id="speak-word-btn"
                      type="button"
                      className="btn"
                      onClick={() => speakMandarin(activeWord.hanzi)}
                    >
                      <Volume2 size={15} /> Pronounce (zh-CN)
                    </button>
                    <button
                      id="master-word-btn"
                      type="button"
                      className={`btn ${masteredIds.has(activeWord.id) ? "btn-jade" : ""}`}
                      onClick={() => toggleMastered(activeWord.id)}
                    >
                      <CheckCircle2 size={15} />
                      {masteredIds.has(activeWord.id) ? "Mastered" : "Mark Mastered"}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setActiveTab("teacher");
                        void handleGenerateQuiz();
                      }}
                    >
                      <GraduationCap size={15} /> Quiz This Band
                    </button>
                  </div>
                </article>

                <div>
                  <div className="rotation-list">
                    {rotationWords.map((word, idx) => (
                      <button
                        key={word.id}
                        type="button"
                        className={`word-tile ${idx === selectedWordIdx ? "selected" : ""}`}
                        onClick={() => setSelectedWordIdx(idx)}
                      >
                        <div className="word-tile-top">
                          <span className="word-tile-hanzi hanzi">{word.hanzi}</span>
                          {masteredIds.has(word.id) && (
                            <CheckCircle2 size={15} color="var(--jade)" />
                          )}
                        </div>
                        <div className="word-tile-pinyin mono">
                          {hideAnswer ? "•••" : word.pinyin}
                        </div>
                        <div className="word-tile-meaning">
                          {hideAnswer ? "Hidden in recall mode" : word.meanings[0]}
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="info-banner">
                    <span>
                      <strong>HSK 3.0 Tip:</strong> Starting in 2027, HSK 3–6 candidates take the
                      paired Speaking test on the same day. Use the audio button to shadow every
                      word aloud.
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: COMPLETE VOCABULARY VAULT */}
        {activeTab === "vault" && (
          <section className="surface-card" aria-label="Complete HSK vocabulary vault">
            <div className="section-header">
              <div>
                <h2>Complete {standard === "hsk3" ? "HSK 3.0" : "HSK 2.0"} Vocabulary Vault</h2>
                <div className="section-meta">
                  Showing {vaultItems.length} of {vaultTotal.toLocaleString()} matching entries
                </div>
              </div>
            </div>

            <div className="vault-toolbar">
              <div className="search-input-wrap">
                <Search size={16} />
                <input
                  id="vault-search-input"
                  className="search-input"
                  type="search"
                  placeholder="Search Hanzi (学习), Pinyin (xuexi / xué xí), or English meaning…"
                  value={vaultQuery}
                  onChange={(e) => {
                    setVaultQuery(e.target.value);
                    setVaultPage(1);
                  }}
                />
              </div>

              <select
                id="vault-level-select"
                className="select-input"
                value={vaultLevel}
                onChange={(e) => {
                  setVaultLevel(e.target.value);
                  setVaultPage(1);
                }}
              >
                <option value="all">All Bands ({standard === "hsk3" ? "1–9" : "1–6"})</option>
                {levelStats.map((s) => (
                  <option key={s.level} value={String(s.level)}>
                    {s.label} ({s.count.toLocaleString()} words)
                  </option>
                ))}
              </select>
            </div>

            {vaultLoading ? (
              <div className="section-meta" style={{ padding: "28px 0" }}>
                Searching HSK corpus…
              </div>
            ) : vaultItems.length === 0 ? (
              <div className="section-meta" style={{ padding: "28px 0" }}>
                No vocabulary entries matched &ldquo;{vaultQuery}&rdquo;.
              </div>
            ) : (
              <div className="vocab-grid">
                {vaultItems.map((word) => (
                  <article key={word.id} className="vocab-card">
                    <div>
                      <div className="vocab-card-head">
                        <div>
                          <div className="vocab-hanzi hanzi">{word.hanzi}</div>
                          <div className="vocab-pinyin mono">{word.pinyin}</div>
                        </div>
                        <span className="tag tag-cinnabar">
                          {standard === "hsk3"
                            ? `HSK ${word.hsk3 === 7 ? "7–9" : word.hsk3}`
                            : `HSK ${word.hsk2}`}
                        </span>
                      </div>
                      <div className="vocab-meaning" style={{ marginTop: "8px" }}>
                        {word.meanings.join("; ")}
                      </div>
                    </div>

                    <div className="vocab-card-foot">
                      <span className="section-meta">
                        Radical <span className="hanzi">{word.radical || "—"}</span>
                      </span>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button
                          type="button"
                          className="btn btn-icon"
                          title="Pronounce"
                          onClick={() => speakMandarin(word.hanzi)}
                        >
                          <Volume2 size={14} />
                        </button>
                        <button
                          type="button"
                          className={`btn btn-icon ${masteredIds.has(word.id) ? "btn-jade" : ""}`}
                          title="Toggle mastered"
                          onClick={() => toggleMastered(word.id)}
                        >
                          <CheckCircle2 size={14} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <div className="pagination">
              <span className="section-meta">
                Page {vaultPage} of {vaultTotalPages}
              </span>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  className="btn"
                  disabled={vaultPage <= 1}
                  onClick={() => setVaultPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={vaultPage >= vaultTotalPages}
                  onClick={() => setVaultPage((p) => Math.min(vaultTotalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: AI EXAM TEACHER */}
        {activeTab === "teacher" && (
          <section className="surface-card" aria-label="AI HSK Exam Teacher">
            <div className="section-header">
              <div>
                <h2>AI Exam Teacher · {bandInfo.label} Mock Generator</h2>
                <div className="section-meta">
                  Schema-validated HSK 3.0 practice questions tailored to your current band and
                  missed vocabulary.
                </div>
              </div>
              {quizSession && (
                <span className="tag tag-jade">
                  Score: {quizScore.correct} / {quizSession.questions.length}
                </span>
              )}
            </div>

            <div className="quiz-controls">
              <div className="field-group">
                <label htmlFor="quiz-focus">Question Type</label>
                <select
                  id="quiz-focus"
                  className="select-input"
                  value={quizFocus}
                  onChange={(e) => setQuizFocus(e.target.value as QuestionFocus)}
                >
                  <option value="mixed">Mixed HSK 3.0 Mock</option>
                  <option value="context">Sentence Cloze (Context)</option>
                  <option value="meaning">Vocabulary &amp; Meaning</option>
                  <option value="pinyin">Pinyin &amp; Tone Accuracy</option>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="quiz-count">Questions</label>
                <select
                  id="quiz-count"
                  className="select-input"
                  value={quizCount}
                  onChange={(e) => setQuizCount(Number(e.target.value))}
                >
                  <option value={3}>3 Questions (Quick Drill)</option>
                  <option value={5}>5 Questions (Standard)</option>
                  <option value={10}>10 Questions (Mini Mock)</option>
                </select>
              </div>

              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "7px",
                  fontSize: "0.84rem",
                  color: "var(--ink-secondary)",
                  paddingBottom: "9px",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={useWeakWords}
                  onChange={(e) => setUseWeakWords(e.target.checked)}
                />
                Prioritize missed words ({weakIds.size})
              </label>

              <button
                id="generate-quiz-btn"
                type="button"
                className="btn btn-primary"
                onClick={handleGenerateQuiz}
                disabled={quizLoading}
              >
                <Sparkles size={15} />
                {quizLoading ? "Generating Exam…" : `Generate ${bandInfo.label} Exam`}
              </button>
            </div>

            {!quizSession ? (
              <div className="info-banner">
                <span>
                  Click <strong>Generate {bandInfo.label} Exam</strong> to launch an interactive HSK
                  3.0 drill. Works at <strong>$0 cost</strong> out of the box via the deterministic
                  HSK 3.0 corpus engine, or connects to <strong>Google Gemini API</strong> when{" "}
                  <span className="mono">GEMINI_API_KEY</span> is set.
                </span>
              </div>
            ) : (
              <div>
                <div className="info-banner" style={{ marginTop: 0, marginBottom: "18px" }}>
                  <span>
                    <strong>Engine:</strong>{" "}
                    <span className="tag tag-cinnabar">{quizSession.provider}</span>{" "}
                    {quizSession.providerNote}
                  </span>
                  <span className="mono">
                    {quizScore.answered}/{quizSession.questions.length} answered
                  </span>
                </div>

                {quizSession.questions.map((q, qIdx) => {
                  const chosen = answers[q.id];
                  const isAnswered = chosen !== undefined;
                  return (
                    <article key={q.id} className="quiz-question-card">
                      <div className="section-header" style={{ marginBottom: "8px" }}>
                        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                          <span className="tag tag-cinnabar">Q{qIdx + 1}</span>
                          <span className="tag">{q.type}</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-icon"
                          onClick={() => speakMandarin(q.chineseSentence || q.targetHanzi)}
                          title="Listen in Mandarin"
                        >
                          <Volume2 size={14} /> Listen
                        </button>
                      </div>

                      <p style={{ fontWeight: 600, fontSize: "0.95rem" }}>{q.prompt}</p>

                      {q.chineseSentence && (
                        <div className="quiz-sentence hanzi">{q.chineseSentence}</div>
                      )}

                      <div className="options-grid">
                        {q.options.map((opt, optIdx) => {
                          let stateClass = "";
                          if (isAnswered) {
                            if (optIdx === q.correctIndex) stateClass = "correct";
                            else if (optIdx === chosen) stateClass = "wrong";
                          }
                          return (
                            <button
                              key={`${q.id}_opt_${optIdx}`}
                              type="button"
                              className={`option-btn ${stateClass}`}
                              disabled={isAnswered}
                              onClick={() =>
                                handleSelectOption(q.id, optIdx, q.correctIndex, q.targetWordId)
                              }
                            >
                              <span className="option-letter">
                                {String.fromCharCode(65 + optIdx)}
                              </span>
                              <span className="hanzi">{opt}</span>
                            </button>
                          );
                        })}
                      </div>

                      {isAnswered && (
                        <div className="explanation-box">
                          <p>
                            <strong>
                              {chosen === q.correctIndex ? "Correct — " : "Review — "}
                            </strong>
                            {q.explanation}
                          </p>
                          <p style={{ marginTop: "6px", color: "var(--jade)" }}>
                            <strong>HSK 3.0 Coach Tip:</strong> {q.studyTip}
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: BRAZIL EXAM RADAR */}
        {activeTab === "exams" && (
          <section aria-label="Brazil HSK 3.0 Exam Calendar">
            {examData.nextExam && (
              <div className="exam-countdown">
                <div>
                  <div className="kicker">Next Official HSK 3.0 Sitting · {examData.calendarYear}</div>
                  <h2>
                    {formatDateBr(examData.nextExam.examDate)} · {examData.nextExam.levels}
                  </h2>
                  <p style={{ color: "#d6d3d1", fontSize: "0.86rem", marginTop: "6px" }}>
                    Computer/iBT registration closes{" "}
                    <strong style={{ color: "#ffffff" }}>
                      {formatDateBr(examData.nextExam.ibtDeadline)}
                    </strong>{" "}
                    · Paper closes{" "}
                    <strong style={{ color: "#ffffff" }}>
                      {formatDateBr(examData.nextExam.paperDeadline)}
                    </strong>
                  </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "18px", flexWrap: "wrap" }}>
                  <div style={{ textAlign: "right" }}>
                    <div className="countdown-days mono">{examData.nextExam.daysUntilExam}d</div>
                    <div className="kicker">until exam day</div>
                  </div>
                  <button
                    id="sync-exams-btn"
                    type="button"
                    className="btn btn-primary"
                    onClick={handleSyncExams}
                    disabled={syncingExams}
                  >
                    <RefreshCw size={15} />
                    {syncingExams ? "Checking Live…" : "Sync Live Sources"}
                  </button>
                </div>
              </div>
            )}

            {examData.syncStatus && (
              <div className="info-banner" style={{ marginTop: 0, marginBottom: "18px" }}>
                <div>
                  <strong>Live Sync Completed ({examData.syncStatus.syncedAt.slice(0, 19)}Z):</strong>{" "}
                  {examData.syncStatus.liveSourcesReachable}/
                  {examData.syncStatus.liveSourcesChecked} upstream sources reachable ·{" "}
                  {examData.syncStatus.sourceResults.map((s) => s.note).join(" | ")}
                </div>
              </div>
            )}

            <div className="surface-card" style={{ marginBottom: "22px" }}>
              <div className="section-header">
                <div>
                  <h2>Official 2027 HSK 3.0 Calendar (CTI / Brazil)</h2>
                  <div className="section-meta">
                    {examData.standard} · Verified{" "}
                    <span className="mono">{examData.lastVerifiedAt.slice(0, 10)}</span>
                  </div>
                </div>
                <a
                  className="btn"
                  href={examData.primarySource}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  chinesetest.cn <ExternalLink size={14} />
                </a>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Exam Date</th>
                      <th>Levels</th>
                      <th>Paper Cutoff</th>
                      <th>Paper Status</th>
                      <th>iBT Cutoff</th>
                      <th>iBT Status</th>
                      <th>iBT Results</th>
                    </tr>
                  </thead>
                  <tbody>
                    {examData.dates.map((d) => (
                      <tr key={d.id}>
                        <td className="mono" style={{ fontWeight: 700 }}>
                          {formatDateBr(d.examDate)}
                        </td>
                        <td>{d.levels}</td>
                        <td className="mono">{formatDateBr(d.paperDeadline)}</td>
                        <td>
                          <StatusTag status={d.paperStatus} />
                        </td>
                        <td className="mono">{formatDateBr(d.ibtDeadline)}</td>
                        <td>
                          <StatusTag status={d.ibtStatus} />
                        </td>
                        <td className="mono">{formatDateBr(d.ibtResultsDate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="surface-card">
              <div className="section-header">
                <div>
                  <h2>Authorized Test Centers in Brazil ({filteredCenters.length})</h2>
                  <div className="section-meta">
                    Filter by Brazilian state to verify local registration notices and seat formats.
                  </div>
                </div>
                <select
                  id="brazil-state-select"
                  className="select-input"
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value)}
                >
                  <option value="ALL">All States ({examData.brazilCenters.length} centers)</option>
                  {examData.allStates.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              </div>

              <div className="centers-grid">
                {filteredCenters.map((center) => (
                  <article
                    key={center.id}
                    className={`center-card ${center.state === "DF" ? "featured" : ""}`}
                  >
                    <div className="center-name">{center.name}</div>
                    <div className="center-meta">
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                        <MapPin size={13} /> {center.city}, {center.state} ({center.region})
                      </span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginTop: "4px",
                      }}
                    >
                      <div style={{ display: "flex", gap: "6px" }}>
                        {center.formats.map((f) => (
                          <span key={f} className="tag">
                            {f}
                          </span>
                        ))}
                      </div>
                      <a
                        href={center.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: "0.8rem", fontWeight: 600 }}
                      >
                        Portal →
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <span>
          Built by <strong>Mario Augusto Vieira dos Santos</strong> (Computer Engineering · UnB)
        </span>
        <span>
          MIT HSK 3.0 Corpus (11,470 entries) · Official CTI 2027 Calendar · Zero-Cost AI Fallback
        </span>
      </footer>
    </>
  );
}
