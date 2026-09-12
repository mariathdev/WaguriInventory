# Guia de integração

Como colocar esta API no ar e ligá-la a um chatbot.

> Os nomes de produto, IDs e preços deste guia são **fictícios**, escolhidos
> para ilustrar o formato das respostas. O catálogo real pertence ao cliente
> da integração e não está neste repositório.

## Arquitetura

```
Cliente (WhatsApp / Instagram)
         |
         v
    [Plataforma de chatbot]
    Fluxo com GPT Action
         |
         | (1) o GPT identifica o produto na conversa
         | (2) chama a HTTP Action
         v
    [esta API]
    Node.js + Express
         |
         | (3) GET /produtos?nome=...
         | (4) GET /estoques/saldos?idsProdutos[]=...
         v
    [Bling API v3]            <- fonte de verdade
    https://api.bling.com.br/Api/v3
```

---

## 1. Deploy

O `Procfile` já declara o processo web, então Railway e Render funcionam sem
configuração extra.

1. Suba este repositório para o seu GitHub.
2. Crie o projeto no host a partir do repositório.
3. Configure as variáveis de ambiente:

```
BLING_CLIENT_ID          = <Client ID do seu app Bling>
BLING_CLIENT_SECRET      = <Client Secret do seu app Bling>
BLING_ACCESS_TOKEN       = <opcional; vazio faz a API renovar pelo refresh>
BLING_REFRESH_TOKEN      = <refresh_token atual>
API_SECRET_KEY           = <chave forte que você gera>
```

4. Faça o deploy. O host expõe uma URL pública.
5. Teste: `GET https://seu-dominio/health` deve responder `{"ok":true,...}`.

Gere a `API_SECRET_KEY` com algo imprevisível, não com uma palavra escolhida
a dedo:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Renovação de tokens

O `access_token` do Bling expira em 1 hora. A API renova sozinha usando o
`refresh_token`, e salva os tokens novos em `.tokens.json` (que já está no
`.gitignore`).

Se o Bling responder `invalid_grant`, o `refresh_token` expirou ou foi
revogado. Refaça a autorização:

```bash
npm run oauth:url                     # abra a URL e autorize o app
npm run oauth:exchange -- SEU_CODE    # troque o code por tokens
```

Em host com disco efêmero, o `.tokens.json` pode não sobreviver ao restart.
Depois de reautorizar, atualize o `BLING_REFRESH_TOKEN` nas variáveis do
ambiente.

---

## 2. Endpoints

### `GET /estoque?q={descrição}`

A consulta principal, chamada pelo chatbot.

| Parâmetro | Tipo | Obrigatório | Descrição |
|---|---|---|---|
| `q` | string | sim | Nome do produto em linguagem natural, com cor e tamanho quando houver |

Header obrigatório:

```
X-API-Key: <sua API_SECRET_KEY>
```

Exemplos de query:

- `?q=conjunto exemplo preto P`
- `?q=kimono azul marinho M`
- `?q=macacao modelo terracota G`

**Produto encontrado, com saldo:**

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

**Sem estoque:**

```json
{
  "found": true,
  "id": 900000001,
  "name": "CONJUNTO EXEMPLO COR:PRETO;TAMANHO:P",
  "price": 160.0,
  "stock": 0,
  "available": false,
  "message": "Este produto nao esta disponivel no momento (estoque zerado)."
}
```

**Ambíguo — faltou cor ou tamanho:**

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

**Não encontrado:**

```json
{
  "found": false,
  "message": "Produto nao encontrado para \"xyz\". Verifique nome, cor e tamanho."
}
```

### `GET /estoque/variantes?nome={nome_base}`

Lista as variantes de uma família de produtos com o saldo de cada uma. Útil
para o bot montar uma tabela de disponibilidade de uma vez.

---

## 3. Configuração no chatbot

### Passo 1 — a Action do GPT

Registre uma função com este schema:

```json
{
  "name": "consultar_estoque",
  "description": "Consulta o estoque em tempo real de um produto. Use quando o cliente perguntar sobre disponibilidade, quantidade ou se uma peça está disponível. Sempre inclua cor e tamanho quando o cliente informar.",
  "parameters": {
    "type": "object",
    "properties": {
      "q": {
        "type": "string",
        "description": "Nome completo do produto, incluindo cor e tamanho quando mencionados."
      }
    },
    "required": ["q"]
  }
}
```

