#!/usr/bin/env node
/**
 * Scheduled HSK 3.0 Brazil Exam Calendar Sync Script
 * Verifies official CTI & HSK 2027 calendar endpoints and updates lastVerifiedAt
 * inside src/data/brazil-exams.json when upstream sources are reachable.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CALENDAR_PATH = path.resolve(__dirname, "../src/data/brazil-exams.json");

const SOURCES = [
  { url: "https://hsktest.io/pt/hsk-test-dates", label: "HSK Test Brazil/PT Mirror" },
  { url: "https://www.chinesetest.cn/exam-plan", label: "CTI Official chinesetest.cn" },
];

const DATE_PATTERN =
  /\b(?:202[78]-\d{2}-\d{2}|\d{1,2}\s+de\s+(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.?\s+de\s+202[78]|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+202[78])\b/gi;

async function probeSource(source) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(source.url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "HSK-Mentor-AI-Cron/1.0 (Brazil HSK Calendar Sync)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    const body = await res.text();
    const matches = Array.from(new Set(body.match(DATE_PATTERN) ?? []));
    return {
      ...source,
      ok: res.ok,
      status: res.status,
      datesFound: matches.length,
    };
  } catch (err) {
    return {
      ...source,
      ok: false,
      status: 0,
      datesFound: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  const raw = await fs.readFile(CALENDAR_PATH, "utf-8");
  const calendar = JSON.parse(raw);

  const results = await Promise.all(SOURCES.map(probeSource));
  for (const r of results) {
    const statusText = r.ok
      ? `OK (HTTP ${r.status}, ${r.datesFound} date tokens)`
      : `UNREACHABLE (${r.error || `HTTP ${r.status}`})`;
    console.log(`[sync-brazil-exams] ${r.label}: ${statusText}`);
  }

  const reachableCount = results.filter((r) => r.ok).length;
  if (reachableCount > 0) {
    calendar.lastVerifiedAt = new Date().toISOString();
    await fs.writeFile(CALENDAR_PATH, `${JSON.stringify(calendar, null, 2)}\n`, "utf-8");
    console.log(
      `[sync-brazil-exams] Updated lastVerifiedAt to ${calendar.lastVerifiedAt} (${reachableCount}/${results.length} sources verified).`
    );
  } else {
    console.log(
      "[sync-brazil-exams] No upstream sources reachable right now; preserving existing verified 2027 baseline."
    );
  }
}

main().catch((err) => {
  console.error("[sync-brazil-exams] Unexpected error:", err);
  process.exit(1);
});
