import { db } from "@/db";
import { sql } from "drizzle-orm";
import { getImageProvider } from "@/lib/media-storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, imageProvider: getImageProvider() });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
