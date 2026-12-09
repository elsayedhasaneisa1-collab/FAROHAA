import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5432/app_db";

// Safety guard: `drizzle-kit push` disables RLS and drops CHECK constraints / policies
// that it does not model. On Supabase, schema changes must go through supabase/schema.sql.
const isSupabase = /supabase\.(co|com)|pooler\.supabase/i.test(url);
const isPushCommand = process.argv.some((arg) => arg === "push");
if (isPushCommand && isSupabase && process.env.ALLOW_DRIZZLE_PUSH_ON_SUPABASE !== "true") {
  throw new Error(
    "تم إيقاف drizzle-kit push على Supabase: هذه الأداة تعطّل RLS وتحذف سياساتها وقيود CHECK. " +
      "طبّق التعديلات عبر supabase/schema.sql (SQL Editor) وأعد توليده عند الحاجة بـ scripts/gen-supabase-schema.mjs. " +
      "لتجاوز الحماية (غير مُوصى به) اضبط ALLOW_DRIZZLE_PUSH_ON_SUPABASE=true.",
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  dbCredentials: { url },
});
