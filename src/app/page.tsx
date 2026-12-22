import HskMentorApp from "@/components/HskMentorApp";
import { getBrazilExamSchedule } from "@/lib/exams";
import {
  getDailyRotation,
  getLevelStats,
  getTotalVocabularyCount,
  HSK3_BAND_INFO,
} from "@/lib/vocabulary";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const dateKey = new Date().toISOString().slice(0, 10);
  const defaultLevel = 3 as const;
  const rotation = getDailyRotation({
    level: defaultLevel,
    standard: "hsk3",
    dateKey,
    count: 8,
    rotationOffset: 0,
  });
  const exams = getBrazilExamSchedule();

  return (
    <HskMentorApp
      initial={{
        totalCorpusWords: getTotalVocabularyCount(),
        dateKey,
        initialLevelStats: getLevelStats("hsk3"),
        initialRotation: {
          level: rotation.level,
          standard: rotation.standard,
          totalInLevel: rotation.totalInLevel,
          words: rotation.words,
          bandInfo: HSK3_BAND_INFO[defaultLevel],
        },
        initialExams: {
          calendarYear: exams.calendarYear,
          standard: exams.standard,
          lastVerifiedAt: exams.lastVerifiedAt,
          primarySource: exams.primarySource,
          notes: exams.notes,
          nextExam: exams.nextExam,
          dates: exams.dates,
          brazilCenters: exams.brazilCenters,
          allStates: exams.allStates,
          syncStatus: exams.syncStatus,
        },
      }}
    />
  );
}
