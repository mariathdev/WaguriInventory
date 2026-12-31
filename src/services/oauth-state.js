import { randomBytes } from 'node:crypto';

export const lifetime = 5 * 60 * 1000;
export const nonce = () => randomBytes(32).toString('hex');
const pending = new Map();
export const cookieName = '__Host-bling-session';
export const cookieOptions = { secure: true, httpOnly: true, sameSite: 'lax', path: '/' };

export function issue(now = Date.now()) {
  for (const [id, entry] of pending) {
    if (entry.expires <= now) pending.delete(id);
  }
  if (pending.size >= 500) throw new Error('Too many pending authorizations');
  const session = nonce();
  const state = nonce();
  pending.set(session, { state, expires: now + lifetime });
  return { session, state };
}

export function consume(session, state, now = Date.now()) {
  const entry = pending.get(session);
  if (!entry || entry.state !== state) return false;
  pending.delete(session);
  return entry.expires > now;
}
