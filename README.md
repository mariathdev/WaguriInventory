<h1 align="center">
  <img src="docs/images/banner.svg" width="100%" alt="Waguri Inventory API">
</h1>

<p align="center"><strong>Consulte o estoque do Bling durante o atendimento ao cliente.</strong></p>

<p align="center">
  <a href="#primeiros-passos">Primeiros passos</a> ·
  <a href="#rotas">Rotas</a> ·
  <a href="#busca-de-produtos">Busca de produtos</a> ·
  <a href="#configuração">Configuração</a> ·
  <a href="#licença">Licença</a>
</p>

Uma cliente pergunta se há um conjunto preto no tamanho P. O chatbot envia `conjunto preto P` à API e recebe a quantidade disponível e uma resposta em português. Se houver mais de uma opção, o bot pode perguntar qual delas a cliente quer.

[![Consulta a GET /estoque com cinco unidades de conjunto preto P no catálogo de teste](docs/screenshots/example.png)](docs/screenshots/example.png)

[Exemplo no celular](docs/screenshots/mobile.png) · [Teste HTTP](test/stock.test.js)

<details>
<summary>Teste sem conectar uma loja</summary>

Compare uma busca com resultado único e outra que precisa de mais detalhes. Em seguida, confira como a API trata requisições sem credenciais.

[Cenários de estoque](test/stock.test.js) · [Testes de autorização](test/security.test.js)

</details>

## Primeiros passos

```sh
git clone https://github.com/mariathdev/WaguriInventory.git
cd WaguriInventory
```

Abra [docs/demo.html](docs/demo.html) no navegador para comparar três situações de estoque, com cinco unidades, apenas uma ou nenhuma. Cada cenário permite baixar um exemplo em JSON. A demonstração usa dados fictícios e funciona sem internet.

| Objetivo | Requisitos |
| --- | --- |
| Testar o exemplo | Node.js 18 ou superior e npm. O teste executa os dois serviços na interface de rede local (`localhost`). |
| Consultar uma loja | Aplicativo cadastrado no Bling, credenciais OAuth e uma chave compartilhada com o chatbot. |

```sh
npm ci
node --test
cp .env.example .env
```

Preencha `BLING_CLIENT_ID`, `BLING_CLIENT_SECRET` e `API_SECRET_KEY` no arquivo `.env`.
**O servidor só inicia com a chave da API configurada.**

Execute `npm run oauth:url`, abra o endereço exibido e autorize o acesso à loja.
Execute o primeiro comando abaixo e cole a URL completa de redirecionamento quando o terminal pedir. Você tem cinco minutos para concluir a troca. Mantenha o arquivo de estado original no mesmo diretório. Não compartilhe a URL nem inclua o arquivo de estado no Git.

```sh
npm run oauth:exchange
npm run dev
```

Em outro terminal, defina `API_SECRET_KEY` com o mesmo valor antes de consultar a loja.

```sh
curl http://localhost:3000/health
curl -G http://localhost:3000/estoque --data-urlencode 'q=conjunto preto P' \
  -H "X-API-Key: $API_SECRET_KEY"
```

### Autorização pelo navegador

Use HTTPS. A partir de uma sessão confiável de operador, envie a chave da API na requisição a `/oauth/url` e conclua a autorização no mesmo navegador. A rota de retorno valida um estado de uso único vinculado a um cookie com os atributos `Secure` e `HttpOnly`. As solicitações pendentes ficam em um único processo e expiram em cinco minutos. Se houver várias instâncias, use afinidade de sessão. Se o processo reiniciar, refaça a autorização. Nunca exponha a chave da API no código público do navegador.

## Rotas

| Método | Rota | Função |
|---|---|---|
| `GET` | `/estoque?q=` | Consulta o saldo a partir de uma pergunta em linguagem natural. |
| `GET` | `/estoque/variantes?nome=` | Lista as variantes do produto e o saldo de cada uma. |
| `GET` | `/health` | Verifica a disponibilidade do serviço. |
| `GET` | `/oauth/url` | Gera o endereço de autorização do Bling. |
| `GET` | `/oauth/callback` | Troca o `code` do Bling por tokens. |

| Resposta | Ação do chatbot |
| --- | --- |
| `found: true` | Consulte `stock` e `available`. Um produto encontrado pode estar sem estoque. |
| `ambiguous: true` | Apresente as alternativas de `options` e pergunte o tamanho ou a cor. |
| `found: false` sem opções | Peça um nome de produto mais específico. |

<details>
<summary>Exemplos de resposta para integrar o chatbot</summary>

### As três respostas de `/estoque`

**Produto em estoque**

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

**Mais de uma variante encontrada**

O bot precisa confirmar a opção com a cliente.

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

**Produto não encontrado**

```json
{
  "found": false,
  "message": "Produto não encontrado para \"xyz\". Verifique nome, cor e tamanho."
}
```

> Os dados são fictícios. O catálogo real pertence ao cliente e fica fora deste repositório. O campo `message` já vem em português para que o bot possa repassar o texto ao consumidor.

</details>

## Busca de produtos

1. O [módulo de busca](src/utils/matcher.js) separa o nome do produto de atributos como cor e tamanho.
2. O [serviço de estoque](src/services/estoque.service.js) pesquisa até 100 registros por consulta e ordena os resultados conforme o pedido completo. Em caso de dúvida, a API pode devolver até seis opções.
3. O serviço consulta o saldo físico no Bling. Se faltar esse registro, consulta o saldo virtual do produto. Cada consulta faz uma nova requisição.

Veja os detalhes no [guia de integração](docs/INTEGRACAO.md) e na [estrutura do projeto](docs/ESTRUTURA.md).

## Configuração

| Variável | Função |
|---|---|
| `BLING_CLIENT_ID` / `BLING_CLIENT_SECRET` | Credenciais do aplicativo no Bling. Mantenha esses valores em sigilo. |
| `BLING_REFRESH_TOKEN` | Renova o acesso automaticamente. Mantenha o token em sigilo. |
| `API_SECRET_KEY` | Chave secreta que o bot envia no cabeçalho `X-API-Key`. |
| `BLING_SYNC_ENV` | Use `false` para impedir que a API reescreva o `.env` local durante a renovação. |
| `PORT` | Railway e Render definem a porta automaticamente. |

O `access_token` do Bling expira em uma hora e a API o renova automaticamente. Em servidores com armazenamento temporário, o arquivo `.tokens.json` desaparece quando o processo reinicia. Atualize a variável de ambiente `BLING_REFRESH_TOKEN` sempre que refizer a autorização.

Ao publicar o serviço, cadastre `https://your-domain/oauth/callback` no Bling como URL de redirecionamento. Substitua `your-domain` pelo domínio da aplicação.
O servidor aceita até 120 requisições por minuto por IP.

## Licença

Consulte a [licença](LICENSE.md).

O repositório é público para avaliação técnica e demonstração de portfólio. Você pode ler e estudar o código. A licença não autoriza o uso, a cópia ou a redistribuição. **Bling** e **BotConversa** são marcas de seus respectivos titulares. O projeto apenas consome as APIs públicas desses serviços.

<p align="center"><a href="https://waguri.dev/"><img src="docs/brand/waguri-mark.svg" alt="" width="17" height="19"></a> &nbsp;<sub>Desenvolvido por <a href="https://waguri.dev/">Waguri.dev</a></sub></p>
