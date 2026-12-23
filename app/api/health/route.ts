import { connection } from "next/server";
import { handleApiError, successResponse } from "@/lib/api/responses";
import { getDb } from "@/lib/db/mongodb";

export async function GET() {
  // Must run per request, never prerendered at build time. Keep this outside
  // the try block: Next.js signals prerendering by throwing from connection().
  await connection();

  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return successResponse({ status: "ok", database: "connected" });
  } catch (error) {
    return handleApiError(error);
  }
}
