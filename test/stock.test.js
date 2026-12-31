import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';

async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port;
}

test('a protected stock query resolves a size and returns the physical balance', async t => {
  const product = { id: 42, nome: 'Conjunto preto P', preco: 129 };
  let balance = 5;
  const catalog = await listen(t, createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const path = new URL(req.url, 'http://localhost').pathname;
    const data = {
      '/produtos': [product],
      '/estoques/saldos': [{ produto: { id: product.id }, saldoFisicoTotal: balance }],
    };
    res.end(JSON.stringify({ data: data[path] }));
  }));

  Object.assign(process.env, {
    BLING_BASE_URL: catalog,
    BLING_TOKEN_FILE: 'test/unused-tokens.json',
    BLING_ACCESS_TOKEN: 'offline',
    BLING_SYNC_ENV: 'false',
    API_SECRET_KEY: 'local-test',
  });
  const { createApp } = await import('../src/app.js');
  const api = await listen(t, createServer(createApp()));
  const url = api + '/estoque?q=conjunto+preto+P';
  assert.equal((await fetch(url)).status, 401);
  const response = await fetch(url, { headers: { 'X-API-Key': 'local-test' } });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result, {
    found: true, id: 42, name: product.nome, price: 129, stock: 5, available: true,
    message: 'Sim, temos 5 unidades disponíveis.',
  });

  for (const [stock, message] of [
    [1, 'Sim, temos 1 unidade disponível.'],
    [0, 'Este produto está sem estoque no momento.'],
  ]) {
    balance = stock;
    const reply = await fetch(url, { headers: { 'X-API-Key': 'local-test' } });
    assert.deepEqual(await reply.json(), { ...result, stock, message, available: stock > 0 });
  }
});
