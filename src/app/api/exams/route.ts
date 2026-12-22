import { NextRequest, NextResponse } from "next/server";
import { getBrazilExamSchedule } from "@/lib/exams";

export function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const stateFilter = searchParams.get("state") ?? "ALL";
  const regionFilter = searchParams.get("region") ?? "ALL";
  const onlyUpcoming = searchParams.get("upcoming") !== "false";

  const schedule = getBrazilExamSchedule({
    stateFilter,
    regionFilter,
    onlyUpcoming,
  });

  return NextResponse.json(schedule);
}
