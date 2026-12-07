import { PGlite } from '@electric-sql/pglite'
import { readdir, readFile } from 'node:fs/promises'

/** Disposable PostgreSQL. These stubs supply only the platform objects used by our migrations. */
export async function testDatabase(){
  const pg=new PGlite()
  await pg.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to authenticated, service_role;
    create schema storage;
    create table storage.buckets(id text primary key,name text, public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select,insert,update,delete on storage.objects to authenticated;
    create publication supabase_realtime;
  `)
  const directory=new URL('../../supabase/migrations/', import.meta.url)
  for(const name of (await readdir(directory)).filter(x=>x.endsWith('.sql')).sort()){
    await pg.exec(await readFile(new URL(name,directory),'utf8'))
  }
  const ids=Array.from({length:6},(_,i)=>'00000000-0000-4000-8000-00000000000'+(i+1))
  for(const [index,id] of ids.entries()){
    await pg.query('insert into auth.users values($1)',[id])
    if(index<5) await pg.query('update public.pis_members set user_id=$1 where slot=$2',[id,index+1])
  }
  return {pg,ids}
}
