-- ============================================================================
-- LuminaPOS - Migration 010: Security & RLS Hardening
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor -> New Query -> Run

-- 1. Harden helper functions with explicit search_path to prevent hijacking
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND active = TRUE;
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND active = TRUE
  );
$$;

-- 2. Tighten permissive policies so deactivated users are immediately blocked at DB layer
--    and cashiers cannot delete transaction_items directly.

-- PROFILES
DROP POLICY IF EXISTS "profiles_read" ON public.profiles;
CREATE POLICY "profiles_read" ON public.profiles FOR SELECT TO authenticated
  USING (public.is_active_user() OR id = auth.uid());

-- BUSINESS SETTINGS
DROP POLICY IF EXISTS "settings_read" ON public.business_settings;
CREATE POLICY "settings_read" ON public.business_settings FOR SELECT TO authenticated
  USING (public.is_active_user());

-- CATALOG
DROP POLICY IF EXISTS "categories_read" ON public.categories;
CREATE POLICY "categories_read" ON public.categories FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "products_read" ON public.products;
CREATE POLICY "products_read" ON public.products FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "variants_read" ON public.product_variants;
CREATE POLICY "variants_read" ON public.product_variants FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "inv_mov_read" ON public.inventory_movements;
CREATE POLICY "inv_mov_read" ON public.inventory_movements FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "inv_mov_insert" ON public.inventory_movements;
CREATE POLICY "inv_mov_insert" ON public.inventory_movements FOR INSERT TO authenticated
  WITH CHECK (public.is_active_user());

-- CUSTOMERS & ORDERS
DROP POLICY IF EXISTS "customers_read_write" ON public.customers;
CREATE POLICY "customers_read_write" ON public.customers FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "customers_insert_update" ON public.customers;
CREATE POLICY "customers_insert_update" ON public.customers FOR INSERT TO authenticated
  WITH CHECK (public.is_active_user());

DROP POLICY IF EXISTS "customers_update" ON public.customers;
CREATE POLICY "customers_update" ON public.customers FOR UPDATE TO authenticated
  USING (public.is_active_user()) WITH CHECK (public.is_active_user());

DROP POLICY IF EXISTS "orders_all_auth" ON public.orders;
CREATE POLICY "orders_all_auth" ON public.orders FOR ALL TO authenticated
  USING (public.is_active_user()) WITH CHECK (public.is_active_user());

DROP POLICY IF EXISTS "order_items_all_auth" ON public.order_items;
CREATE POLICY "order_items_all_auth" ON public.order_items FOR ALL TO authenticated
  USING (public.is_active_user()) WITH CHECK (public.is_active_user());

-- TRANSACTIONS & ITEMS
DROP POLICY IF EXISTS "tx_read" ON public.transactions;
CREATE POLICY "tx_read" ON public.transactions FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "tx_insert" ON public.transactions;
CREATE POLICY "tx_insert" ON public.transactions FOR INSERT TO authenticated
  WITH CHECK (public.is_active_user());

DROP POLICY IF EXISTS "tx_items_read" ON public.transaction_items;
CREATE POLICY "tx_items_read" ON public.transaction_items FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "tx_items_insert" ON public.transaction_items;
CREATE POLICY "tx_items_insert" ON public.transaction_items FOR INSERT TO authenticated
  WITH CHECK (public.is_active_user());

-- Critical fix: previously ANY authenticated user could delete transaction_items
DROP POLICY IF EXISTS "tx_items_delete_auth" ON public.transaction_items;
DROP POLICY IF EXISTS "tx_items_delete_mgr" ON public.transaction_items;
CREATE POLICY "tx_items_delete_mgr" ON public.transaction_items FOR DELETE TO authenticated
  USING (public.get_my_role() IN ('ADMIN', 'MANAGER'));

-- CASH SHIFTS & MOVEMENTS
DROP POLICY IF EXISTS "shifts_all_auth" ON public.cash_shifts;
CREATE POLICY "shifts_all_auth" ON public.cash_shifts FOR ALL TO authenticated
  USING (public.is_active_user()) WITH CHECK (public.is_active_user());

DROP POLICY IF EXISTS "cash_mov_read" ON public.cash_movements;
CREATE POLICY "cash_mov_read" ON public.cash_movements FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "cash_mov_insert" ON public.cash_movements;
CREATE POLICY "cash_mov_insert" ON public.cash_movements FOR INSERT TO authenticated
  WITH CHECK (public.is_active_user());

-- PERIOD CLOSURES & ACTIVITY LOGS
DROP POLICY IF EXISTS "closures_read" ON public.period_closures;
CREATE POLICY "closures_read" ON public.period_closures FOR SELECT TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "logs_insert_auth" ON public.activity_logs;
CREATE POLICY "logs_insert_auth" ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (public.is_active_user());
