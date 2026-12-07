-- Room signalling carries session descriptions only. Audio flows peer to peer.
create table public.pis_voice (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.pis_rooms(id) on delete cascade,
  sender uuid not null default auth.uid() references auth.users,
  recipient uuid not null references auth.users,
  packet jsonb not null check (jsonb_typeof(packet) = 'object' and octet_length(packet::text) <= 24576),
  created_at timestamptz not null default now(),
  check (sender <> recipient)
);
create index pis_voice_lookup on public.pis_voice(recipient, created_at);
create table public.pis_phrases (
  id uuid primary key default gen_random_uuid(), body text unique not null check (length(trim(body)) between 1 and 96)
);
insert into public.pis_phrases (body) values
 ('Hakkımı helal etmiyorum.'), ('Bunun hesabı sorulur.'), ('Çek bakalım!'), ('Sana güvenmiştim.'),
 ('Dostluğumuz burada bitti.'), ('Rövanşta görüşürüz.'), ('Bu tamamen stratejikti.'),
 ('Oyun bozuk, ben değil.'), ('Joker geliyor, hazırlan.'), ('Bugün de kazandım.'), ('Pis yedili mağduru.'),
 ('HÖH!!'), ('Desteyi de bitirdin.'), ('Biraz dinlen, sıra sana gelmeyecek.'), ('500 puanlık mutluluk.'), ('Şans bugün senden yana değil.');
create table public.pis_bubbles (
  id bigint generated always as identity primary key, room_id uuid not null references public.pis_rooms(id) on delete cascade,
  sender uuid not null default auth.uid() references auth.users, phrase_id uuid not null references public.pis_phrases,
  created_at timestamptz not null default now()
);
create index pis_bubbles_room on public.pis_bubbles(room_id, created_at);
create table public.pis_birthdays (
  id uuid primary key default gen_random_uuid(), sender uuid not null default auth.uid() references auth.users,
  recipient uuid not null references auth.users, body text not null check(length(trim(body)) between 1 and 350),
  opens_on date not null, unique(sender,recipient,opens_on), check (sender <> recipient)
);
create table public.pis_push (
  endpoint text primary key check(length(endpoint) between 20 and 2048), user_id uuid not null default auth.uid() references auth.users,
  keys jsonb not null check(jsonb_typeof(keys)='object' and length(keys::text) <= 500)
);
create table public.pis_push_claims (
  notice_id uuid primary key references public.pis_notices(id) on delete cascade, created_at timestamptz not null default now()
);
alter table public.pis_voice enable row level security;
alter table public.pis_phrases enable row level security;
alter table public.pis_bubbles enable row level security;
alter table public.pis_birthdays enable row level security;
alter table public.pis_push enable row level security;
alter table public.pis_push_claims enable row level security;
revoke all on public.pis_voice, public.pis_phrases, public.pis_bubbles, public.pis_birthdays, public.pis_push, public.pis_push_claims from public, anon, authenticated;
grant select on public.pis_phrases, public.pis_voice, public.pis_bubbles, public.pis_birthdays to authenticated;
grant insert(room_id,recipient,packet) on public.pis_voice to authenticated;
grant insert(room_id,phrase_id) on public.pis_bubbles to authenticated;
grant insert(sender,recipient,body) on public.pis_birthdays to authenticated;
grant insert(body), update(body) on public.pis_phrases to authenticated;
grant usage on sequence public.pis_voice_id_seq, public.pis_bubbles_id_seq to authenticated;
grant all on public.pis_voice, public.pis_phrases, public.pis_bubbles, public.pis_birthdays, public.pis_push, public.pis_push_claims to service_role;
create function pis_private.can_signal(r uuid, other_user uuid) returns boolean language sql stable security definer set search_path='' as $$
  select pis_private.in_room(r) and exists(select from public.pis_seats s join public.pis_members m on m.user_id=s.user_id where s.room_id=r and s.user_id=other_user and m.enabled)
