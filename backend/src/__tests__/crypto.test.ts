import { describe, it, expect, beforeEach } from 'vitest';
import { encryptSecret, decryptSecret } from '../services/crypto.js';
import { env } from '../config/env.js';

describe('Secret encryption service', () => {
  beforeEach(() => {
    env.ENCRYPTION_SECRET = 'test-secret-key-at-least-32-chars-long';
  });

  it('encrypts and decrypts an API key symmetrically with unique IVs', () => {
    const rawKey = 'AIzaSyTestSecretKey1234567890';
    const enc1 = encryptSecret(rawKey);
    const enc2 = encryptSecret(rawKey);

    expect(enc1.encryptedKey).not.toBe(rawKey);
    expect(enc1.iv).not.toBe(enc2.iv);
    expect(decryptSecret(enc1)).toBe(rawKey);
    expect(decryptSecret(enc2)).toBe(rawKey);
  });

  it('throws if ciphertext or authTag is tampered with', () => {
    const enc = encryptSecret('secret-value');
    const tampered = { ...enc, authTag: Buffer.from('0000000000000000').toString('base64') };
    expect(() => decryptSecret(tampered)).toThrow();
  });
});
