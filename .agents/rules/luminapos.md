---
trigger: always_on
---

# LuminaPOS (Zajtain) — Project Context & Rules

## 1. Business & Communication
- **Production business:** **Zajtain** (CDMX, Mexico) — food/deli production & delivery to retail/business stores and individual clients.
- **Language:** Always respond in **Spanish**, concise and clear.
- **Golden rule:** Never break or alter existing working features ("deja lo que ya funciona").

## 2. Repository, External Drive & Deploy Workflow
- **Repo path:** `/Volumes/SalemHD/luminapos` (external **ExFAT** drive, branch `main`).
- **ExFAT rule (MANDATORY before git commits):** macOS creates `._*` AppleDouble files on ExFAT. Always run `dot_clean -m .git` before `git add` / `git commit`, and keep `--exclude '**/._*'` in Vitest.
- **Verification before commit:** Always run `npm run test && npm run build` (`vitest run --exclude '**/._*'` + `tsc && vite build`).
- **Deploy:** Commit to `main`; the user pushes via **GitHub Desktop** (`Push origin`), which auto-deploys to Vercel (`https://luminapos-three.vercel.app`). Never push directly unless explicitly asked.

## 3. Cloud Backend (Supabase PostgreSQL + Realtime)
- **Supabase project:** `https://ijvtekigqongwfgzbbyf.supabase.co` (Auth, PostgreSQL, Realtime, RLS, `GRANT` privileges all live; owner admin `antoniosalemdet@gmail.com`).
- **Migrations:** Located in `supabase/migrations/001` through `009_complete_repair_all.sql` (idempotent master repair including Postgres 15+ `GRANT`s, `profiles.email`, `transactions.delivery_signature`, `orders.stock_added`, RLS policies, and Realtime).
- **Sync & Offline Architecture:**
  - `services/supabaseWrites.ts`: Resilient writes returning `{ ok, error }` with auto-fallback for optional columns and `sanitizeBusinessSettingsForSupabase`.
  - `services/supabaseSync.ts`: Maps Supabase UUIDs back to canonical app IDs (`c.code`, `p.legacy_id`, `v.legacy_id`) so Mac and Samsung/Android PWA stay consistent.
  - `utils/syncHelpers.ts`: Pure tested helpers (`mergeRemoteSettings`, `mergeTransactionsSafely`, `sanitizeBusinessSettingsForSupabase`, customer/ticket migration helpers). Never overwrite configured business identity/logo with default `Mi Negocio`.
  - `services/supabaseMigrator.ts`: Uploads `business_settings` first, supports `replaceExisting: true` (deleting child tables before parents to respect FK constraints), and `StoreContext.tsx` suspends Realtime (`setSyncSuspended`) during full restore/migration.
  - `components/StoreContext.tsx`: Persistent offline retry queues (`lumina_pending_tx_ids`, `lumina_pending_order_ids`) + `window` `online` auto-flush. Legacy Google Sheets auto-sync is disabled when Supabase is configured.

## 4. Key Implemented Workflows & Safeguards
- **Orders ↔ POS ↔ Inventory (`pages/Orders.tsx`, `pages/POS.tsx`):**
  - Exact shortfall `+ Lote` button (`max(0, qty - stock)`) with idempotent `stockAdded` lock in Supabase.
  - Smart batch-check on `Entregar` if `!order.stockAdded` and shortfall exists.
  - Auto-detection banner in `POS.tsx` when selecting a customer with active orders (`Cargar Pedido` links `sourceOrderId`).
  - Discreet `✓` ("Cerrar sin POS") button on `READY` order cards to mark `COMPLETED` without double-charging.
- **Digital Delivery Signature (`components/SignaturePadModal.tsx`, `pages/POS.tsx`, `pages/SalesHistory.tsx`):**
  - For `BUSINESS` clients: anti-reuse folio watermark, SHA-256 verification seal, consent notice, read-only lock, and 58mm thermal raster printing.
- **58mm Thermal Tickets (`utils/escPosHelper.ts`, `utils/printService.ts`):**
  - 2-line word-wrapped item layout, Folio & Date on separate lines (no truncation), virtual stock allocation across individual production tickets.
- **Accounting & UX:**
  - Accounting Cutoff Date (`accountingCutoffDate`), selective ticket exclusion (`excludeFromReports`), Customer Orders tab & Selective Credit Reconciliation (`pages/Customers.tsx`), CashRegister "Cuadrar / Reiniciar" modal, lazy keep-alive tab state (`visitedViews` in `App.tsx`), auto-purge cancelled transactions older than 30 days, and `SalesHistory` default sort by `DATE` descending.
