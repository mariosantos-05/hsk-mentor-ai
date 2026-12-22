export type HskStandard = "hsk3" | "hsk2";
export type HskLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type QuestionFocus = "mixed" | "meaning" | "pinyin" | "context";

export interface VocabEntry {
  id: string;
  hanzi: string;
  traditional: string;
  pinyin: string;
  pinyinPlain: string;
  meanings: string[];
  radical: string;
  pos: string[];
  freq: number;
  hsk3: number | null;
  hsk2: number | null;
}

export interface QuizQuestion {
  id: string;
  type: "meaning" | "pinyin" | "context";
  targetWordId: string;
  targetHanzi: string;
  targetPinyin: string;
  prompt: string;
  chineseSentence?: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  studyTip: string;
}

export interface QuizSessionResponse {
  sessionId: string;
  level: HskLevel;
  standard: HskStandard;
  focus: QuestionFocus;
  provider: "gemini" | "openai_compatible" | "corpus_deterministic";
  providerNote: string;
  generatedAt: string;
  questions: QuizQuestion[];
}

export interface ExamDateRecord {
  id: string;
  examDate: string;
  levels: string;
  paperDeadline: string | null;
  ibtDeadline: string | null;
  ibtResultsDate: string | null;
  paperResultsDate: string | null;
  formats: string[];
}

export interface ExamDateWithStatus extends ExamDateRecord {
  daysUntilExam: number;
  paperStatus: "open" | "closing_soon" | "closed" | "unavailable";
  ibtStatus: "open" | "closing_soon" | "closed" | "unavailable";
}

export interface BrazilTestCenter {
  id: string;
  name: string;
  city: string;
  state: string;
  region: string;
  formats: string[];
  website: string;
}

export interface BrazilExamCalendar {
  calendarYear: number;
  standard: string;
  lastVerifiedAt: string;
  primarySource: string;
  secondarySources: string[];
  notes: string[];
  dates: ExamDateRecord[];
  brazilCenters: BrazilTestCenter[];
}

export interface ExamSyncStatus {
  syncedAt: string;
  liveSourcesChecked: number;
  liveSourcesReachable: number;
  discoveredDatesCount: number;
  sourceResults: Array<{
    url: string;
    ok: boolean;
    status?: number;
    datesFound: number;
    note: string;
  }>;
}
