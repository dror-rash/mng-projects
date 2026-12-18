import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Test-only (task 143); not exported from the package. Better Auth's own hasher (scrypt) is deliberately slow, so
// the unit tests that run Better Auth with `memoryAdapter` pass this cheap one through
// `emailAndPassword: { enabled: true, password: testPassword }`. A salted SHA-256 still tells a right password
// from a wrong one, so every 401 and lockout assertion checks the same thing as with scrypt.
// Production keeps Better Auth's scrypt (`options.ts` doesn't set `password`).

const digest = (salt: string, password: string) => createHash("sha256").update(`${salt}:${password}`).digest();

export const testPassword = {
  async hash(password: string) {
    const salt = randomBytes(16).toString("hex");
    return `${salt}:${digest(salt, password).toString("hex")}`;
  },
  async verify({ hash, password }: { hash: string; password: string }) {
    const [salt, expected] = hash.split(":");
    if (!salt || !expected) return false;
    const stored = Buffer.from(expected, "hex");
    const given = digest(salt, password);
    return stored.length === given.length && timingSafeEqual(stored, given);
  },
};
