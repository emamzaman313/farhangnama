# Media signature and image actions implementation plan

**Goal:** Keep like, comment, and support visible while moving secondary media actions into an accessible three-line menu; embed a scannable Farhangnama signature in uploaded post images without covering image content.

**Architecture:** Prepare the media URL before upload, render its QR locally, and upload a canvas-generated image with a branded strip added above the original pixels. Add persisted like/dislike reaction types and present share, download, save, dislike, and fullscreen actions in the post menu.

**Files:** `lib/upload.ts` (upload target and image signature), `components/AdminConsole.tsx` (QR and upload target), `components/PostCard.tsx` (menu/actions/reactions), `app/page.tsx` and `lib/types.ts` (reaction loading/types), `app/globals.css` (menu styling), one Supabase migration (reaction type and update policy).

**Sequence:** (1) Add typed reactions and migration. (2) Add prepared image upload and QR signature. (3) Refactor post interactions into the menu and wire persistent dislike/download/fullscreen. (4) Review changed files and diff for consistency.

**Constraints:** Preserve all original image pixels; the QR and brand text live in added canvas space. Keep existing comment, like, and support actions visible. Do not alter videos, avatars, or music uploads.
