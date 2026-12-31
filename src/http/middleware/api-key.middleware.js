import { env } from '../../config/env.js';

export function requireApiKey(req, res, next) {
  if (req.method === 'GET' && req.path === '/health') return next();
  if (!env.apiSecretKey.trim()) {
    return res.status(503).json({ message: 'API not configured.' });
  }
  if (req.method === 'GET' && (req.path === '/oauth/callback' ||
      (req.path === '/' && req.query.code))) return next();

  if (req.headers['x-api-key'] !== env.apiSecretKey) {
    return res.status(401).json({ message: 'Invalid or missing API key.' });
  }

  return next();
}
