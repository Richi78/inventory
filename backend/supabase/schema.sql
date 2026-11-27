-- ==============================================================================
-- SCHEMA SUPABASE: Inventario Celiciosa
-- Ejecuta este script en el SQL Editor de tu proyecto en Supabase
-- ==============================================================================

-- 1. Habilitar extensión para UUIDs si no está habilitada
create extension if not exists "uuid-ossp";

-- 2. Tabla de ítems de inventario
create table if not exists public.items (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  category text not null check (category in ('Ingrediente', 'Material', 'Limpieza', 'Otros')),
  quantity numeric not null default 0 check (quantity >= 0),
  unit text not null,
  min_threshold numeric not null default 0,
  max_threshold numeric not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Índices para búsquedas rápidas
create index if not exists idx_items_name on public.items using gin (to_tsvector('spanish', name));
create index if not exists idx_items_category on public.items (category);

-- 3. Tabla de movimientos de stock (compras, retiros, ajustes)
create table if not exists public.stock_movements (
  id uuid primary key default uuid_generate_v4(),
  item_id uuid not null references public.items(id) on delete cascade,
  type text not null check (type in ('in', 'out', 'set')),
  amount numeric not null check (amount >= 0),
  previous_quantity numeric not null,
  new_quantity numeric not null,
  reason text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_movements_item_id on public.stock_movements(item_id);

-- 4. Trigger para actualizar automaticamente 'updated_at'
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$ language plpgsql;

drop trigger if exists set_items_updated_at on public.items;
create trigger set_items_updated_at
  before update on public.items
  for each row
  execute function public.handle_updated_at();

-- 5. Configuración de Row Level Security (RLS)
alter table public.items enable row level security;
alter table public.stock_movements enable row level security;

-- Políticas permisivas por defecto para la API (ajustar según autenticación requerida)
create policy "Acceso total a items para usuarios autenticados o con anon key"
  on public.items for all using (true) with check (true);

create policy "Acceso total a movimientos para usuarios autenticados o con anon key"
  on public.stock_movements for all using (true) with check (true);

-- 6. Datos semilla (Seed) iniciales de Celiciosa
insert into public.items (name, category, quantity, unit, min_threshold, max_threshold) values
  ('Azúcar', 'Ingrediente', 1000, 'g', 250, 750),
  ('Almidón yuca', 'Ingrediente', 1000, 'g', 250, 750),
  ('Maicena', 'Ingrediente', 1000, 'g', 250, 750),
  ('Leche en polvo', 'Ingrediente', 800, 'g', 250, 750),
  ('Margarina', 'Ingrediente', 1000, 'g', 250, 750),
  ('Polvo de hornear', 'Ingrediente', 250, 'g', 50, 200),
  ('Goma xantana', 'Ingrediente', 1000, 'g', 100, 500),
  ('Huevo', 'Ingrediente', 90, 'u.', 12, 60),
  ('Esencia de vainilla', 'Ingrediente', 1000, 'mL', 100, 500),
  ('Chocolate cobertura', 'Ingrediente', 1000, 'g', 250, 750),
  ('Bandejas 4u', 'Material', 100, 'u.', 20, 80),
  ('Film transparente', 'Material', 300, 'm', 20, 100),
  ('Etiquetas', 'Material', 500, 'u.', 50, 200),
  ('Detergente líquido', 'Limpieza', 2000, 'mL', 500, 1500)
on conflict do nothing;
