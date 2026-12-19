-- =====================================================================
-- Lista de la compra: esquema de base de datos para Supabase
-- Ejecutar entero en: Supabase > SQL Editor > New query > Run
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------

-- Una lista de la compra. Los productos pertenecen a una lista, no a un
-- usuario, para poder compartirla en el futuro.
create table public.listas (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null default 'Mi lista',
  creada_por  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- Quién puede ver y editar cada lista. Hoy habrá un solo miembro (el
-- login compartido); compartir = añadir más filas aquí.
create table public.miembros (
  lista_id    uuid not null references public.listas (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (lista_id, user_id)
);

-- Productos de una lista. Un producto comprado no se borra: queda
-- tachado al final y sirve para las sugerencias al escribir.
create table public.productos (
  id           uuid primary key default gen_random_uuid(),
  lista_id     uuid not null references public.listas (id) on delete cascade,
  nombre       text not null check (length(trim(nombre)) > 0),
  cantidad     integer not null default 1 check (cantidad > 0),
  comprado     boolean not null default false,
  comprado_en  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Evita "Leche" y "leche " duplicados en la misma lista: al volver a
-- añadirlo se reactiva el que ya existe.
create unique index productos_lista_nombre_unico
  on public.productos (lista_id, lower(trim(nombre)));

-- Notas de un producto (precio en un súper, marca que no interesa...).
-- Se conservan al marcar el producto como comprado.
create table public.notas (
  id           uuid primary key default gen_random_uuid(),
  producto_id  uuid not null references public.productos (id) on delete cascade,
  texto        text not null check (length(trim(texto)) > 0),
  created_at   timestamptz not null default now()
);

create index notas_producto_idx on public.notas (producto_id);

-- Mantiene updated_at y comprado_en al día automáticamente.
create or replace function public.productos_antes_de_guardar()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if new.comprado and (tg_op = 'INSERT' or not old.comprado) then
    new.comprado_en := now();
  elsif not new.comprado then
    new.comprado_en := null;
  end if;
  return new;
end;
$$;

create trigger productos_antes_de_guardar
  before insert or update on public.productos
  for each row execute function public.productos_antes_de_guardar();

-- ---------------------------------------------------------------------
-- Seguridad (Row Level Security): cada usuario solo ve las listas de
-- las que es miembro, y sus productos y notas.
-- ---------------------------------------------------------------------

-- security definer: consulta "miembros" sin pasar por sus propias
-- políticas, evitando recursión infinita.
create or replace function public.es_miembro(p_lista_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.miembros
    where lista_id = p_lista_id and user_id = auth.uid()
  );
$$;

alter table public.listas    enable row level security;
alter table public.miembros  enable row level security;
alter table public.productos enable row level security;
alter table public.notas     enable row level security;

create policy "ver mis listas" on public.listas
  for select to authenticated using (public.es_miembro(id));
create policy "renombrar mis listas" on public.listas
  for update to authenticated using (public.es_miembro(id));

create policy "ver miembros de mis listas" on public.miembros
  for select to authenticated using (public.es_miembro(lista_id));

create policy "productos de mis listas" on public.productos
  for all to authenticated
  using (public.es_miembro(lista_id))
  with check (public.es_miembro(lista_id));

create policy "notas de mis listas" on public.notas
  for all to authenticated
  using (exists (
    select 1 from public.productos p
    where p.id = producto_id and public.es_miembro(p.lista_id)
  ))
  with check (exists (
    select 1 from public.productos p
    where p.id = producto_id and public.es_miembro(p.lista_id)
  ));

-- Crear una lista y hacerse miembro en un solo paso (la app la llama
-- la primera vez que entras si aún no tienes ninguna lista).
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

  return nueva;
end;
$$;

revoke execute on function public.crear_lista(text) from public, anon;
grant execute on function public.crear_lista(text) to authenticated;

-- ---------------------------------------------------------------------
-- Tiempo real: avisa a los demás dispositivos de cada cambio.
-- ---------------------------------------------------------------------
alter table public.notas replica identity full;
alter table public.productos replica identity full;
alter publication supabase_realtime add table public.productos, public.notas;
