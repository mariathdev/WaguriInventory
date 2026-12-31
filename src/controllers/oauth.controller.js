import { exchangeAuthorizationCode, getAuthorizationUrl } from '../services/bling.service.js';
import { cookieName, cookieOptions, consume, issue, lifetime } from '../services/oauth-state.js';

export async function handleOAuthCallback(req, res) {
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  const { code, state } = req.query;
  const cookies = (req.headers.cookie || '').split(';').map(c => c.trim())
    .filter(c => c.startsWith(cookieName + '='));
  const session = cookies.length === 1 ? cookies[0].slice(cookieName.length + 1) : '';
  if (typeof code !== 'string' || !code || req.query.error !== undefined ||
      typeof state !== 'string' || !consume(session, state)) {
    return res.status(400).json({ message: 'Invalid or expired authorization.' });
  }
  res.clearCookie(cookieName, cookieOptions);
  try {
    await exchangeAuthorizationCode(code);
    return res.type('html').send(`
<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Bling autorizado</title>
  </head>
  <body style="font-family: system-ui, sans-serif; margin: 40px;">
    <h1>Autorizacao concluida</h1>
    <p>Os tokens do Bling foram atualizados. Voce pode fechar esta aba.</p>
  </body>
</html>`);
  } catch {
    return res.status(400).send('Não foi possível concluir a autorização.');
  }
}

export function getOAuthUrl(req, res) {
  const { session, state } = issue();
  res.set('Cache-Control', 'no-store');
  res.cookie(cookieName, session, { ...cookieOptions, maxAge: lifetime });
  res.json({ url: getAuthorizationUrl(state) });
}
