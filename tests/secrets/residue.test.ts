import { it, expect } from 'vitest';
import { fixture } from '../../packages/test-utils/src/database';
import { contextFromSession, tenantStore } from '../../packages/tenant-db/src/index';
import {
  importKey,
  encrypt,
  decrypt,
  generateWrappedDek,
  rewrapDek,
  unwrapDek,
} from '../../packages/vault/src/index';
it('R2 objects are encrypted and decrypt only in the owning tenant', async () => {
  const f = await fixture();
  try {
    const ctx = await contextFromSession(f.env, f.session),
      store = tenantStore(ctx),
      secret = 'synthetic-' + crypto.randomUUID(),
      bytes = new TextEncoder().encode(secret);
    const result = await store.blobs.putRaw(bytes);
    expect(new TextDecoder().decode(f.raw.get(result.key))).not.toContain(secret);
    expect(new TextDecoder().decode((await store.blobs.get(result.key)) ?? new Uint8Array())).toBe(
      secret,
    );
    expect(JSON.stringify(f.control.prepare('SELECT * FROM tenant').all())).not.toContain(secret);
    expect(JSON.stringify(f.a.prepare('SELECT * FROM source_record').all())).not.toContain(secret);
  } finally {
    f.close();
  }
});
it('decryption with another tenant DEK fails', async () => {
  const a = await importKey(crypto.getRandomValues(new Uint8Array(32))),
    b = await importKey(crypto.getRandomValues(new Uint8Array(32))),
    cipher = await encrypt(a, new TextEncoder().encode('synthetic'), 'ten_a|con_a|access');
  await expect(decrypt(b, cipher, 'ten_a|con_a|access')).rejects.toThrow();
  await expect(decrypt(a, cipher, 'ten_b|con_a|access')).rejects.toThrow();
  await expect(decrypt(a, cipher, 'ten_a|con_b|access')).rejects.toThrow();
});
it('rewrap to a new KEK version keeps tokens readable', async () => {
  const old = await importKey(crypto.getRandomValues(new Uint8Array(32))),
    next = await importKey(crypto.getRandomValues(new Uint8Array(32))),
    dek = await generateWrappedDek(old, 'ten_a'),
    cipher = await encrypt(dek.key, new Uint8Array([1, 2, 3]), 'token'),
    wrapped = await rewrapDek(old, next, dek.wrapped, 'ten_a');
  expect(await decrypt(await unwrapDek(next, wrapped, 'ten_a'), cipher, 'token')).toEqual(
    new Uint8Array([1, 2, 3]),
  );
  await expect(unwrapDek(next, null, 'ten_a')).rejects.toThrow('TENANT_KEY_DESTROYED');
});
