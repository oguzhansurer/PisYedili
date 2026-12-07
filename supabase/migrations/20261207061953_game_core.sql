-- Five permanent slots. Binding an Auth UUID is a trusted, out-of-band operation.
create schema pis_private;
revoke all on schema pis_private from public, anon, authenticated;
grant usage on schema pis_private to authenticated;

create table public.pis_members (
  slot smallint primary key check (slot between 1 and 5),
  user_id uuid unique references auth.users(id) on delete set null,
  name text not null check (length(name) between 1 and 40),
  nickname text not null check (length(nickname) between 1 and 40),
  enabled boolean not null default true,
  birthday date,
  avatar_path text,
  check (slot <> 1 or enabled)
);
insert into public.pis_members(slot,name,nickname) values
 (1,'Oğuzhan','Ogi Su'),(2,'Beyza','HPR'),(3,'Deniz','Reçel'),(4,'Menşure','Fıstık Tanesi'),(5,'Dilan','Şilla');

create table public.pis_rooms (
  id uuid primary key, code text not null unique check(code ~ '^[0-9]{6}$'),
  version integer not null check(version > 0),
  state jsonb not null, updated_at timestamptz not null default now()
);
create table public.pis_seats (
  user_id uuid primary key references public.pis_members(user_id) on delete cascade,
  room_id uuid not null references public.pis_rooms on delete cascade
);
create index pis_seats_room on public.pis_seats(room_id);
create table public.pis_operations (
  user_id uuid not null references public.pis_members(user_id) on delete cascade,
  operation_id uuid not null, fingerprint text not null, created_at timestamptz not null default now(),
  primary key(user_id,operation_id)
);
create index pis_operations_time on public.pis_operations(created_at);
create table public.pis_matches (
  id uuid primary key, room_id uuid not null, code text not null,
  started_at timestamptz not null, ended_at timestamptz not null default now(),
  player_ids uuid[] not null, winners uuid[] not null, scores jsonb not null,
  hand_count integer not null, detail jsonb not null, facts jsonb not null
);
create index pis_matches_date on public.pis_matches(ended_at desc,id);
create index pis_matches_players on public.pis_matches using gin(player_ids);
create table public.pis_signals (
  user_id uuid primary key references public.pis_members(user_id) on delete cascade,
  revision bigint not null default 1
);
create table public.pis_notices (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.pis_members(user_id),
  from_id uuid not null references public.pis_members(user_id), kind text not null, code text not null,
  created_at timestamptz not null default now()
);
create index pis_notices_recipient on public.pis_notices(user_id,created_at desc);
create table public.pis_rule_sets (
  id uuid primary key, owner_id uuid not null references public.pis_members(user_id),
  name text not null check(length(name) between 1 and 64), rules jsonb not null,
  is_default boolean not null default false
);
create unique index pis_rule_sets_default on public.pis_rule_sets(is_default) where is_default;
create index pis_rule_sets_owner on public.pis_rule_sets(owner_id);

do $$
declare n text;
begin
  foreach n in array array['pis_members','pis_rooms','pis_seats','pis_operations','pis_matches','pis_signals','pis_notices','pis_rule_sets'] loop
    execute format('alter table public.%I enable row level security', n);
    execute format('revoke all privileges on public.%I from public, anon, authenticated',n);
    execute format('grant select,insert,update,delete on public.%I to service_role',n);
  end loop;
end $$;

create function pis_private.is_member() returns boolean language sql stable security definer
set search_path = '' as $$ select exists(select 1 from public.pis_members where enabled and user_id=(select auth.uid())) $$;
create function pis_private.in_room(wanted uuid) returns boolean language sql stable security definer
set search_path = '' as $$
  select pis_private.is_member() and exists(select 1 from public.pis_seats where user_id=(select auth.uid()) and room_id=wanted)
$$;
revoke all on function pis_private.is_member(), pis_private.in_room(uuid) from public,anon;
grant execute on function pis_private.is_member(), pis_private.in_room(uuid) to authenticated;

grant select on public.pis_signals to authenticated;
create policy pis_own_signal on public.pis_signals for select to authenticated
 using(user_id=(select auth.uid()) and (select pis_private.is_member()));
alter publication supabase_realtime add table public.pis_signals;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('pis-avatars','pis-avatars',false,524288,array['image/webp']);
create policy pis_avatar_read on storage.objects for select to authenticated
 using(bucket_id='pis-avatars' and (select pis_private.is_member()));
create policy pis_avatar_create on storage.objects for insert to authenticated
 with check(bucket_id='pis-avatars' and (select pis_private.is_member()) and name=(select auth.uid())::text || '/photo.webp');
create policy pis_avatar_edit on storage.objects for update to authenticated
 using(bucket_id='pis-avatars' and name=(select auth.uid())::text || '/photo.webp' and (select pis_private.is_member()))
 with check(bucket_id='pis-avatars' and name=(select auth.uid())::text || '/photo.webp' and (select pis_private.is_member()));
create policy pis_avatar_delete on storage.objects for delete to authenticated
 using(bucket_id='pis-avatars' and name=(select auth.uid())::text || '/photo.webp' and (select pis_private.is_member()));

