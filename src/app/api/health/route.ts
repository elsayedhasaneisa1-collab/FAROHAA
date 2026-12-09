import { isStorageConfigured } from "@/lib/media-storage";
import { sql } from "drizzle-orm";
import { db, isSupabaseDatabaseUrl } from "@/db";
import { getGoogleAuthMode } from "@/lib/google-oauth";
import { isSupabaseAuthEnabled, isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({
      ok: true,
      database: isSupabaseDatabaseUrl() ? "supabase-postgres" : "postgres",
      supabase: isSupabaseConfigured(),
      auth: isSupabaseAuthEnabled() ? "supabase-auth" : "session",
      googleAuth: getGoogleAuthMode(),
      imageHost: "supabase-storage",
      storageConfigured: isStorageConfigured(),
      templateCatalog: "code",
    });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
