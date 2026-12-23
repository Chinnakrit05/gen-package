-- v1 encrypts an Anthropic key and inherits the server model. v2 authenticates
-- the credential, provider and model together inside the encrypted payload.
-- An older application fails closed on v2 instead of sending it to Anthropic.
alter table app_private.ai_fallback_credential
  drop constraint ai_fallback_credential_ciphertext_check,
  add constraint ai_fallback_credential_ciphertext_check check (
    ciphertext is null or (
      length(ciphertext) <= 2048 and ciphertext ~ '^v[12]\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+$'
    )
  );
