-- Ejecutar una sola vez en Supabase SQL Editor.
create table if not exists public.tg_channel_media_albums (
  chat_id bigint not null,
  media_group_id text not null,
  status text not null default 'pending' check (status in ('pending','processing','sent')),
  updated_at timestamptz not null default now(),
  processing_at timestamptz,
  primary key (chat_id, media_group_id)
);

create table if not exists public.tg_channel_media_album_items (
  chat_id bigint not null,
  media_group_id text not null,
  message_id bigint not null,
  message jsonb not null,
  created_at timestamptz not null default now(),
  primary key (chat_id, media_group_id, message_id),
  foreign key (chat_id, media_group_id)
    references public.tg_channel_media_albums(chat_id, media_group_id)
    on delete cascade
);

create or replace function public.tg_store_channel_media_album_item(
  p_chat_id bigint, p_media_group_id text, p_message_id bigint, p_message jsonb
) returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.tg_channel_media_albums(chat_id, media_group_id, status, updated_at, processing_at)
  values (p_chat_id, p_media_group_id, 'pending', now(), null)
  on conflict (chat_id, media_group_id) do update
    set updated_at = now(),
        status = case when tg_channel_media_albums.status = 'sent' then 'sent' else 'pending' end,
        processing_at = null;
  insert into public.tg_channel_media_album_items(chat_id, media_group_id, message_id, message)
  values (p_chat_id, p_media_group_id, p_message_id, p_message)
  on conflict (chat_id, media_group_id, message_id) do nothing;
  return true;
end;
$$;

create or replace function public.tg_claim_channel_media_album(
  p_chat_id bigint, p_media_group_id text, p_quiet_seconds integer default 2
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_status text;
  v_updated timestamptz;
  v_processing timestamptz;
  v_result jsonb;
begin
  select status, updated_at, processing_at
    into v_status, v_updated, v_processing
  from public.tg_channel_media_albums
  where chat_id = p_chat_id and media_group_id = p_media_group_id
  for update;

  if not found or v_status = 'sent'
     or v_updated > now() - make_interval(secs => greatest(p_quiet_seconds, 1))
     or (v_status = 'processing' and v_processing > now() - interval '2 minutes') then
    return '[]'::jsonb;
  end if;

  update public.tg_channel_media_albums
  set status = 'processing', processing_at = now()
  where chat_id = p_chat_id and media_group_id = p_media_group_id;

  select coalesce(jsonb_agg(message order by message_id), '[]'::jsonb)
    into v_result
  from public.tg_channel_media_album_items
  where chat_id = p_chat_id and media_group_id = p_media_group_id;

  return v_result;
end;
$$;

create or replace function public.tg_finish_channel_media_album(
  p_chat_id bigint, p_media_group_id text, p_success boolean
) returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  if p_success then
    update public.tg_channel_media_albums
    set status = 'sent', processing_at = null
    where chat_id = p_chat_id and media_group_id = p_media_group_id;
  else
    update public.tg_channel_media_albums
    set status = 'pending', processing_at = null, updated_at = now()
    where chat_id = p_chat_id and media_group_id = p_media_group_id;
  end if;
  return true;
end;
$$;

grant execute on function public.tg_store_channel_media_album_item(bigint,text,bigint,jsonb) to service_role;
grant execute on function public.tg_claim_channel_media_album(bigint,text,integer) to service_role;
grant execute on function public.tg_finish_channel_media_album(bigint,text,boolean) to service_role;
