import bcrypt from "bcryptjs";

const BCRYPT_ROUNDS = 12;

// Precomputed cost-12 bcrypt hash of a dummy string for constant-time comparison when user does not exist
export const DUMMY_HASH = "$2a$12$4mU8dYnS8U2V/vDqXq7qGe36GzD9iPqF5.E6BfAdfWj6cR5G0mD2G";

/**
 * Hashes a plaintext password using bcrypt with cost 12.
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

/**
 * Verifies a plaintext password against a bcrypt hash.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Executes a timing dummy comparison when the user is not found.
 * Matches response latency of a failed password check.
 */
export async function dummyPasswordCheck(password: string): Promise<boolean> {
  await bcrypt.compare(password, DUMMY_HASH);
  return false;
}
