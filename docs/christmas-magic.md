# Christmas Magic — سحر الكريسماس 🎄

A free, four-chapter gift experience using the existing FAROHAA template, customization, upload, scheduling, and publication systems. No new database tables, authentication, or storage providers.

## Catalog change

- New selectable ID: `christmas`.
- `TEMPLATES` contains only Christmas Magic. The old definitions remain in `LEGACY_TEMPLATES` exclusively so published links and their existing configurations continue working.
- Existing paid/commercial catalog records and all gifts, links, orders, and entitlements are left intact. The retired free built-in templates are hidden from new selection.
- No per-template SQL is required: the code catalog is authoritative and each free template is mirrored idempotently on publication to satisfy existing foreign keys. The old migration remains as historical, optional SQL and does not delete gift rows.
- `supabase/schema.sql` includes the same catalog release for fresh installs.

## Configuration

The same `gifts.config` JSON field stores:

| Field | Purpose | Server limit |
|---|---|---|
| `christmasMessage` | The personalized message inside Santa's envelope | 900 characters |
| `photoUrl` | Main gift/recipient photo | Existing safe media URL validation |
| `photos` | Up to three additional photos and captions | 3 entries; 60-character captions |
| `newYearWish` | Wish revealed when the recipient lights the star | 400 characters |
| `closing` | Optional short closing line | 180 characters |

The existing `gifts.message` is the gift message shown after opening the parcel. Recipient/sender names, external surprise URL, effect selection, and unlock time still use the existing gift fields. Images use the unified compressed Supabase Storage pipeline and existing media asset tracking; see `docs/supabase-storage.md`.

## Chapters and real interactions

1. **Winter night:** generated 97 KB background, SVG evergreen, warm light strand, 30 deterministic CSS snow particles, cinematic recipient name, and opening CTA.
2. **Santa's letter:** wax-sealed envelope, hinged flap and rising paper. Text reveals progressively; an explicit skip-reading button is available. The next chapter stays locked until the letter is opened and read.
3. **Gift:** independent front/side/top planes, golden bow and ribbon. The ribbon unwraps before the lid lifts and light appears. A photo develops into a printed card, the gift message appears, and optional external surprise link opens with `noopener noreferrer`. Additional photos have previous/next controls.
4. **New Year:** tapping the star lights it and reveals the personalized wish. The recipient can replay the full experience or revisit the gift. Existing recipient reactions appear after the wish is revealed.

## Shared preview and published view

- `TemplateRuntime` renders the same `ChristmasTemplate` for the existing studio preview and full-screen preview.
- The public gift view uses that same component with `onOpen`, which calls the existing `openGiftAction`. Before this user gesture the server sends only non-secret envelope metadata, never customization/messages/photos.
- A scheduled gift still uses the existing server-enforced countdown. There is no way to bypass the unlock time through the Christmas chapter controls.
- OG image and per-gift PWA manifest use the Christmas template. Gift pages and their OG routes retain their existing `noindex` headers.

## Files and performance

- `christmas-template.tsx`: chapter state, interaction guards, cancellable timers, text reveal, photo navigation and completion callback.
- `christmas-art.tsx`: SVG tree/envelope, CSS 3D parcel, deterministic snow.
- `christmas-magic.css`: all new styling is namespaced under `cm-` / `.cm-experience`. The platform's design tokens, header, forms, buttons and navigation are unchanged.
- Snow uses CSS transforms, not an animation loop or canvas. Users can turn it off.
- `prefers-reduced-motion` disables snowfall and visual motion and shortens interaction waits without changing functionality.
- Repeated taps are guarded, all scene timers are cleaned up on unmount, and user text is rendered as React text (never HTML).
- Long messages, missing photos, mobile widths and failed image loading have readable fallbacks.

## Validation

Test the existing studio flow: choose Christmas Magic, customize both messages/photo/wish, preview all chapters, publish, open the private link, open Santa's envelope, open the parcel, light the wish, and replay. Check scheduling, owned editing, additional-photo navigation, no horizontal scrolling at 320/390 px, reduced-motion behavior, and the OG endpoint.

Live Supabase Storage requires the deployment's Supabase URL and server-only service key. Do not treat a successful URL-based photo preview as proof of a successful live Storage upload.
