-- =====================================================================
-- Mejora: imagen de fondo en cada lista
-- Ejecutar entero en: Supabase > SQL Editor > New query > Run
-- =====================================================================

-- 1) Columna con la ruta de la imagen dentro del bucket (null = sin fondo)
alter table public.listas add column fondo text;

-- 2) Bucket "fondos" (una carpeta de archivos de Supabase Storage).
--    Público para LEER: la URL lleva el id de la lista, que no se puede adivinar.
--    Solo JPEG y máximo 2 MB (la app ya reduce la foto antes de subirla).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fondos', 'fondos', true, 2097152, array['image/jpeg']);

-- 3) Permisos para ESCRIBIR: cada imagen se guarda en una carpeta con el id
--    de su lista ("<lista_id>/<fecha>.jpg"), y solo los miembros de esa
--    lista pueden subir o borrar ahí.
create policy "subir fondos de mis listas" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'fondos'
    and public.es_miembro(((storage.foldername(name))[1])::uuid)
  );

create policy "borrar fondos de mis listas" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'fondos'
    and public.es_miembro(((storage.foldername(name))[1])::uuid)
  );
