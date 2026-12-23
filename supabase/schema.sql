-- Optional MyAtoms project snapshots. Apply once in a dedicated Supabase project.
begin;
create table public.myatoms_projects (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 project_id uuid not null,
 snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'
   and snapshot ? 'id' and snapshot ->> 'id' = project_id::text
   and snapshot ? 'versions' and jsonb_typeof(snapshot -> 'versions') = 'array'),
 revision bigint not null default 1 check (revision > 0),
 primary key (owner_id, project_id)
);
alter table public.myatoms_projects enable row level security;
revoke all on public.myatoms_projects from public, anon, authenticated;
grant select, insert, update on public.myatoms_projects to authenticated;
create policy project_owner on public.myatoms_projects for all to authenticated
 using ((select auth.uid()) = owner_id)
 with check ((select auth.uid()) = owner_id);
commit;
