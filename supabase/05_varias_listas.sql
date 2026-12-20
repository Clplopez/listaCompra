-- =====================================================================
-- Mejora: varias listas por usuario
-- Ejecutar entero en: Supabase > SQL Editor > New query > Run
-- =====================================================================

-- Crear y renombrar listas ya estaba permitido. Falta poder borrarlas.
-- Al borrar una lista se borran solos sus productos, notas, categorías y
-- miembros (todas las tablas tienen "on delete cascade").
create policy "borrar mis listas" on public.listas
  for delete to authenticated using (public.es_miembro(id));
