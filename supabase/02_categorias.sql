-- =====================================================================
-- Pulido 2: categorías
-- Ejecutar entero en: Supabase > SQL Editor > New query > Run
-- =====================================================================

-- Categorías de una lista (Fruta y verdura, Lácteos...). "orden" decide
-- en qué orden se muestran.
create table public.categorias (
  id          uuid primary key default gen_random_uuid(),
  lista_id    uuid not null references public.listas (id) on delete cascade,
  nombre      text not null check (length(trim(nombre)) > 0),
  orden       integer not null default 0,
  created_at  timestamptz not null default now()
);

create unique index categorias_lista_nombre_unico
  on public.categorias (lista_id, lower(trim(nombre)));

-- Cada producto puede tener una categoría (o ninguna = "Sin categoría").
-- Si se borra la categoría, el producto pasa a "Sin categoría".
-- "orden" lo usaremos en el siguiente paso para arrastrar productos.
alter table public.productos
  add column categoria_id uuid references public.categorias (id) on delete set null,
  add column orden integer not null default 0;

-- Seguridad: igual que el resto, solo los miembros de la lista.
alter table public.categorias enable row level security;

create policy "categorias de mis listas" on public.categorias
  for all to authenticated
  using (public.es_miembro(lista_id))
  with check (public.es_miembro(lista_id));

-- Crea las categorías por defecto en una lista.
create or replace function public.crear_categorias_por_defecto(p_lista_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.categorias (lista_id, nombre, orden)
  select p_lista_id, c.nombre, c.orden
  from (values
    ('Fruta y verdura', 1),
    ('Carne y pescado', 2),
    ('Lácteos y huevos', 3),
    ('Panadería', 4),
    ('Despensa', 5),
    ('Bebidas', 6),
    ('Congelados', 7),
    ('Limpieza', 8),
    ('Higiene', 9)
  ) as c (nombre, orden)
  on conflict do nothing;
$$;

revoke execute on function public.crear_categorias_por_defecto(uuid) from public, anon, authenticated;

-- Las listas nuevas nacen ya con categorías.
create or replace function public.crear_lista(p_nombre text default 'Mi lista')
returns public.listas
language plpgsql
security definer
set search_path = ''
as $$
declare
  nueva public.listas;
begin
  if auth.uid() is null then
    raise exception 'Hace falta iniciar sesión';
  end if;

  insert into public.listas (nombre, creada_por)
  values (coalesce(nullif(trim(p_nombre), ''), 'Mi lista'), auth.uid())
  returning * into nueva;

  insert into public.miembros (lista_id, user_id)
  values (nueva.id, auth.uid());

  perform public.crear_categorias_por_defecto(nueva.id);

  return nueva;
end;
$$;

-- Y la lista que ya tienes, también.
select public.crear_categorias_por_defecto(id) from public.listas;

-- Tiempo real para las categorías.
alter table public.categorias replica identity full;
alter publication supabase_realtime add table public.categorias;
