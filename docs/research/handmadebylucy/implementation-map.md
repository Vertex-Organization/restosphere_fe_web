# handmadebylucy.eu admin -> RestoSphere

Reference only (UI patterns, not branding). Source studied: `/admin/products`, `/products/new`, `/products/:id`, `/categories`, `/banners`, `/content`, `/shipping`, `/settings`, `/team`.

## Route map

| Source | Local | Workspace |
| --- | --- | --- |
| `/admin/products` | `/staff/manager/menu` | Manager |
| `/admin/products/new`, `/:id` | `/staff/manager/menu/new`, `/:id/edit` | Manager |
| `/admin/categories` | `/staff/manager/menu/categories` | Manager |
| `/admin/banners` | `/staff/manager/banners` | Manager |
| `/admin/content` | `/staff/admin/content`, `/content/new`, `/content/edit?page=` | Admin |
| `/admin/settings` (store info) | `/staff/admin/restaurant` (existing) | Admin |
| `/admin/settings` (announcement bar) | not built yet | Admin |
| `/admin/team` | `/staff/admin/users`, `/roles` (existing) | Admin |
| `/admin/inventory`, orders, customers, payments, shipping | deferred / existing cashier-manager pages | - |

Split rule: day-to-day selling content (dishes, categories, promo images) belongs to Manager; site-wide, legal and account configuration belongs to Admin.

## Product workflow adopted for dishes

- Row actions: preview, edit, copy to draft, feature, hide/show, archive/restore.
- Archive = backend `DISCONTINUED` (history kept, restorable). Draft and featured are browser-local (`src/api/storefront/menuMeta.ts`) because the backend has no such fields.
- Image: file picked, forced square crop (move, 8 handles, arrow keys), exported 1200x1200 WebP, then uploaded via the existing `menu/images` endpoint. Backend keeps one `imageUrl` per dish, so there is a single cover image.
- List: search, category, visibility, sort, 8 per page. Archived dishes only show when requested.

## Needs backend (browser-local today, `src/api/storefront/`)

`banners.ts`, `content.ts`, `menuMeta.ts` use `localStorage`. Swap `createLocalStore` for API services when endpoints exist: dish `featured`/`hidden`, banner CRUD with order and visibility, content page CRUD with draft/published/archived.

## Checks

`tsc -b`, `npm run lint`, `npm run build` pass. `node --test scripts/image-crop.test.mjs scripts/storefront-rules.test.mjs scripts/manager-menu-editor.test.mjs scripts/admin-routing.test.mjs`: 17 pass. Authenticated browser comparison not run (no staff credentials).
