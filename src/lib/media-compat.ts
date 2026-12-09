import { sql } from "drizzle-orm";
import { db } from "@/db";

let compatibility: Promise<void> | null = null;

/** One narrowly scoped, additive compatibility upgrade for installations of the
 * previous FAROHAA SQL schema. Does not touch RLS, gift data, or any other constraint.
 * The existing DATABASE_URL application connection must own public.media_assets.
 * No per-template migration or storage SQL execution is required from the user.
 */
export async function ensureSupabaseMediaProvider(): Promise<void> {
  if (!compatibility) {
    compatibility = db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('farohaa:media:supabase:v1'))`);
      const result = await tx.execute(sql<{ definition: string }>`
        select pg_get_constraintdef(oid) as definition from pg_constraint
        where conrelid = 'public.media_assets'::regclass
          and conname = 'media_assets_provider_check'
      `);
      const definition = result.rows[0]?.definition;
      if (typeof definition === "string" && !definition.includes("supabase")) {
        await tx.execute(sql`alter table public.media_assets drop constraint media_assets_provider_check`);
        await tx.execute(sql`alter table public.media_assets add constraint media_assets_provider_check
          check (provider in ('supabase', 'catbox', 'external', 'legacy_local'))`);
      }
      // Metadata paths and quotas must never be client-writable. Existing application
      // upload/delete routes already perform authenticated ownership checks server-side.
      await tx.execute(sql`do $$ begin
        if exists (select 1 from pg_roles where rolname = 'authenticated') then
          revoke insert, update, delete on public.media_assets from authenticated;
        end if;
        if exists (select 1 from pg_roles where rolname = 'anon') then
          revoke all on public.media_assets from anon;
        end if;
      end $$`);
    }).catch((error: unknown) => {
      compatibility = null;
      throw error;
    });
  }
  return compatibility;
}
