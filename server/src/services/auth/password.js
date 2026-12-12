// Password hashing for sign-in (docs/stack.md).
// The library does the real work: it makes a random salt, stores it and its
// settings inside the hash string, and compares in constant time.
// Defaults: Argon2id, 19 MiB memory, 2 passes.
import { hash, verify } from '@node-rs/argon2';

export function hashPassword(password) {
  return hash(password);
}

export async function verifyPassword(storedHash, password) {
  if (!storedHash) return false;
  try {
    return await verify(storedHash, password);
  } catch {
    return false; // a damaged hash never signs anyone in
  }
}

// Used when the email is unknown, so a wrong email takes as long as a wrong
// password and the response time doesn't reveal which emails have accounts.
let dummyHash;
export async function burnPasswordCheck(password) {
  dummyHash ??= await hash('not-a-real-password');
  await verifyPassword(dummyHash, password);
}
