# Supabase Storage + code-first templates

## What changed

- Catbox upload/delete/network code is removed. No new images are sent to Catbox or local disk.
- Existing Catbox URLs and old local-file read routes remain for backwards compatibility; existing private gift links are not rewritten or deleted.
- Free template availability comes from `src/lib/templates.ts`, not a database seed. Before publishing a gift, the app idempotently mirrors its definition into the existing `templates` table to satisfy installations with a template foreign key. No per-template SQL execution is needed. Existing commercial records/prices are not overwritten.
- The existing database, account, gift configuration, publishing, schedule and reaction systems are retained.

## Setup

1. Keep the existing PostgreSQL `DATABASE_URL` (or `SUPABASE_DB_URL`). A fresh database still needs the one-time `supabase/schema.sql` installation. This is different from adding templates.
2. Set `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`) and server-only `SUPABASE_SERVICE_ROLE_KEY`.
3. Optionally set `SUPABASE_STORAGE_BUCKET` (default `farohaa-gifts`). Use a dedicated **private** bucket. The server checks/creates it on first upload; it refuses an existing public bucket rather than silently changing unrelated bucket permissions.
4. The first upload runs a narrowly scoped compatibility check for the previous FAROHAA `media_assets_provider_check` to allow provider `supabase` and removes direct API-role writes to media metadata. `DATABASE_URL` needs ownership of `public.media_assets` for that one-time upgrade. No RLS policies are removed. Other tables/constraints/data are not changed.
5. New projects get those grants and checks directly from `supabase/schema.sql`.

The server uses the secret key only after checking the FAROHAA session and resource ownership. Never expose it via a `NEXT_PUBLIC_` variable. Do not create public SELECT/INSERT storage.objects policies for this bucket. The application signs reads after its own checks.

## Image resource budget

- Up to 8 MiB per original input; full multipart request is bounded even without Content-Length.
- Large images are reduced in the browser before transmission when supported.
- Server verifies actual decoding/type and rejects SVGs, corrupt input, MIME mismatches and images exceeding 24 megapixels.
- EXIF orientation is applied; metadata/GPS data is stripped by re-encoding.
- Canonical WebP: at most 1440×1440, quality 78; max stored file 2 MiB. Oversized output receives one smaller 1080px/quality-65 pass. Animated inputs use a static first frame.
- Identical uploaded bytes are deduplicated **within the same account** by SHA-256, before remote upload. In-flight requests are coalesced. The object path is deterministic, so retries after a database save failure do not create another object.
- No automatic cross-user sharing of private objects.
- Default active quota: 50 MiB / 200 images per user. Defaults can be changed via `STORAGE_USER_QUOTA_MB`, `STORAGE_USER_MAX_IMAGES` and `UPLOAD_RATE_LIMIT`.
- Encoding cache is capped; only two transformations run concurrently. No paid Supabase on-demand transformations are used.

## Stable links, signed reads and permissions

Configurations store `/api/media/<uuid>.webp`, never an expiring signed URL.

- Upload/delete/list requests require the existing authenticated account.
- Users can preview their own uploaded images before publication.
- Visitors can read an image only if an unlocked, published, non-revoked gift owned by the media owner references that stable URL.
- Signing validates the configured bucket, owner prefix, content hash and canonical stable URL before using the privileged Storage client. A forged database record cannot point at another user's object.
- Read route sends a short private cacheable 302 to a 5-minute signed URL. The application server does not relay full image bytes.
- A shared/obtained signed URL can be used until it expires. This is not DRM; do not claim that shared links are impossible to copy. Gift `noindex` / `no-referrer` remain intact.
- Deletion is blocked while any of that user's gifts still references the image. Unused owned objects are removed from Storage and then soft-deleted in the metadata table. Legacy providers are never called for remote deletion.

## Failure behavior

Missing Supabase secrets return `503 STORAGE_NOT_CONFIGURED` after validation. Storage/network/quota errors produce a real failure, never a fabricated image URL or a silent fallback to another host. Database/object storage are separate systems: a rare object uploaded before a DB transaction failure can remain; retrying the same file reuses that object. Monitor bucket usage and reconcile orphan objects through an explicitly reviewed maintenance job if required.

## Drafts and editing

The studio offers an account-specific seven-day draft on the same device, debounced by 800ms. It contains only form JSON/image references, not binaries, passwords or auth tokens. Restore is explicit so it cannot silently overwrite new work. Drafts clear after successful publication; editing an existing gift uses the existing owned `?edit=<id>` route and does not create another gift.

## Deployment verification

`/api/health` reports `imageHost: supabase-storage`, `storageConfigured` and `templateCatalog: code`. A configured environment is not proof of a successful live upload: verify upload, preview, scheduled access denial, publication, deduplication and deletion against the actual Supabase project after adding credentials.
