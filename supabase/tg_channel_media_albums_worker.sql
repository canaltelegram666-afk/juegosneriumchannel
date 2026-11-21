-- NERIUM: procesador persistente de álbumes del canal.
-- Ejecutar una sola vez en Supabase SQL Editor DESPUÉS de desplegar api/process-albums.js.
-- El webhook guarda cada elemento y responde inmediatamente. Este cron procesa
-- los álbumes cuando llevan 12 segundos sin recibir elementos nuevos.

create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists supabase_vault with schema vault;

create or replace function public.tg_list_ready_channel_media_albums(
  p_quiet_seconds integer default 12,
  p_limit integer default 10
) returns table(chat_id bigint, media_group_id text)
language sql security definer set search_path = public
as $$
  select a.chat_id, a.media_group_id
  from public.tg_channel_media_albums a
  where a.status = 'pending'
    and a.updated_at <= now() - make_interval(secs => greatest(p_quiet_seconds, 1))
  order by a.updated_at asc
  limit greatest(1, least(p_limit, 50));
$$;

grant execute on function public.tg_list_ready_channel_media_albums(integer,integer) to service_role;

-- Guarda de forma segura la URL, el nombre del secreto y la clave de servicio.
-- Sustituye SOLO el valor indicado por la SUPABASE_SERVICE_KEY de Vercel.
select vault.create_secret(
  'https://flor-bot.vercel.app/api/process-albums',
  'nerium_album_worker_url',
  'URL del procesador de álbumes NERIUM'
);

select vault.create_secret(
  'PEGA_AQUI_SUPABASE_SERVICE_KEY',
  'nerium_album_worker_key',
  'Clave de acceso del procesador de álbumes NERIUM'
);

-- Evita crear trabajos duplicados si se vuelve a ejecutar esta parte.
select cron.unschedule(jobid)
from cron.job
where jobname = 'nerium-process-channel-albums';

select cron.schedule(
  'nerium-process-channel-albums',
  '* * * * *',
  $job$
    select net.http_post(
      url := (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'nerium_album_worker_url'
        limit 1
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-album-worker-key', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'nerium_album_worker_key'
          limit 1
        )
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000
    );
  $job$
);
