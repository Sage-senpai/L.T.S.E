import { NextRequest, NextResponse } from "next/server";
import { getBadgeHistory, persistenceConfigured } from "@/lib/snapshots";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ mint: string }> },
) {
  const { mint } = await params;

  if (!persistenceConfigured()) {
    return NextResponse.json({ history: [], historyAvailable: false });
  }

  const history = await getBadgeHistory(mint);
  return NextResponse.json({ history, historyAvailable: true });
}