-- Only the trusted application calls these invoker RPCs, using its service role.
-- Validate scope again inside the write transaction, after locking.
create function public.pis_commit(
 p_actor uuid, p_op uuid, p_fingerprint text, p_action text, p_room uuid,
 p_version integer, p_code text, p_state jsonb, p_extra jsonb
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
  prior text; actor_slot integer; old_version integer; seated uuid; target uuid;
  audience uuid[] := array[p_actor]; ids uuid[]; result jsonb; body jsonb; affected uuid; new_host text;
begin
  -- Five members total. Serialize the short persistence section to protect both seat and room changes.
  perform pg_advisory_xact_lock(7157106);
  select slot into actor_slot from public.pis_members where user_id=p_actor and enabled;
  if actor_slot is null then raise exception 'PIS_FORBIDDEN'; end if;
  select fingerprint into prior from public.pis_operations where user_id=p_actor and operation_id=p_op;
  if found then
    if prior <> p_fingerprint then raise exception 'PIS_OPERATION'; end if;
    return false;
  end if;
  select room_id into seated from public.pis_seats where user_id=p_actor;
  if (select count(*) from public.pis_operations where user_id=p_actor and created_at >= now()-interval '1 minute')>=120
  then raise exception 'PIS_RATE'; end if;
  target := (p_extra->>'targetId')::uuid;
  if p_action in ('profile','admin') then
    if p_action='profile' then target:=p_actor;
    elsif actor_slot<>1 then raise exception 'PIS_FORBIDDEN'; end if;
    if not exists(select from public.pis_members where user_id=target) then raise exception 'PIS_MEMBER'; end if;
    update public.pis_members set
      name=coalesce(p_extra->>'name',name), nickname=coalesce(p_extra->>'nickname',nickname),
      enabled=coalesce((p_extra->>'enabled')::boolean,enabled),
      birthday=case when p_extra?'birthday' then (p_extra->>'birthday')::date else birthday end,
      avatar_path=case when p_extra?'avatarPath' then p_extra->>'avatarPath' else avatar_path end
     where user_id=target;
    if p_action='admin' and p_extra->>'enabled'='false' then
      select room_id into affected from public.pis_seats where user_id=target;
      select state into body from public.pis_rooms where id=affected;
      if body is not null then
        if body->>'status'='playing' then
          body:=jsonb_set(body,'{remainingMs}',case when body#>>'{game,deadline}' is null then 'null'::jsonb
            else to_jsonb(greatest(0,(body#>>'{game,deadline}')::bigint-(extract(epoch from now())*1000)::bigint)) end);
          body:=jsonb_set(jsonb_set(body,'{status}','"paused"'),'{game,deadline}','null');
        end if;
        if body->>'hostId'=target::text then
          select p->>'id' into new_host from jsonb_array_elements(body->'players') p
          join public.pis_members m on m.user_id=(p->>'id')::uuid and m.enabled limit 1;
          if new_host is not null then body:=jsonb_set(body,'{hostId}',to_jsonb(new_host)); end if;
        end if;
        update public.pis_rooms set state=body,version=version+1,updated_at=now() where id=affected;
      end if;
    end if;
    select array_agg(user_id) into audience from public.pis_members where enabled and user_id is not null;
  elsif p_action in ('saveRules','defaultRules') then
    if p_action='defaultRules' then
      if actor_slot<>1 then raise exception 'PIS_FORBIDDEN'; end if;
      delete from public.pis_rule_sets where is_default;
    elsif (select count(*) from public.pis_rule_sets where owner_id=p_actor and not is_default)>=20
    then raise exception 'PIS_RULE_LIMIT'; end if;
    insert into public.pis_rule_sets values(p_op,p_actor,p_extra->>'name',p_extra->'rules',p_action='defaultRules');
  else
    if p_action='create' then
      if seated is not null then raise exception 'PIS_SEATED'; end if;
      insert into public.pis_rooms(id,code,version,state) values(p_room,p_code,1,p_state);
    else
      select version,state into old_version,body from public.pis_rooms where id=p_room for update;
      if old_version is null or old_version is distinct from p_version then raise exception 'PIS_VERSION'; end if;
      if p_action='join' then
        if seated is not null or body->>'status'<>'lobby' then raise exception 'PIS_SEATED'; end if;
      elsif seated is distinct from p_room then raise exception 'PIS_FORBIDDEN'; end if;
      if p_action in ('rules','start','pause','resume','rematch','nextHand') and (body->>'hostId')::uuid<>p_actor
      then raise exception 'PIS_FORBIDDEN'; end if;
      select array_agg(user_id) into audience from public.pis_seats where room_id=p_room;
      if p_state is null then delete from public.pis_rooms where id=p_room;
      else update public.pis_rooms set state=p_state, version=version+1, updated_at=now() where id=p_room; end if;
    end if;
    if p_state is not null then
      select array_agg((player->>'id')::uuid) into ids from jsonb_array_elements(p_state->'players') as player;
      if cardinality(ids) not between 1 and 5 or exists(
        select from unnest(ids) i where not exists(select from public.pis_members where user_id=i and
          (enabled or (p_action not in ('start','resume') and exists(select from public.pis_seats where user_id=i and room_id=p_room))))
      ) then raise exception 'PIS_MEMBER'; end if;
      delete from public.pis_seats where room_id=p_room and not(user_id=any(ids));
      insert into public.pis_seats(user_id,room_id) select i,p_room from unnest(ids) i
        where not exists(select from public.pis_seats where user_id=i and room_id=p_room);
      audience:=audience || ids;
    end if;
    if p_action='invite' then
      if target=p_actor or not exists(select from public.pis_members where user_id=target and enabled)
      then raise exception 'PIS_MEMBER'; end if;
      if exists(select from public.pis_notices where user_id=target and from_id=p_actor and code=p_code and created_at>now()-interval '30 seconds')
      then raise exception 'PIS_INVITE_RATE'; end if;
      insert into public.pis_notices(id,user_id,from_id,kind,code) values(p_op,target,p_actor,'invite',p_code);
      audience:=array_append(audience,target);
    end if;
    result:=p_extra->'match';
    if result is not null then
      insert into public.pis_matches(id,room_id,code,started_at,player_ids,winners,scores,hand_count,detail,facts)
      values ((result->>'id')::uuid,p_room,p_code,(result->>'startedAt')::timestamptz,ids,
        array(select jsonb_array_elements_text(result->'winners')::uuid),result->'scores',(result->>'handCount')::int,result->'detail',result->'facts');
    end if;
  end if;
  insert into public.pis_operations(user_id,operation_id,fingerprint) values(p_actor,p_op,p_fingerprint);
  insert into public.pis_signals(user_id)
    select distinct x from unnest(audience) x where x is not null
    on conflict(user_id) do update set revision=public.pis_signals.revision+1;
  return true;
end $$;
revoke all on function public.pis_commit(uuid,uuid,text,text,uuid,integer,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.pis_commit(uuid,uuid,text,text,uuid,integer,text,jsonb,jsonb) to service_role;

create function public.pis_context(p_actor uuid,p_op uuid default null,p_join_code text default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
  'members',(select jsonb_agg(to_jsonb(m) order by slot) from public.pis_members m where user_id is not null and (enabled or a.slot=1)),
  'room',(select to_jsonb(r) from public.pis_rooms r join public.pis_seats s on s.room_id=r.id where s.user_id=p_actor),
  'joinRoom',(select to_jsonb(r) from public.pis_rooms r where r.code=p_join_code and r.state->>'status'='lobby'),
  'receipt',(select fingerprint from public.pis_operations where user_id=p_actor and operation_id=p_op),
  'notices',(select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc),'[]') from
    (select id,kind,from_id,code,created_at from public.pis_notices where user_id=p_actor order by created_at desc limit 25) n),
  'ruleSets',(select coalesce(jsonb_agg(to_jsonb(rs) order by rs.name),'[]') from public.pis_rule_sets rs where owner_id=p_actor or is_default)
 ) from public.pis_members a where user_id=p_actor and enabled
$$;
create function public.pis_rankings(p_actor uuid,p_period text,p_day date default null)
returns table(id uuid,matches int,wins int,losses int,hands bigint,points numeric,average numeric,"winRate" numeric,rank bigint)
language sql stable security invoker set search_path='' as $$
 with bounds as (
   select coalesce(p_day,(now() at time zone 'Europe/Nicosia')::date)::timestamp as anchor
 ), games as (
   select m.* from public.pis_matches m,bounds b where p_period='all' or (
     m.ended_at>=date_trunc(p_period,b.anchor) at time zone 'Europe/Nicosia' and
     m.ended_at<(date_trunc(p_period,b.anchor)+case p_period when 'week' then interval '1 week' else interval '1 month' end) at time zone 'Europe/Nicosia'
   )
 ), totals as (
   select u.user_id as id,count(g.id)::int as matches,
     count(g.id) filter(where u.user_id=any(g.winners))::int as wins,coalesce(sum(g.hand_count),0)::bigint as hands,
     coalesce(sum((g.scores->>u.user_id::text)::numeric),0) as points
   from public.pis_members u left join games g on u.user_id=any(g.player_ids)
   where u.user_id is not null and exists(select from public.pis_members where user_id=p_actor and enabled)
   group by u.user_id
 ), calc as (
   select t.*,round(coalesce(points/nullif(hands,0),0),2) as avg_points,
    round(coalesce(100.0*wins/nullif(matches,0),0),2) as win_rate from totals t
 )
 select id,matches,wins,matches-wins,hands,points,avg_points,win_rate,
   dense_rank() over(order by (matches>0) desc,wins desc,win_rate desc,avg_points asc)
 from calc order by 9,id
$$;
revoke all on function public.pis_context(uuid,uuid,text),public.pis_rankings(uuid,text,date) from public,anon,authenticated;
grant execute on function public.pis_context(uuid,uuid,text),public.pis_rankings(uuid,text,date) to service_role;
