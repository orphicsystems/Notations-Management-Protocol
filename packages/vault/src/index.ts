import { assert } from '../../core/src/index';
export async function importKey(bytes: Uint8Array): Promise<CryptoKey> {
  assert(bytes.length === 32, 'INVALID_KEY');
  return crypto.subtle.importKey('raw', new Uint8Array(bytes), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
}
export async function encrypt(
  key: CryptoKey,
  plaintext: Uint8Array,
  aad: string,
): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aad) },
      key,
      new Uint8Array(plaintext),
    ),
  );
  const output = new Uint8Array(13 + body.length);
  output[0] = 1;
  output.set(iv, 1);
  output.set(body, 13);
  return output;
}
export async function decrypt(key: CryptoKey, value: Uint8Array, aad: string): Promise<Uint8Array> {
  assert(value[0] === 1 && value.length >= 29, 'INVALID_CIPHERTEXT');
  return new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: value.slice(1, 13), additionalData: new TextEncoder().encode(aad) },
      key,
      value.slice(13),
    ),
  );
}
export async function generateWrappedDek(kek: CryptoKey, tenant: string) {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return { wrapped: await encrypt(kek, bytes, `dek|${tenant}`), key: await importKey(bytes) };
}
export async function unwrapDek(kek: CryptoKey, wrapped: Uint8Array | null, tenant: string) {
  assert(wrapped, 'TENANT_KEY_DESTROYED', 404);
  return importKey(await decrypt(kek, wrapped, `dek|${tenant}`));
}
export async function rewrapDek(
  oldKek: CryptoKey,
  newKek: CryptoKey,
  wrapped: Uint8Array,
  tenant: string,
) {
  return encrypt(newKek, await decrypt(oldKek, wrapped, `dek|${tenant}`), `dek|${tenant}`);
}
