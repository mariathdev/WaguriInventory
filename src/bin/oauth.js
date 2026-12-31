import 'dotenv/config';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { getAuthorizationUrl, exchangeAuthorizationCode } from '../services/bling.service.js';
import { lifetime, nonce } from '../services/oauth-state.js';

const file = '.bling-state.json';
try {
  if (process.argv[2] === 'start') {
    const state = nonce();
    const url = getAuthorizationUrl(state);
    writeFileSync(file, JSON.stringify({ state, expires: Date.now() + lifetime }), { mode: 0o600, flag: 'wx' });
    console.log(url);
  } else if (process.argv[2] === 'exchange') {
    const input = createInterface({ input: process.stdin, output: process.stdout });
    let url;
    try {
      url = new URL(await input.question('Cole a URL completa de retorno do Bling: '));
    } finally {
      input.close();
    }
    const { state, expires } = JSON.parse(readFileSync(file, 'utf8'));
    const codes = url.searchParams.getAll('code');
    const states = url.searchParams.getAll('state');
    if (Date.now() >= expires || states.length !== 1 || states[0] !== state ||
        codes.length !== 1 || !codes[0] || url.searchParams.has('error')) throw new Error();
    unlinkSync(file);
    await exchangeAuthorizationCode(codes[0]);
    console.log('Autorização concluída.');
  } else throw new Error();
} catch {
  console.error('A autorização falhou. Para reiniciar, descarte o arquivo local .bling-state.json e gere uma nova URL.');
  process.exitCode = 1;
}
