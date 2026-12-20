-- =====================================================================
-- Mejora: color de la app, guardado en cada lista
-- Ejecutar entero en: Supabase > SQL Editor > New query > Run
-- =====================================================================

-- Color en formato #rrggbb. Por defecto, el verde de siempre.
alter table public.listas
  add column color text not null default '#059669'
  check (color ~ '^#[0-9a-fA-F]{6}$');

-- Tiempo real: si cambias el color en un móvil, cambia también en el otro.
alter table public.listas replica identity full;
alter publication supabase_realtime add table public.listas;
