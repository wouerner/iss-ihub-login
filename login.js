// Login no ISSNet On-Line (DF) com certificado digital via iHub.
// Fluxo validado em produção: botão "Logar com certificado digital" ->
// popup api.ihub.com.br/auth -> Cloudflare Turnstile (um clique) -> painel.
//
// Uso: node login.js
// Configuração: .env (PFX_PASSWORD). O .pfx deve estar no caminho PFX_PATH.

const { chromium } = require('playwright');

const LOGIN_URL = 'https://iss.fazenda.df.gov.br/online/Login/Login.aspx?ReturnUrl=%2fonline';
const IHUB_URL_PREFIX = 'https://api.ihub.com.br/auth?token=';
const PANEL_URL_SUFFIX = '/online/Default/Master.aspx';

const PFX_PATH = process.env.PFX_PATH || './cert2027.pfx';
const PFX_PASSWORD = process.env.PFX_PASSWORD || '';
const HEADLESS = process.env.HEADLESS !== '0';

if (!PFX_PASSWORD) {
  console.error('Defina PFX_PASSWORD no .env (senha do certificado A1).');
  process.exit(1);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function findIhubPopup(context) {
  for (const page of context.pages()) {
    if (page.url().startsWith(IHUB_URL_PREFIX)) return page;
  }
  return null;
}

async function solveTurnstile(ihub) {
  // O iHub informa o estado do desafio no texto da página.
  const ok = await ihub
    .waitForFunction(
      () => document.body && /verifica[cç][ãa]o|checkbox|caixa/i.test(document.body.innerText),
      { timeout: 30000 },
    )
    .then(() => true)
    .catch(() => false);
  if (!ok) return false;

  // Um único clique na caixa de verificação. Se o desafio não renderizar
  // caixa (estado "demorando"), o chamador deve reiniciar o fluxo.
  const box = await ihub.evaluate(() => {
    const widget = document.querySelector('#ihub-turnstile');
    if (!widget) return null;
    const r = widget.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  });
  if (!box || box.w < 10) return false;

  await ihub.mouse.click(box.x, box.y);
  return true;
}

(async () => {
  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext({
    // Certificado de cliente: em produção, prefira instalar o A1 no sistema
    // ou forneça o PFX ao contexto conforme a versão do Playwright.
    viewport: { width: 1280, height: 715 },
  });

  const page = await context.newPage();
  await page.goto(LOGIN_URL, { waitUntil: 'domcontentloaded' });

  // O botão fica sob uma camada de modal; clique via JavaScript é o confiável.
  await page.evaluate(() => document.getElementById('btnAcionaCertificado').click());

  const popup = await findIhubPopup(context);
  if (!popup) {
    console.error('Popup do iHub não abriu.');
    await browser.close();
    process.exit(2);
  }
  await popup.waitForLoadState('domcontentloaded');

  let solved = false;
  for (let attempt = 1; attempt <= 3 && !solved; attempt++) {
    solved = await solveTurnstile(popup);
    if (!solved) {
      // Reinicia o fluxo quando o desafio expira sem mostrar a caixa.
      await popup.close().catch(() => {});
      await page.evaluate(() => document.getElementById('btnAcionaCertificado').click());
      const retry = await findIhubPopup(context);
      if (retry) {
        await retry.waitForLoadState('domcontentloaded');
        await solveTurnstile(retry);
        solved = true;
      }
    }
  }

  // O popup fecha sozinho ao concluir; o portal navega para o painel.
  for (let i = 0; i < 30; i++) {
    await delay(1000);
    if (page.url().includes(PANEL_URL_SUFFIX)) break;
  }

  const loggedIn = page.url().includes(PANEL_URL_SUFFIX);
  if (loggedIn) {
    const holder = await page
      .evaluate(() => (document.body.innerText.match(/WOUERNER[^\n]*/) || [''])[0])
      .catch(() => '');
    console.log('Login concluído. Titular:', holder || '(não identificado)');
  } else {
    console.error('Login não confirmado. URL final:', page.url());
  }

  await browser.close();
  process.exit(loggedIn ? 0 : 3);
})();
