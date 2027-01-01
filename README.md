<h1 align="center">
  <img src="docs/images/banner.svg" width="100%" alt="Waguri Inventory API">
</h1>

<p align="center"><strong>Check Bling stock from a customer conversation.</strong></p>

<p align="center">
  <a href="#getting-started">Getting started</a> ·
  <a href="#endpoints">Endpoints</a> ·
  <a href="#matching">Matching</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#license">License</a>
</p>

A customer asks for a black set in size P. The chatbot sends `conjunto preto P` to the API and gets a quantity and a reply in Portuguese. If several variants match, the bot can ask which one the customer wants.

[![GET estoque returns five units of Conjunto preto P from the test catalog](docs/screenshots/example.png)](docs/screenshots/example.png)

[Mobile example](docs/screenshots/mobile.png) · [HTTP test](test/stock.test.js)

<details>
<summary>Test without a store</summary>

Compare a single match with a query that needs clarification. Then check how requests without credentials are handled.

[Stock scenarios](test/stock.test.js) · [Authorization tests](test/security.test.js)

</details>

## Getting started

```sh
git clone https://github.com/mariathdev/WaguriInventory.git
cd WaguriInventory
```

Open [docs/demo.html](docs/demo.html) locally to compare five units, the last unit and an empty shelf. Each scenario includes a downloadable JSON example. The demo uses fictional data and works offline.

| Goal | Requirements |
| --- | --- |
| Try the example | Node.js 18+ and npm. The test runs both services on loopback. |
| Query a store | A Bling application, its OAuth credentials and a key shared with the chatbot. |

```sh
npm ci
node --test
cp .env.example .env
```

Set `BLING_CLIENT_ID`, `BLING_CLIENT_SECRET` and `API_SECRET_KEY` in `.env`.
**The server refuses to start without an API key.**

Run `npm run oauth:url`, open the printed URL and authorize the store.
Run the exchange command and paste the complete redirect URL at the prompt within five minutes. The CLI requires the original state file in the same directory. Do not share the URL or commit the state file.

```sh
npm run oauth:exchange
npm run dev
```

In a second shell, set `API_SECRET_KEY` to the same value before querying the store.

```sh
curl http://localhost:3000/health
curl -G http://localhost:3000/estoque --data-urlencode 'q=conjunto preto P' \
  -H "X-API-Key: $API_SECRET_KEY"
```

### Browser authorization

Use HTTPS. Start the request to `/oauth/url` with the API key from a trusted operator session. Complete the authorization in that same browser. The callback validates a single-use state bound to a secure, HTTP-only cookie. Pending requests expire after five minutes and live in one process. Use session affinity for multiple instances. Restart authorization after a restart. Do not store the API key in public frontend code.

## Endpoints

| Method | Route | What for |
|---|---|---|
| `GET` | `/estoque?q=` | The main query: a natural-language question, returns the balance |
| `GET` | `/estoque/variantes?nome=` | Every variant of a product, with the balance of each |
| `GET` | `/health` | Availability probe |
| `GET` | `/oauth/url` | Generates the Bling authorization URL |
| `GET` | `/oauth/callback` | Exchanges the Bling `code` for tokens |

| Response | Chatbot action |
| --- | --- |
| `found: true` | Read `stock` and `available`. A matching product can have zero units. |
| `ambiguous: true` | Offer the returned `options` and ask for a size or color. |
| `found: false` without options | Ask for a more specific product name. |

<details>
<summary>Sample responses for a chatbot integration</summary>

### The three responses from `/estoque`

In stock, with a balance:

```json
{
  "found": true,
  "id": 900000001,
  "name": "CONJUNTO EXEMPLO COR:PRETO;TAMANHO:P",
  "price": 160.0,
  "stock": 5,
  "available": true,
  "message": "Sim, temos 5 unidades disponíveis."
}
```

The variant is missing — the bot needs to ask:

```json
{
  "found": false,
  "ambiguous": true,
  "message": "Encontrei algumas opções. Qual delas você quer consultar?",
  "options": [
    { "id": 900000001, "name": "CONJUNTO EXEMPLO COR:PRETO;TAMANHO:P" },
    { "id": 900000002, "name": "CONJUNTO EXEMPLO COR:PRETO;TAMANHO:M" }
  ]
}
```

Not found:

```json
{
  "found": false,
  "message": "Produto não encontrado para \"xyz\". Verifique nome, cor e tamanho."
}
```

> The data in these examples is fictitious. The real catalog belongs to the
> integration's client and isn't in this repository. The `message` field ships
> in Portuguese because it's the text the bot relays to the end customer.

</details>

## Matching

1. [The matcher](src/utils/matcher.js) separates product terms from attributes such as color and size.
2. [The stock service](src/services/estoque.service.js) searches up to 100 entries per query and ranks candidates against the full request. Ambiguous results can include up to six choices.
3. The service reads the physical balance from Bling. If that row is missing, it checks the product’s virtual balance. Each lookup uses a fresh request.

See the [integration guide](docs/INTEGRACAO.md) and [project structure](docs/ESTRUTURA.md) for implementation details.

## Configuration

| Variable | What for |
|---|---|
| `BLING_CLIENT_ID` / `BLING_CLIENT_SECRET` | Your Bling app credentials. **They are secrets** |
| `BLING_REFRESH_TOKEN` | Renews access without intervention. **It is a secret** |
| `API_SECRET_KEY` | The key the bot sends in the `X-API-Key` header. **It is a secret** |
| `BLING_SYNC_ENV` | `false` stops the API from rewriting the local `.env` on renewal |
| `PORT` | Railway and Render inject it automatically |

The Bling `access_token` expires in 1 hour and the API renews it on its own. On
a host with ephemeral disk, `.tokens.json` doesn't survive a restart: update
`BLING_REFRESH_TOKEN` in the environment variables whenever you reauthorize.

For a hosted deployment, register `https://your-domain/oauth/callback` as the redirect URL in Bling.
The server limits requests to 120 per minute per IP.

## License

See [LICENSE.md](LICENSE.md).

The repository is public for technical evaluation and portfolio demonstration.
The code may be read and studied; there is no license to use, copy or
redistribute it. **Bling** and **BotConversa** are trademarks of their
respective owners; this project only consumes the public APIs of both.

<p align="center"><a href="https://waguri.dev/"><img src="docs/brand/waguri-mark.svg" alt="" width="17" height="19"></a> &nbsp;<sub>Desenvolvido por <a href="https://waguri.dev/">Waguri.dev</a></sub></p>
