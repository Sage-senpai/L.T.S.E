import { NextRequest, NextResponse } from "next/server";
import { buildTemplateExplanation, explainWithLLM, type BadgeEvidence } from "@/lib/explain";

export async function POST(request: NextRequest) {
  let evidence: BadgeEvidence;
  try {
    evidence = (await request.json()) as BadgeEvidence;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;

  try {
    const explanation = apiKey
      ? await explainWithLLM(evidence, apiKey)
      : buildTemplateExplanation(evidence);

    return NextResponse.json({
      explanation,
      grounded: true,
      usedLLM: Boolean(apiKey),
    });
  } catch (error) {
    console.error("Explain failed, falling back to template", error);
    return NextResponse.json({
      explanation: buildTemplateExplanation(evidence),
      grounded: true,
      usedLLM: false,
    });
  }
}
