-- Movie Night upgrade 2: watch-party votes, shareable lists, recovery codes, and deleting your account.
-- Run it once in Supabase (SQL Editor → New query → paste all of it → Run). Running it twice is harmless.
--
-- How it stays safe:
--   * The tables live in their own schema, "movie_night", which the website's API can't reach at all.
--   * Everything goes through the mn_… functions below. Each checks who is asking and what they send.
--   * Codes and keys are stored only as hashes, so nobody reading the database can use them.

create extension if not exists pgcrypto with schema extensions;

-- Stop here, changing nothing, if this project wouldn't allow password recovery to work.
do $$
begin
    if not (has_table_privilege(current_user, 'auth.users', 'select')
        and has_table_privilege(current_user, 'auth.users', 'update')
        and has_table_privilege(current_user, 'auth.users', 'delete')
        and has_table_privilege(current_user, 'auth.sessions', 'delete')) then
        raise exception 'This user cannot manage accounts. Nothing was changed. Tell Claude: "no access to auth tables".';
    end if;
end $$;

create schema if not exists movie_night;
revoke all on schema movie_night from public, anon, authenticated;

/* ----- Tables --------------------------------------------------------------- */

create table if not exists movie_night.parties (
    id         text primary key,
    host_hash  text not null,
    host       text not null check (char_length(host) between 1 and 24),
    films      text[] not null check (cardinality(films) between 2 and 5),
    winner     text,
    tied       boolean not null default false,
    created_at timestamptz not null default now(),
    closes_at  timestamptz not null default now() + interval '48 hours',
    closed_at  timestamptz
);
create index if not exists parties_created_at_idx on movie_night.parties (created_at);

create table if not exists movie_night.votes (
    party_id text not null references movie_night.parties (id) on delete cascade,
    voter    uuid not null,
    name     text not null check (char_length(name) between 1 and 24),
    film     text not null,
    voted_at timestamptz not null default now(),
    primary key (party_id, voter)
);

create table if not exists movie_night.lists (
    id         text primary key,
    user_id    uuid not null references auth.users (id) on delete cascade,
    title      text not null check (char_length(title) between 1 and 60),
    note       text not null default '' check (char_length(note) <= 200),
    films      text[] not null default '{}' check (cardinality(films) <= 100),
    updated_at timestamptz not null default now()
);
create index if not exists lists_user_id_idx on movie_night.lists (user_id);

create table if not exists movie_night.recovery (
    user_id    uuid primary key references auth.users (id) on delete cascade,
    code_hash  text not null,
    created_at timestamptz not null default now()
);

alter table movie_night.parties  enable row level security;
alter table movie_night.votes    enable row level security;
alter table movie_night.lists    enable row level security;
alter table movie_night.recovery enable row level security;
revoke all on all tables in schema movie_night from public, anon, authenticated;

/* ----- Helpers (private) ---------------------------------------------------- */

-- A random code from 32 characters that can't be mistaken for each other (no i, l, o or 0).
create or replace function movie_night.code(length integer) returns text
language sql volatile set search_path = '' as $$
    select string_agg(substr('abcdefghjkmnpqrstuvwxyz123456789', (get_byte(b.bytes, i) % 32) + 1, 1), '' order by i)
    from (select extensions.gen_random_bytes(length) as bytes) b, generate_series(0, length - 1) i;
$$;

create or replace function movie_night.hash(value text) returns text
language sql immutable set search_path = '' as $$
    select encode(sha256(convert_to(value, 'UTF8')), 'hex');
$$;

-- One line of plain text, trimmed and cut to size.
create or replace function movie_night.tidy(value text, size integer) returns text
language sql immutable set search_path = '' as $$
    select btrim(left(btrim(regexp_replace(coalesce(value, ''), '[[:cntrl:][:space:]]+', ' ', 'g')), size));
$$;

create or replace function movie_night.are_films(films text[]) returns boolean
language sql immutable set search_path = '' as $$
    select films is not null and array_position(films, null) is null
       and cardinality(films) = (select count(distinct f) from unnest(films) f)
       and coalesce((select bool_and(f ~ '^tt[0-9]{5,10}$') from unnest(films) f), true);
$$;

create or replace function movie_night.is_my_password(password text) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from auth.users u
        where u.id = (select auth.uid()) and u.encrypted_password = extensions.crypt(password, u.encrypted_password));
$$;

-- Count the votes and settle a tie by chance, once.
create or replace function movie_night.close_party(party text) returns void
language plpgsql set search_path = '' as $$
declare
    best integer;
    leaders text[];
