import argon2 from 'argon2';

const ARGON2ID_PREFIX = '$argon2id$';

const ARGON2ID_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 1,
  hashLength: 32,
} as const;

/**
 * Hashes a plaintext password exclusively using Argon2id.
 * Throws if the resulting PHC string is not Argon2id.
 */
export async function hashPassword(password: string): Promise<string> {
  const hash = await argon2.hash(password, ARGON2ID_OPTIONS);
  if (!hash.startsWith(ARGON2ID_PREFIX)) {
    throw new Error('Password hash algorithm invariant violated: expected Argon2id');
  }
  return hash;
}

/**
 * Verifies a plaintext password against a stored Argon2id PHC hash.
 * Rejects any non-Argon2id hash immediately.
 */
export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
  if (typeof storedHash !== 'string' || !storedHash.startsWith(ARGON2ID_PREFIX)) {
    return false;
  }
  try {
    return await argon2.verify(storedHash, password);
  } catch {
    return false;
  }
}

export function isArgon2idHash(hash: string): boolean {
  return typeof hash === 'string' && hash.startsWith(ARGON2ID_PREFIX);
}

export function needsPasswordRehash(storedHash: string): boolean {
  if (!isArgon2idHash(storedHash)) return true;
  return argon2.needsRehash(storedHash, ARGON2ID_OPTIONS);
}
