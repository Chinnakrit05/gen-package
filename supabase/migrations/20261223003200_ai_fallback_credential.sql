-- One Anthropic fallback slot. The application server encrypts the credential
-- before calling this API. The encryption key is kept outside the database.
alter table app_private.marketplace_admin_grants
  drop constraint marketplace_admin_grants_scope_check,
  add constraint marketplace_admin_grants_scope_check
    check (scope in ('operations', 'support', 'support_supervisor', 'auditor', 'user_moderator', 'ai_credentials'));

create table app_private.ai_fallback_credential (
  slot boolean primary key default true check (slot),
  revision uuid not null default gen_random_uuid(),
  ciphertext text check (
    ciphertext is null or (
      length(ciphertext) <= 2048 and ciphertext ~ '^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+$'
    )
  ),
  updated_at timestamptz
);
insert into app_private.ai_fallback_credential default values;

alter table app_private.ai_fallback_credential enable row level security;
revoke all on app_private.ai_fallback_credential from public, anon, authenticated, service_role;

create function public.packit_ai_fallback_read()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('revision', revision, 'ciphertext', ciphertext, 'updatedAt', updated_at)
  from app_private.ai_fallback_credential where slot;
$$;

create function public.packit_ai_fallback_write(
  p_actor uuid,
  p_expected_revision uuid,
  p_ciphertext text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved app_private.ai_fallback_credential;
begin
  perform app_private.marketplace_admin_assert(p_actor, array['operations', 'ai_credentials']);
  update app_private.ai_fallback_credential
  set ciphertext = p_ciphertext, revision = gen_random_uuid(), updated_at = clock_timestamp()
  where slot and revision = p_expected_revision
  returning * into saved;
  if not found then raise exception 'REVISION_CONFLICT'; end if;

  if p_ciphertext is null then
    perform app_private.marketplace_admin_log(p_actor, 'ai_fallback_removed', 'ai_fallback', null, null, 'Remove AI fallback credential');
  else
    perform app_private.marketplace_admin_log(p_actor, 'ai_fallback_saved', 'ai_fallback', null, null, 'Save AI fallback credential');
  end if;
  return jsonb_build_object('revision', saved.revision, 'ciphertext', saved.ciphertext, 'updatedAt', saved.updated_at);
end;
$$;

revoke all on function public.packit_ai_fallback_read(), public.packit_ai_fallback_write(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.packit_ai_fallback_read(), public.packit_ai_fallback_write(uuid, uuid, text) to service_role;