begin
    perform 1 from movie_night.parties p where p.id = party and p.closed_at is null for update;
    if not found then return; end if;
    select max(n) into best from (select count(*) n from movie_night.votes v where v.party_id = party group by v.film) t;
    select array_agg(film order by random()) into leaders
        from (select v.film from movie_night.votes v where v.party_id = party group by v.film having count(*) = best) t;
    update movie_night.parties p
        set closed_at = now(), winner = leaders[1], tied = coalesce(cardinality(leaders), 0) > 1
        where p.id = party;
end $$;

/* ----- Is this upgrade installed? ------------------------------------------- */

create or replace function public.mn_version() returns integer
language sql immutable set search_path = '' as $$ select 2 $$;

/* ----- Watch parties: anyone with the link --------------------------------- */

create or replace function public.mn_party_create(p_films text[], p_host text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    new_id text := movie_night.code(10);
    new_key text := movie_night.code(24);
    host_name text := movie_night.tidy(p_host, 24);
begin
    if not movie_night.are_films(p_films) or cardinality(p_films) not between 2 and 5 then raise exception 'bad_films'; end if;
    if host_name = '' then raise exception 'name_needed'; end if;
    delete from movie_night.parties p where p.created_at < now() - interval '30 days';
    -- A brake on anyone trying to fill the database.
    if (select count(*) from movie_night.parties p where p.created_at > now() - interval '1 hour') >= 300 then
        raise exception 'too_busy';
    end if;
    insert into movie_night.parties (id, host_hash, host, films) values (new_id, movie_night.hash(new_key), host_name, p_films);
    return jsonb_build_object('id', new_id, 'key', new_key);
end $$;

-- Until the reveal you only learn who has voted, never what for.
create or replace function public.mn_party_get(p_id text, p_voter uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    p movie_night.parties;
begin
    select * into p from movie_night.parties x where x.id = p_id;
    if not found then return null; end if;
    if p.closed_at is null and p.closes_at < now() then
        perform movie_night.close_party(p_id);
        select * into p from movie_night.parties x where x.id = p_id;
    end if;
    return jsonb_build_object(
        'id', p.id, 'host', p.host, 'films', to_jsonb(p.films), 'closesAt', p.closes_at, 'closed', p.closed_at is not null,
        'voters', coalesce((select jsonb_agg(v.name order by v.voted_at) from movie_night.votes v where v.party_id = p_id), '[]'),
        'mine', (select v.film from movie_night.votes v where v.party_id = p_id and v.voter = p_voter),
        'winner', p.winner, 'tied', p.tied,
        'votes', case when p.closed_at is null then null else
            coalesce((select jsonb_agg(jsonb_build_object('name', v.name, 'film', v.film) order by v.voted_at)
                from movie_night.votes v where v.party_id = p_id), '[]') end);
end $$;

create or replace function public.mn_party_vote(p_id text, p_voter uuid, p_name text, p_film text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    p movie_night.parties;
    voter_name text := movie_night.tidy(p_name, 24);
begin
    if voter_name = '' then raise exception 'name_needed'; end if;
    if p_voter is null then raise exception 'bad_voter'; end if;
    -- Locked, so a vote can't slip in while the winner is being counted.
    select * into p from movie_night.parties x where x.id = p_id for update;
    if not found then raise exception 'no_party'; end if;
    if p.closed_at is not null or p.closes_at < now() then raise exception 'party_closed'; end if;
    if not (p_film = any (p.films)) then raise exception 'bad_films'; end if;
    if (select count(*) from movie_night.votes v where v.party_id = p_id and v.voter <> p_voter) >= 50 then raise exception 'party_full'; end if;
    insert into movie_night.votes (party_id, voter, name, film) values (p_id, p_voter, voter_name, p_film)
        on conflict (party_id, voter) do update set name = excluded.name, film = excluded.film;
    return public.mn_party_get(p_id, p_voter);
end $$;

create or replace function public.mn_party_close(p_id text, p_key text, p_voter uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
    if not exists (select 1 from movie_night.parties p where p.id = p_id and p.host_hash = movie_night.hash(p_key)) then
        raise exception 'not_host';
    end if;
    if not exists (select 1 from movie_night.votes v where v.party_id = p_id) then raise exception 'no_votes'; end if;
    perform movie_night.close_party(p_id);
    return public.mn_party_get(p_id, p_voter);
end $$;

/* ----- Lists: yours to change, anyone with the link can look --------------- */

create or replace function public.mn_list_save(p_id text, p_title text, p_note text, p_films text[]) returns text
language plpgsql security definer set search_path = '' as $$
declare
    me uuid := (select auth.uid());
    list_title text := movie_night.tidy(p_title, 60);
    list_id text := p_id;
begin
    if me is null then raise exception 'sign_in'; end if;
    if list_title = '' then raise exception 'name_needed'; end if;
    if not movie_night.are_films(p_films) or cardinality(p_films) > 100 then raise exception 'bad_films'; end if;
    if list_id is null then
        if (select count(*) from movie_night.lists l where l.user_id = me) >= 30 then raise exception 'too_many_lists'; end if;
        list_id := movie_night.code(10);
        insert into movie_night.lists (id, user_id, title, note, films)
            values (list_id, me, list_title, movie_night.tidy(p_note, 200), p_films);
    else
        update movie_night.lists l
            set title = list_title, note = movie_night.tidy(p_note, 200), films = p_films, updated_at = now()
            where l.id = list_id and l.user_id = me;
        if not found then raise exception 'no_list'; end if;
    end if;
    return list_id;
end $$;

create or replace function public.mn_list_delete(p_id text) returns void
language sql security definer set search_path = '' as $$
    delete from movie_night.lists l where l.id = p_id and l.user_id = (select auth.uid());
$$;

create or replace function public.mn_list_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
    select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'note', l.note, 'films', to_jsonb(l.films)) order by l.updated_at desc), '[]')
    from movie_night.lists l where l.user_id = (select auth.uid());
$$;

-- Shows the maker's first name, nothing else about them.
create or replace function public.mn_list_get(p_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
    select jsonb_build_object('id', l.id, 'title', l.title, 'note', l.note, 'films', to_jsonb(l.films),
        'by', movie_night.tidy(u.raw_user_meta_data ->> 'firstName', 24), 'mine', coalesce(l.user_id = (select auth.uid()), false))
    from movie_night.lists l join auth.users u on u.id = l.user_id where l.id = p_id;
$$;

/* ----- Accounts ------------------------------------------------------------- */

create or replace function public.mn_recovery_exists() returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (select 1 from movie_night.recovery r where r.user_id = (select auth.uid()));
$$;

-- Makes a new code (the old one stops working). It is shown once and only its hash is kept.
-- 20 characters of 32 is 100 bits: far too many to guess, so no lock-out that a stranger could abuse.
create or replace function public.mn_recovery_new(p_password text) returns text
language plpgsql security definer set search_path = '' as $$
declare
    me uuid := (select auth.uid());
    new_code text := movie_night.code(20);
begin
    if me is null then raise exception 'sign_in'; end if;
    if not movie_night.is_my_password(p_password) then raise exception 'wrong_password'; end if;
    insert into movie_night.recovery (user_id, code_hash) values (me, movie_night.hash(new_code))
        on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now();
    return new_code;
end $$;

-- Forgotten password: the code sets a new one, signs out every device, and is used up.
-- The answer is the same whether the account is unknown or the code is wrong.
create or replace function public.mn_recovery_reset(p_email text, p_code text, p_password text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
    who uuid;
begin
    if char_length(coalesce(p_password, '')) < 8 or octet_length(p_password) > 72 then raise exception 'weak_password'; end if;
    delete from movie_night.recovery r using auth.users u
        where u.id = r.user_id and u.email = lower(p_email)
          and r.code_hash = movie_night.hash(regexp_replace(lower(coalesce(p_code, '')), '[^a-z0-9]', '', 'g'))
        returning r.user_id into who;
    if who is null then return false; end if;
    update auth.users u set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now() where u.id = who;
    delete from auth.sessions s where s.user_id = who;
    return true;
end $$;

-- Deletes the account and, through the foreign keys, its lists, diary, history and recovery code.
create or replace function public.mn_account_delete(p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
    if (select auth.uid()) is null then raise exception 'sign_in'; end if;
    if not movie_night.is_my_password(p_password) then raise exception 'wrong_password'; end if;
    delete from auth.users u where u.id = (select auth.uid());
end $$;

/* ----- Who may call what ---------------------------------------------------- */

revoke execute on all functions in schema movie_night from public, anon, authenticated;

do $$
declare
    f record;
begin
    for f in select p.oid::regprocedure as signature, p.proname from pg_proc p
             join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mn\_%' loop
        execute format('revoke execute on function %s from public, anon, authenticated', f.signature);
        execute format('grant execute on function %s to authenticated', f.signature);
        if f.proname in ('mn_version', 'mn_party_create', 'mn_party_get', 'mn_party_vote', 'mn_party_close', 'mn_list_get', 'mn_recovery_reset') then
            execute format('grant execute on function %s to anon', f.signature);
        end if;
    end loop;
end $$;

-- Tell the API about the new functions straight away.
notify pgrst, 'reload schema';

select 'Movie Night upgrade 2 is installed.' as result;
