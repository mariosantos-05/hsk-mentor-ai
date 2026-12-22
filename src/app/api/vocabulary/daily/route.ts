import { NextRequest, NextResponse } from "next/server";
import type { HskLevel, HskStandard } from "@/lib/types";
import { getDailyRotation, HSK3_BAND_INFO } from "@/lib/vocabulary";

export function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const standard: HskStandard = searchParams.get("standard") === "hsk2" ? "hsk2" : "hsk3";
  const parsedLevel = Number.parseInt(searchParams.get("level") ?? "3", 10);
  const level: HskLevel =
    parsedLevel >= 1 && parsedLevel <= 7 ? (parsedLevel as HskLevel) : 3;
  const count = Math.min(Math.max(Number.parseInt(searchParams.get("count") ?? "8", 10) || 8, 4), 20);
  const rotationOffset = Math.max(Number.parseInt(searchParams.get("offset") ?? "0", 10) || 0, 0);
  const dateKey =
    searchParams.get("date") || new Date().toISOString().slice(0, 10);

  const rotation = getDailyRotation({ level, standard, dateKey, count, rotationOffset });
  return NextResponse.json({
    ...rotation,
    bandInfo: HSK3_BAND_INFO[level],
  });
}
