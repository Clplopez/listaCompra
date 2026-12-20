-- =====================================================================
-- Mejora: poder renombrar y mover la categoría "Otros"
-- Ejecutar entero en: Supabase > SQL Editor > New query > Run
-- =====================================================================

-- "Otros" no es una categoría de verdad (son los productos sin categoría),
-- así que su nombre y su posición se guardan en la propia lista.
-- otros_posicion = cuántas categorías hay por encima (0 = la primera).
alter table public.listas
  add column otros_nombre text not null default 'Otros'
    check (length(trim(otros_nombre)) > 0),
  add column otros_posicion integer not null default 0
    check (otros_posicion >= 0);
