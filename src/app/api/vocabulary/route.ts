import { NextRequest, NextResponse } from "next/server";
import type { HskLevel, HskStandard } from "@/lib/types";
import { getLevelStats, getTotalVocabularyCount, searchVocabulary } from "@/lib/vocabulary";

export function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const standard: HskStandard = searchParams.get("standard") === "hsk2" ? "hsk2" : "hsk3";
  const levelParam = searchParams.get("level") ?? "all";
  const query = searchParams.get("q") ?? "";
  const page = Number.parseInt(searchParams.get("page") ?? "1", 10) || 1;
  const pageSize = Number.parseInt(searchParams.get("pageSize") ?? "24", 10) || 24;

  let level: HskLevel | "all" = "all";
  if (levelParam !== "all") {
    const parsed = Number.parseInt(levelParam, 10);
    if (parsed >= 1 && parsed <= 7) {
      level = parsed as HskLevel;
    }
  }

  const result = searchVocabulary({ standard, level, query, page, pageSize });
  return NextResponse.json({
    standard,
    level,
    query,
    totalCorpusWords: getTotalVocabularyCount(),
    levelStats: getLevelStats(standard),
    ...result,
  });
}
