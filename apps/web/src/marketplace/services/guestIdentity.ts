import { createHash, randomBytes } from 'node:crypto';

const GUEST_TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,100}$/;

export function createGuestToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashGuestToken(token: string | undefined, pepper: string | undefined): string | null {
  if (!token || !pepper || pepper.length < 32 || !GUEST_TOKEN_PATTERN.test(token)) return null;
  return createHash('sha256').update(pepper).update(':').update(token).digest('hex');
}

export function isValidOwner(userId: string | null | undefined, guestHash: string | null | undefined): boolean {
  return Number(Boolean(userId)) + Number(Boolean(guestHash)) === 1;
}
