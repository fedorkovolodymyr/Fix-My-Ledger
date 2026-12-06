import { NextResponse } from "next/server";
import { checkDbHealth } from "@/services/repositories/db";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const dbHealth = await checkDbHealth();
  const isHealthy = dbHealth.status !== "error";

  return NextResponse.json(
    {
      status: isHealthy ? "ok" : "degraded",
      db: dbHealth.status,
      timestamp: new Date().toISOString(),
    },
    { status: isHealthy ? 200 : 503 },
  );
}
