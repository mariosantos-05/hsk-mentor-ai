import { NextResponse } from "next/server";
import { getBrazilExamSchedule, syncLiveExamSources } from "@/lib/exams";

export async function POST() {
  const syncStatus = await syncLiveExamSources();
  const schedule = getBrazilExamSchedule();
  return NextResponse.json({
    ...schedule,
    syncStatus,
  });
}
