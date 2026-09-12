<div align="center">

<img src="docs/brand/banner.svg" alt="NerdResolve Inventory API: o estoque do ERP em tempo real, dentro do seu chatbot" width="100%">

# Inventory API

**O estoque do ERP em tempo real, dentro do seu chatbot.** O cliente pergunta
"tem esse conjunto no P?", e a resposta vem do saldo real do **Bling v3** — não
de planilha, não de chute.

[![Licença](https://img.shields.io/badge/licen%C3%A7a-todos%20os%20direitos%20reservados-7C3AED)](LICENSE.md)
[![Node](https://img.shields.io/badge/node-%E2%89%A518-7C3AED)](package.json)
[![Stack](https://img.shields.io/badge/Express%204-OAuth2-7C3AED)](package.json)
[![Endpoints](https://img.shields.io/badge/endpoints-5-7C3AED)](#os-endpoints)

[O problema](#o-problema) &nbsp;·&nbsp; [Como funciona](#como-funciona) &nbsp;·&nbsp; [Decisões](#as-decisões-que-valem-registro) &nbsp;·&nbsp; [Rodar](#rodar) &nbsp;·&nbsp; [Licença](#licença)

</div>

---

## O problema

Um chatbot de vendas sabe conversar, mas não sabe o que tem no estoque. As
saídas comuns são todas ruins: planilha atualizada na mão, export do ERP que
envelhece no mesmo dia, ou — o pior — o bot chutando disponibilidade e a loja
vendendo o que já acabou.

Esta API é a ponte que faltava. Ela recebe a pergunta em **linguagem natural**,
procura no catálogo real do Bling, decide qual produto é, consulta o saldo e
devolve um JSON que o bot pode usar sem inventar nada.

```
"tem o conjunto preto no P?"
        │
        ▼
  GET /estoque?q=conjunto preto P
        │
        ├─ extrai os termos do produto (cor e tamanho saem da busca)
        ├─ busca no Bling e rankeia por score de match
        ├─ resolve a variante certa — ou pergunta de volta
        ▼
  { "found": true, "stock": 5, "available": true }
```

---

## Como funciona

O caminho completo de uma pergunta, do WhatsApp até o saldo:

```mermaid
flowchart TD
  A["Cliente pergunta no WhatsApp"] --> B["Chatbot (HTTP Action)"]
  B --> C["GET /estoque?q=..."]
  C --> D{"X-API-Key válida?"}
  D -- "não" --> E["401"]
  D -- "sim" --> F{"query tem termos suficientes?"}
  F -- "não" --> G["found=false, pede mais detalhes"]
  F -- "sim" --> H["extrai termos e busca no Bling"]
  H --> I{"access_token expirou?"}
  I -- "sim" --> J["renova pelo refresh_token"]
  J --> H
  I -- "não" --> K["rankeia os produtos por score"]
  K --> L{"achou algo?"}
  L -- "não" --> M["found=false"]
  L -- "sim" --> N{"é produto pai sem variante clara?"}
  N -- "sim" --> O["ambiguous=true com as opções"]
  N -- "não" --> P["consulta o saldo da variante"]
  P --> Q{"stock maior que zero?"}
  Q -- "sim" --> R["available=true com a quantidade"]
  Q -- "não" --> S["available=false"]
  O --> T["Bot responde ao cliente"]
  R --> T
  S --> T
  M --> T
  G --> T
```

---

## As decisões que valem registro

**Cor e tamanho saem da busca, mas voltam no ranking.** O Bling procura por
nome, e mandar `conjunto preto P` na busca não acha nada: o produto está
cadastrado como `CONJUNTO ... COR:PRETO;TAMANHO:P`. A API separa os dois
papéis — busca pelos termos do produto, e usa cor e tamanho só para escolher
entre as variantes que voltaram.

**Quando a pergunta é ambígua, a API pergunta de volta.** Se o cliente não
disse o tamanho, existirem cinco variantes não é motivo para chutar a
primeira. A resposta vem com `ambiguous: true` e a lista de opções, e quem
conduz a conversa é o bot.

**O saldo tem dois caminhos.** O endpoint de saldos do Bling nem sempre
devolve a linha do produto. Quando não devolve, a API cai para o
`saldoVirtualTotal` do produto — em vez de reportar zero e derrubar uma venda.

**A renovação de token é protegida contra corrida.** Duas requisições que
esbarram num 401 ao mesmo tempo renovariam o token duas vezes, e a segunda
invalidaria a primeira. A renovação fica atrás de uma promise única, e antes
de chamar a API ela relê o arquivo de tokens: se outro processo já renovou,
não gasta a chamada.

**Apelidos de cor viram forma canônica.** Ninguém digita `AZUL MARINHO`. A
API expande `marinho`, `terracota`, `oliva` e companhia antes de comparar.

---

## Os endpoints

| Método | Rota | Para quê |
|---|---|---|
| `GET` | `/estoque?q=` | A consulta principal: pergunta em linguagem natural, devolve o saldo |
| `GET` | `/estoque/variantes?nome=` | Todas as variantes de um produto, com o saldo de cada uma |
| `GET` | `/health` | Sonda de disponibilidade |
| `GET` | `/oauth/url` | Gera a URL de autorização do Bling |
| `GET` | `/oauth/callback` | Troca o `code` do Bling por tokens |

### As três respostas de `/estoque`

Tem, com saldo:

```json
{
  "found": true,
  "id": 900000001,
  "name": "CONJUNTO EXEMPLO COR:PRETO;TAMANHO:P",
  "price": 160.0,
  "stock": 5,
  "available": true,
  "message": "Sim, temos 5 unidade(s) disponivel(is)."
}
```

Faltou a variante — o bot precisa perguntar:

```json
{
  "found": false,
  "ambiguous": true,
  "message": "Encontrei algumas opcoes para este produto. Qual delas voce quer verificar?",
  "options": [
    { "id": 900000001, "name": "CONJUNTO EXEMPLO COR:PRETO;TAMANHO:P" },
    { "id": 900000002, "name": "CONJUNTO EXEMPLO COR:PRETO;TAMANHO:M" }
  ]
}
```

Não achou:

```json
{
  "found": false,
  "message": "Produto nao encontrado para \"xyz\". Verifique nome, cor e tamanho."
}
```

> Os dados destes exemplos são fictícios. O catálogo real é do cliente da
> integração e não está neste repositório.

---

## Por dentro

```
src/
  app.js                    monta o Express, sem abrir porta
  main.js                   entrada de runtime
  bin/oauth.js              CLI da autorização inicial
  config/env.js             todo process.env passa por aqui
  controllers/              handlers HTTP: estoque, health, oauth
  http/middleware/          X-API-Key e o handler global de erro
  routes/                   as rotas da feature de estoque
  services/
    bling.service.js        cliente OAuth2 e chamadas ao Bling
    estoque.service.js      a regra: buscar, rankear, resolver variante
  utils/matcher.js          normalização, apelidos e score de match
docs/                       integração e mapa da arquitetura
```

A regra de negócio mora em `services` e `utils/matcher.js`, sem saber que
existe HTTP. Os controllers só traduzem requisição em chamada e resposta em
JSON — é o que torna o matcher testável sem subir servidor.

| Decisão | Por quê |
|---|---|
| **Sem banco de dados** | O Bling é a fonte de verdade. Cachear saldo é como a loja erra a venda. |
| **Tokens em arquivo e em env** | Em host com disco efêmero o arquivo some; o `refresh_token` da env garante o boot. |
| **`app.js` separado de `main.js`** | O app monta sem escutar porta, então dá para testar sem subir servidor. |
| **Rate limit na frente de tudo** | A cota do Bling é do cliente. 120 req/min por IP protege ela. |

---

## Rodar

```bash
npm install
cp .env.example .env     # preencha as credenciais do seu app Bling
npm run dev              # http://localhost:3000
```

Autorize o app no Bling (uma vez só):

```bash
npm run oauth:url                        # abra a URL, autorize, copie o code
npm run oauth:exchange -- SEU_CODE       # troca o code por tokens
```

Consulte:

```bash
curl http://localhost:3000/health

curl "http://localhost:3000/estoque?q=conjunto+preto+P" \
  -H "X-API-Key: sua_chave"
```

### Deploy

Qualquer host de Node serve. O `Procfile` já está pronto para Railway ou
Render: suba o repositório, configure as variáveis de ambiente e aponte a
**redirect URL** do app no Bling para `https://seu-dominio/oauth/callback`.

---

## Configuração

Nenhum `.env` entra no repositório — o [`.env.example`](.env.example) é o
modelo.

| Variável | Para quê |
|---|---|
| `BLING_CLIENT_ID` / `BLING_CLIENT_SECRET` | Credenciais do seu app no Bling. **São segredo** |
| `BLING_REFRESH_TOKEN` | Renova o acesso sem intervenção. **É segredo** |
| `API_SECRET_KEY` | A chave que o bot manda no header `X-API-Key`. **É segredo** |
| `BLING_SYNC_ENV` | `false` impede a API de reescrever o `.env` local ao renovar |
| `PORT` | Railway e Render injetam automaticamente |

O `access_token` do Bling expira em 1 hora e a API renova sozinha. Em host com
disco efêmero, o `.tokens.json` não sobrevive ao restart: atualize
`BLING_REFRESH_TOKEN` nas variáveis do ambiente quando reautorizar.

---

## Pendências conhecidas

- **Sem suíte de testes.** O `matcher.js` é função pura e o candidato óbvio a
  ter a primeira — score, apelidos e extração de termos.
- **Sem cache.** Toda consulta bate no Bling. Em volume alto, um TTL curto por
  termo de busca economizaria cota, ao custo de um saldo levemente defasado.
- **Busca limitada a 100 produtos por termo.** Catálogo grande com nome muito
  genérico pode não trazer a variante certa na primeira página.

---

## Licença

**© 2026 NerdResolve. Todos os direitos reservados.** Veja [LICENSE.md](LICENSE.md).

O repositório é público para avaliação técnica e demonstração de portfólio. O
código pode ser lido e estudado; não há licença de uso, cópia ou
redistribuição. **Bling** e **BotConversa** são marcas dos seus titulares;
este projeto apenas consome as APIs públicas de ambos.

---

<div align="center">

<img src="docs/brand/nerdresolve-mark.png" alt="" width="72">

**Inventory API** &nbsp;·&nbsp; desenvolvido por [NerdResolve](https://nerdresolve.com)

Quer o seu bot respondendo com o estoque real? **contact@nerdresolve.com**

<sub>Feito por <a href="https://github.com/nerdresolve">Matheus Mariath</a> · NerdResolve</sub>

</div>