$$;
revoke all on function pis_private.can_signal(uuid,uuid) from public;
grant execute on function pis_private.can_signal(uuid,uuid) to authenticated;
create policy voice_send on public.pis_voice for insert to authenticated with check(sender=auth.uid() and pis_private.can_signal(room_id,recipient));
create policy voice_receive on public.pis_voice for select to authenticated using(recipient=auth.uid() and pis_private.can_signal(room_id,sender));
create policy phrases_read on public.pis_phrases for select to authenticated using(pis_private.is_member());
create function pis_private.club_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.pis_members where user_id=auth.uid() and enabled and slot=1)
$$;
revoke all on function pis_private.club_admin() from public;
grant execute on function pis_private.club_admin() to authenticated;
create policy phrases_add on public.pis_phrases for insert to authenticated with check(pis_private.club_admin());
create policy phrases_edit on public.pis_phrases for update to authenticated using(pis_private.club_admin()) with check(pis_private.club_admin());
create policy bubble_send on public.pis_bubbles for insert to authenticated with check(sender=auth.uid() and pis_private.in_room(room_id));
create policy bubble_read on public.pis_bubbles for select to authenticated using(pis_private.in_room(room_id));
create policy birthday_send on public.pis_birthdays for insert to authenticated with check(sender=auth.uid() and pis_private.is_member());
create policy birthday_read on public.pis_birthdays for select to authenticated using(pis_private.is_member() and
  (sender=auth.uid() or (recipient=auth.uid() and opens_on <= (now() at time zone 'Europe/Nicosia')::date)));
create function pis_private.stamp_birthday() returns trigger language plpgsql security definer set search_path='' as $$
declare birthday date; today date := (now() at time zone 'Europe/Nicosia')::date; future date;
begin
 select m.birthday into birthday from public.pis_members m where user_id=new.recipient and enabled;
 if birthday is null then raise exception 'Doğum günü tanımlı değil'; end if;
 future := (birthday + make_interval(years => extract(year from today)::int - extract(year from birthday)::int))::date;
 if future < today then future := (birthday + make_interval(years => extract(year from today)::int + 1 - extract(year from birthday)::int))::date; end if;
 new.opens_on := future; return new;
end $$;
create trigger stamp_birthday before insert on public.pis_birthdays for each row execute function pis_private.stamp_birthday();
create index pis_voice_created on public.pis_voice(created_at);
create index pis_bubbles_created on public.pis_bubbles(created_at);
create function pis_private.trim_social() returns trigger language plpgsql security definer set search_path='' as $$
declare recent int;
begin
 if new.sender is distinct from auth.uid() then raise exception 'Üyelik gerekli'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.sender::text || tg_table_name, 0));
 if tg_table_name = 'pis_voice' then
   delete from public.pis_voice where created_at < now() - interval '90 seconds';
   select count(*) into recent from public.pis_voice where sender=new.sender;
   if recent >= 160 then raise exception 'Ses bağlantısına ara ver'; end if;
 else
   delete from public.pis_bubbles where created_at < now() - interval '1 day';
   select count(*) into recent from public.pis_bubbles where sender=new.sender and created_at > now() - interval '10 seconds';
   if recent >= 3 then raise exception 'Mesajlar arasında biraz bekle'; end if;
 end if;
 return new;
end $$;
create trigger trim_voice before insert on public.pis_voice for each row execute function pis_private.trim_social();
create trigger trim_bubbles before insert on public.pis_bubbles for each row execute function pis_private.trim_social();
revoke all on function pis_private.trim_social(), pis_private.stamp_birthday() from public;
alter publication supabase_realtime add table public.pis_voice, public.pis_bubbles;
create function public.pis_save_push(p_uid uuid,p_endpoint text,p_keys jsonb) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_uid::text,7));
 if not exists(select from public.pis_members where enabled and user_id=p_uid) then raise exception 'Üyelik gerekli'; end if;
 if not exists(select from public.pis_push where user_id=p_uid and endpoint=p_endpoint)
    and (select count(*) from public.pis_push where user_id=p_uid)>=6 then raise exception 'Cihaz sınırı'; end if;
 insert into public.pis_push(user_id,endpoint,keys) values(p_uid,p_endpoint,p_keys)
 on conflict(endpoint) do update set keys=excluded.keys where public.pis_push.user_id=excluded.user_id;
 if not found then raise exception 'Abonelik kullanılıyor'; end if;
end $$;
revoke all on function public.pis_save_push(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.pis_save_push(uuid,text,jsonb) to service_role;

