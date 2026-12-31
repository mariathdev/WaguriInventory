import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { issue, consume, lifetime } from '../src/services/oauth-state.js';
import { env } from '../src/config/env.js';
import { createApp } from '../src/app.js';

test('authorization requires the issuing browser, expires and is single use', () => {
  const a = issue(100);
  const b = issue(100);
  assert.equal(consume(a.session, b.state, 101), false);
  assert.equal(consume(a.session, a.state, 102), true);
  assert.equal(consume(a.session, a.state, 103), false);
  assert.equal(consume(b.session, b.state, 100 + lifetime), false);
});

test('missing API key and unbound callbacks fail closed', async t => {
  env.apiSecretKey = '';
  env.bling.clientId = 'fixture';
  const server = createApp().listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(url + '/estoque')).status, 503);
  env.apiSecretKey = 'test-only';
  assert.equal((await fetch(url + '/oauth/url')).status, 401);
  const res = await fetch(url + '/oauth/url', { headers: { 'X-API-Key': env.apiSecretKey } });
  assert.match(res.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/);
  const state = new URL((await res.json()).url).searchParams.get('state');
  assert.ok(state);
  for (const path of ['/oauth/callback', '/']) {
    assert.equal((await fetch(url + path + '?code=demo&state=' + state)).status, 400);
  }
});
