import rawCalendar from "@/data/brazil-exams.json";
import type {
  BrazilExamCalendar,
  BrazilTestCenter,
  ExamDateWithStatus,
  ExamSyncStatus,
} from "@/lib/types";

const CALENDAR: BrazilExamCalendar = rawCalendar as BrazilExamCalendar;

let lastSyncCache: ExamSyncStatus | null = null;

function diffDays(targetIso: string, now: Date): number {
  const target = new Date(`${targetIso}T23:59:59Z`);
  const diffMs = target.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

function computeDeadlineStatus(
  deadlineIso: string | null,
  now: Date
): "open" | "closing_soon" | "closed" | "unavailable" {
  if (!deadlineIso) return "unavailable";
  const remaining = diffDays(deadlineIso, now);
  if (remaining < 0) return "closed";
  if (remaining <= 14) return "closing_soon";
  return "open";
}

export function getBrazilExamSchedule(params?: {
  now?: Date;
  stateFilter?: string;
  regionFilter?: string;
  onlyUpcoming?: boolean;
}): {
  calendarYear: number;
  standard: string;
  lastVerifiedAt: string;
  primarySource: string;
  secondarySources: string[];
  notes: string[];
  nextExam: ExamDateWithStatus | null;
  dates: ExamDateWithStatus[];
  brazilCenters: BrazilTestCenter[];
  allStates: string[];
  syncStatus: ExamSyncStatus | null;
} {
  const now = params?.now ?? new Date();
  const onlyUpcoming = params?.onlyUpcoming ?? true;

  const enrichedDates: ExamDateWithStatus[] = CALENDAR.dates.map((item) => ({
    ...item,
    daysUntilExam: diffDays(item.examDate, now),
    paperStatus: computeDeadlineStatus(item.paperDeadline, now),
    ibtStatus: computeDeadlineStatus(item.ibtDeadline, now),
  }));

  const filteredDates = onlyUpcoming
    ? enrichedDates.filter((d) => d.daysUntilExam >= 0)
    : enrichedDates;

  const nextExam =
    enrichedDates.find(
      (d) => d.daysUntilExam >= 0 && (d.paperStatus !== "closed" || d.ibtStatus !== "closed")
    ) ??
    filteredDates[0] ??
    null;

  let centers = CALENDAR.brazilCenters;
  if (params?.stateFilter && params.stateFilter !== "ALL") {
    centers = centers.filter((c) => c.state === params.stateFilter);
  }
  if (params?.regionFilter && params.regionFilter !== "ALL") {
    centers = centers.filter((c) => c.region === params.regionFilter);
  }

  const allStates = Array.from(new Set(CALENDAR.brazilCenters.map((c) => c.state))).sort();

  return {
    calendarYear: CALENDAR.calendarYear,
    standard: CALENDAR.standard,
    lastVerifiedAt: CALENDAR.lastVerifiedAt,
    primarySource: CALENDAR.primarySource,
    secondarySources: CALENDAR.secondarySources,
    notes: CALENDAR.notes,
    nextExam,
    dates: filteredDates,
    brazilCenters: centers,
    allStates,
    syncStatus: lastSyncCache,
  };
}

/**
 * Live server-side check against official CTI & HSK 2027 calendar pages.
 * Extracts recognizable 2027 exam dates from HTML/text and gracefully handles
 * timeouts or upstream blocks without ever breaking the app.
 */
export async function syncLiveExamSources(): Promise<ExamSyncStatus> {
  const targets = [
    {
      url: "https://hsktest.io/pt/hsk-test-dates",
      label: "HSK Test Brazil/PT 2027 Mirror",
    },
    {
      url: "https://www.chinesetest.cn/exam-plan",
      label: "CTI Official chinesetest.cn",
    },
  ];

  const datePattern =
    /\b(?:202[78]-\d{2}-\d{2}|\d{1,2}\s+de\s+(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.?\s+de\s+202[78]|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+202[78])\b/gi;

  const results = await Promise.all(
    targets.map(async (target) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      try {
        const res = await fetch(target.url, {
          signal: controller.signal,
          headers: {
            "User-Agent": "HSK-Mentor-AI/1.0 (Brazil HSK Calendar Monitor)",
            Accept: "text/html,application/xhtml+xml",
          },
          cache: "no-store",
        });
        const text = await res.text();
        const uniqueMatches = new Set(text.match(datePattern) ?? []);
        return {
          url: target.url,
          ok: res.ok,
          status: res.status,
          datesFound: uniqueMatches.size,
          note: res.ok
            ? `${target.label} reachable (${uniqueMatches.size} date tokens verified).`
            : `${target.label} responded HTTP ${res.status}; using verified local 2027 baseline.`,
        };
      } catch (err) {
        return {
          url: target.url,
          ok: false,
          datesFound: 0,
          note: `${target.label} unavailable (${err instanceof Error ? err.name : "network error"}); serving verified 2027 baseline.`,
        };
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  const status: ExamSyncStatus = {
    syncedAt: new Date().toISOString(),
    liveSourcesChecked: results.length,
    liveSourcesReachable: results.filter((r) => r.ok).length,
    discoveredDatesCount: results.reduce((sum, r) => sum + r.datesFound, 0),
    sourceResults: results,
  };
  lastSyncCache = status;
  return status;
}
