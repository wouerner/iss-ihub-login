# Login ISS/DF com certificado digital (iHub)

Código do fluxo de login que funcionou no ISSNet On-Line (nota eletrônica do Distrito Federal),
autenticando com certificado digital A1 pelo iHub.

## Como o fluxo funciona

1. Abre a página de login: `https://iss.fazenda.df.gov.br/online/Login/Login.aspx?ReturnUrl=%2fonline`
2. Clica no botão **Logar com certificado digital** (`#btnAcionaCertificado`).
3. O portal abre um popup em `https://api.ihub.com.br/auth?token=...`.
4. O popup roda a verificação **Cloudflare Turnstile**. Quando o estado é `click-once`,
   clica **uma única vez** na caixa de verificação (ponto informado pelo iHub).
   Não recarregar a página nem clicar de novo.
5. Com a verificação passada, o popup fecha sozinho e o portal entra no painel
   (`/online/Default/Master.aspx`), exibindo o titular do certificado.

Pontos que fizeram diferença na prática:

- O botão de login fica sob uma sobreposição de modal: clicar via JavaScript no
  elemento (`element.click()`) funciona quando o clique de coordenadas é bloqueado.
- A primeira tentativa pode expirar ("A verificação está demorando mais que o normal").
  Feche o popup e inicie a autenticação de novo; na segunda tentativa o iHub exibiu a caixa.
- O popup fecha sozinho ao concluir: não é erro, é o fluxo normal do iHub.

## Dados do certificado (sem segredos)

| Campo | Valor |
|---|---|
| Arquivo | `cert2027.pfx` (A1) |
| Titular | WOUERNER BRANDAO COSTA |
| CNPJ | 32944459000130 |
| AC | Certisign Multipla G7 |
| Válido de | 07/08/2026 |
| Válido até | 07/08/2027 |

A senha do `.pfx` não fica neste repositório: copie `.env.example` para `.env`
e preencha `PFX_PASSWORD`. O arquivo `cert2027.pfx` também não vai para o Git
(veja `.gitignore`).

## Executar

```bash
npm install
cp .env.example .env   # preencha PFX_PASSWORD
node login.js
```

O script usa Playwright (Chromium). Para produção com o `.pfx`, configure o
certificado como certificado de cliente no contexto do navegador
(`browserContextOptions` com `clientCertificates`) ou instale-o no sistema.
