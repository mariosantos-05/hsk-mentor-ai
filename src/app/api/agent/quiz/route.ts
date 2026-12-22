import { NextRequest, NextResponse } from "next/server";
import { generateHskQuiz, QuizRequestSchema } from "@/lib/ai-teacher";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = QuizRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid quiz request payload.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const session = await generateHskQuiz(parsed.data);
    return NextResponse.json(session);
  } catch (err) {
    return NextResponse.json(
      {
        error: "Failed to generate HSK exam quiz.",
        detail: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
