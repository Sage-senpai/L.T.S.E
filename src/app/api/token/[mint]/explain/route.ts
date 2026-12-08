import { NextRequest, NextResponse } from "next/server";
import { buildTemplateExplanation, explainWithLLM, type BadgeEvidence } from "@/lib/explain";

const MAX_SYMBOL_LENGTH = 32; // token symbol/name is attacker-controlled on-chain metadata

export async function POST(request: NextRequest) {
  let evidence: BadgeEvidence;
  try {
    evidence = (await request.json()) as BadgeEvidence;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // Defense-in-depth against prompt injection via on-chain token metadata
  // (anyone can set a mint's symbol/name to arbitrary text) — truncate
  // server-side regardless of what the client sent.
  if (typeof evidence.symbol === "string" && evidence.symbol.length > MAX_SYMBOL_LENGTH) {
    evidence = { ...evidence, symbol: evidence.symbol.slice(0, MAX_SYMBOL_LENGTH) + "…" };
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