URL da Action:

```
GET https://seu-dominio/estoque?q={q}
```

Header da Action:

```
X-API-Key: <sua API_SECRET_KEY>
```

### Passo 2 — o fluxo

```
[entrada do cliente]
        |
        v
[bloco GPT com a Action]
  - identifica que é uma consulta de estoque
  - chama consultar_estoque
  - recebe o JSON
  - formula a resposta em linguagem natural
        |
        v
[bloco de resposta]
```

### Passo 3 — o system prompt

```
Você é um assistente de atendimento de uma loja.

Quando o cliente perguntar sobre disponibilidade ou estoque:
1. Use a função consultar_estoque para verificar em tempo real
2. Inclua SEMPRE cor e tamanho na query se o cliente mencionar
3. Se "available" for true, informe que a peça está disponível
4. Se "available" for false, informe que não há estoque no momento
5. Se "ambiguous" for true, pergunte qual variante o cliente quer (use "options")
6. Se "found" for false, peça para o cliente descrever melhor o produto

NUNCA invente informação de estoque. Sempre consulte a função antes de responder.
```

---

## 4. Obter os tokens OAuth2 do Bling

Feito uma única vez, na configuração inicial.

1. Acesse **Bling > Configurações > API > Meus Aplicativos**.
2. Crie um aplicativo, se ainda não tiver.
3. Anote o Client ID e o Client Secret.
4. Configure a redirect URL do app para `https://seu-dominio/oauth/callback`.
5. Gere a URL de autorização e abra no navegador:

```bash
npm run oauth:url
```

6. Autorize o acesso. O Bling redireciona com `?code=...`.
7. Troque o code por tokens:

```bash
npm run oauth:exchange -- SEU_CODE
```

O comando aceita a URL inteira do redirecionamento e extrai o `code` sozinho.
Os tokens saem mascarados no log — o valor cheio vai só para o `.tokens.json`.

---

## 5. Verificação

Depois do deploy:

```bash
# sonda
curl https://seu-dominio/health

# produto existente, com variante completa
curl "https://seu-dominio/estoque?q=conjunto+exemplo+preto+P" \
  -H "X-API-Key: sua_chave"

# sem o tamanho — deve responder com opções
curl "https://seu-dominio/estoque?q=kimono+azul+marinho" \
  -H "X-API-Key: sua_chave"

# produto inexistente
curl "https://seu-dominio/estoque?q=produto+inexistente" \
  -H "X-API-Key: sua_chave"

# sem a chave — deve responder 401
curl "https://seu-dominio/estoque?q=teste"
```

---

## 6. O fluxo completo, de ponta a ponta

```
Cliente: "tem o conjunto exemplo preto tamanho P?"
                    |
                    v
            [plataforma de chatbot]
                    |
                    v
         [GPT identifica a consulta]
         chama consultar_estoque
         q: "conjunto exemplo preto P"
                    |
                    v
              [esta API]
         1. extrai os termos: [CONJUNTO, EXEMPLO, PRETO, P]
         2. busca no Bling pelos termos do produto
         3. rankeia os resultados por score de match
         4. score 1.00: "CONJUNTO EXEMPLO COR:PRETO;TAMANHO:P"
         5. consulta o saldo dessa variante
         6. saldoFisicoTotal: 5
                    |
                    v
         Resposta ao GPT:
         {
           "found": true,
           "name": "CONJUNTO EXEMPLO COR:PRETO;TAMANHO:P",
           "stock": 5,
           "available": true,
           "message": "Sim, temos 5 unidade(s) disponivel(is)."
         }
                    |
                    v
         [GPT formula a resposta]
         "Sim! Temos o Conjunto Exemplo na cor preta no
          tamanho P disponível. Posso ajudar em algo mais?"
                    |
                    v
              [cliente recebe a resposta]
              sem reiniciar o fluxo
```

---

## Segurança

- Nunca versione `.env` ou `.tokens.json` — ambos estão no `.gitignore`.
- Rotacione a `API_SECRET_KEY` se ela vazar.
- Mantenha o `refresh_token` nas variáveis do ambiente de deploy, nunca no
  código.
- A API responde 401 sem a `X-API-Key` correta; `/health` e `/oauth/callback`
  são as únicas rotas públicas, por necessidade do fluxo OAuth.
