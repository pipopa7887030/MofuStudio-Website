import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const images = resolve(process.argv[2] || join(root, 'dist', 'screenshots'));
const fixturePicture = process.env.MOFU_FIXTURE_IMAGE;
const legacyPicture = process.env.MOFU_LEGACY_FIXTURE_IMAGE;
const prefix = '/MofuStudio-Website';
const temp = await mkdtemp(join(tmpdir(), 'mofu-browser-'));
const port = Number(process.env.MOFU_WEBSITE_TEST_PORT || 34719);
const base = `http://127.0.0.1:${port}${prefix}/`;
await mkdir(images, {recursive:true});
let browser, server;
function build(dir) { execFileSync(process.execPath, ['build.mjs'], { cwd:dir, stdio:'inherit' }); }
async function start(dir) {
  server = spawn(process.execPath, ['preview.mjs'], {cwd:dir, env:{...process.env, PORT:String(port), BASE_PATH:prefix}, stdio:['ignore','pipe','inherit']});
  await Promise.race([once(server.stdout,'data'), once(server,'exit').then(() => {throw new Error('server exited');})]);
  assert.equal((await fetch(base)).status, 200);
}
async function stop() {
  if (server?.exitCode === null) {
    const exited = once(server,'exit');
    server.kill();
    await exited;
  }
  server = null;
}
async function open(page, path, heading) {
  assert.equal((await page.goto(base+path)).status(),200);
  await page.getByRole('heading',{name:heading, exact:true}).waitFor();
  assert.equal(await page.evaluate(() => document.getAnimations().filter(item =>
    item instanceof CSSAnimation).length),0,path);
  assert.deepEqual(await page.locator('main').evaluate(node => {
    const targets = [...node.querySelectorAll('h1,h2,p')];
    return targets.filter(el => /[｜|]$/.test(el.textContent.trim()) ||
      ['::before','::after'].some(pseudo => /^["']?[｜|]["']?$/.test(getComputedStyle(el,pseudo).content)))
      .map(el => el.textContent);
  }),[],path);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,path);
  assert.equal(await page.locator('h1').evaluate(node => getComputedStyle(node).fontFamily.split(',')[0]),'JasonHandwriting3',path);
}
async function equalGeometry(page, selectors) {
  const values = await Promise.all(selectors.map(selector => page.locator(selector).boundingBox()));
  assert.ok(values.every(Boolean));
  for (const key of ['y','width','height']) assert.ok(Math.abs(values[0][key]-values[1][key]) < 1, `${selectors.join(' / ')}: ${key}`);
}
async function patch(name, update) {
  const file = join(temp,'data',name+'.json');
  const source = JSON.parse(await readFile(file,'utf8'));
  update(source);
  await writeFile(file, JSON.stringify(source));
}
try {
  build(root);
  await start(root);
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined, args:['--disable-dev-shm-usage']});
  const context = await browser.newContext({viewport:{width:1440,height:1000}, permissions:['clipboard-read','clipboard-write']});
  const page = await context.newPage();
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  const routes = [
    ['', 'MofuStudio', '01-brand'], ['mofulink/','MofuLink','02-mofulink'],
    ['mofulink/features/','功能介紹','03-features'], ['mofulink/characters/','角色圖鑑','04-characters'],
    ['mofulink/studio/','角色創作工坊','05-studio'], ['mofulink/guide/','使用指南','06-guide'],
    ['mofulink/showcase/','程式展示','07-showcase'], ['mofukiki/','MofuKiki','08-mofukiki']
  ];
  for (const [path, heading, file] of routes) {
    await open(page,path,heading);
    await page.screenshot({path:join(images,file+'.png'), fullPage:true, animations:'disabled'});
  }
  const cdp = await context.newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  async function checkRenderedFont(selector) {
    const { root: document } = await cdp.send('DOM.getDocument');
    const { nodeId } = await cdp.send('DOM.querySelector',{nodeId:document.nodeId,selector});
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
    assert.ok(fonts.length > 0 && fonts.every(font => font.isCustomFont && font.postScriptName === 'JasonHandwriting3'),JSON.stringify(fonts));
  }
  await open(page,'','MofuStudio');
  await checkRenderedFont('h1');
  await checkRenderedFont('.entry-card-copy');
  for (const child of ['', ' .product-logo', ' .eyebrow', ' h2', ' .entry-card-copy']) {
    await equalGeometry(page,['.entry-card-light'+child,'.entry-card-dark'+child]);
  }
  const firstCard = page.locator('.entry-card-light');
  assert.equal(await firstCard.evaluate(node => getComputedStyle(node).borderTopLeftRadius),'24px');
  assert.equal(await firstCard.evaluate(node => getComputedStyle(node,'::before').borderTopWidth),'1px');
  const cardBefore = await firstCard.boundingBox();
  const shadowBefore = await firstCard.evaluate(node => getComputedStyle(node).boxShadow);
  await firstCard.hover();
  await page.waitForFunction(before => getComputedStyle(document.querySelector('.entry-card-light')).boxShadow !== before,shadowBefore);
  assert.deepEqual(await firstCard.boundingBox(),cardBefore);
  const dc = await page.locator('.brand-logo').getAttribute('src');
  assert.equal(await page.locator('link[rel=icon]').getAttribute('href'),dc);
  assert.deepEqual(await page.locator('.community-icon').evaluateAll(icons => [...new Set(icons.map(icon => icon.src))]),[dc]);
  assert.equal(await page.locator('.entry-card .button').count(),0);
  await page.locator('.entry-card-light').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('heading',{name:'MofuLink',exact:true}).waitFor();
  assert.equal(new URL(page.url()).pathname,prefix+'/mofulink/');
  await page.getByRole('link',{name:'MofuStudio'}).first().click();
  await page.locator('.entry-card-dark').click({position:{x:8,y:180}});
  await page.getByRole('link',{name:'返回 MofuStudio'}).click();
  assert.equal(page.url(),base);
  await open(page,'mofulink/','MofuLink');
  await page.getByText('不只是桌寵，也是你的日常夥伴。',{exact:true}).waitFor();
  await page.locator('img.link-art').evaluate(async node => {
    await node.decode();
    if (node.naturalWidth !== 1312 || node.naturalHeight !== 1199 || getComputedStyle(node).objectFit !== 'contain') {
      throw new Error('Hero artwork ratio changed');
    }
  });
  assert.ok(await page.locator('.nav-logo').getAttribute('src'));
  await page.getByRole('link',{name:/日麻 AI 教練/}).click();
  await page.getByRole('heading',{name:'功能介紹'}).waitFor();
  assert.match(page.url(), /#coach$/);
  await open(page,'mofulink/studio/','角色創作工坊');
  const prompt = page.getByRole('textbox',{name:'指令預覽'});
  for (const name of ['完整角色製作','單純素材整理','專屬台詞製作','現有角色更新']) {
    await page.getByLabel('製作類型').selectOption({label:name});
    assert.ok((await prompt.inputValue()).includes(name));
  }
  await page.getByLabel('角色名稱').fill('測試角色');
  const copied = await prompt.inputValue();
  assert.equal(await prompt.evaluate(node => getComputedStyle(node).fontFamily.split(',')[0]),'JasonHandwriting3');
  await checkRenderedFont('.panel .actions button');
  assert.match(copied,/測試角色/);
  await page.getByRole('button',{name:'一鍵複製'}).click();
  await page.getByRole('status').getByText('已複製指令。').waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()),copied);
  const chat = page.getByRole('link',{name:'開啟 ChatGPT'});
  assert.equal(await chat.getAttribute('href'),'https://chatgpt.com/');
  await context.route('https://chatgpt.com/', route => route.fulfill({body:'ChatGPT target check'}));
  const newTab = page.waitForEvent('popup');
  await chat.click();
  const chatTab = await newTab;
  assert.equal(chatTab.url(),'https://chatgpt.com/');
  await chatTab.close();
  await open(page,'mofulink/guide/','使用指南');
  assert.equal(await page.locator('details[open]').count(),1);
  assert.equal(await page.locator('details[open] summary').textContent(),'取得 MofuLink');
  const guide = page.locator('summary').getByText('安裝與首次啟動');
  await guide.click();
  assert.equal(await page.locator('details[open]').count(),2);
  await guide.click();
  assert.equal(await page.locator('details[open]').count(),1);
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({width,height:700});
    let previous;
    for (const [path,heading] of routes) {
      await open(page,path,heading);
      if (!path.startsWith('mofulink/')) continue;
      const boxes = await page.locator('.product-nav a').evaluateAll(links => links.map(node => {
        const {x,y,width,height} = node.getBoundingClientRect();
        return [x,y,width,height];
      }));
      if (previous) assert.deepEqual(boxes,previous,path);
      previous = boxes;
    }
  }
  const fontReady = Promise.withResolvers();
  const fontRequested = Promise.withResolvers();
  await page.route('**/assets/fonts/JasonHandwriting3.woff2',async route => {
    fontRequested.resolve();
    await fontReady.promise;
    await route.continue();
  });
  await page.goto(base+'mofulink/',{waitUntil:'commit'});
  await fontRequested.promise;
  await page.locator('link[rel=stylesheet]').evaluate(node => { if (!node.sheet) return new Promise(resolve => node.addEventListener('load',resolve,{once:true})); });
  const reservedHeader = await page.locator('#header').boundingBox();
  assert.equal(await page.locator('.product-nav').count(),0);
  fontReady.resolve();
  await page.getByRole('heading',{name:'MofuLink',exact:true}).waitFor();
  await checkRenderedFont('h1');
  assert.deepEqual(await page.locator('#header').boundingBox(),reservedHeader);
  await page.unroute('**/assets/fonts/JasonHandwriting3.woff2');

  const pendingConfig = Promise.withResolvers();
  await page.route('**/data/site-config.json', async route => {await pendingConfig.promise; await route.continue();});
  await page.goto(base+'mofulink/',{waitUntil:'commit'});
  const nav = page.getByRole('navigation',{name:'MofuLink',exact:true});
  await page.locator('link[rel=stylesheet]').evaluate(node => { if (!node.sheet) return new Promise(resolve => node.addEventListener('load',resolve,{once:true})); });
  const headerBefore = await page.locator('#header').boundingBox();
  pendingConfig.resolve();
  await nav.waitFor();
  await page.locator('.nav-logo').evaluate(node => node.decode());
  assert.deepEqual(await page.locator('#header').boundingBox(),headerBefore);
  await page.unroute('**/data/site-config.json');
  await page.setViewportSize({width:390,height:900});
  await open(page,'','MofuStudio');
  const mobileCards = await page.locator('.entry-card').evaluateAll(cards => cards.map(card => {
    const {left,top,width,height} = card.getBoundingClientRect();
    const offsets = [...card.querySelector('.entry-card-content').children].map(node => node.getBoundingClientRect().top-top);
    return {left,width,height,offsets};
  }));
  assert.deepEqual(mobileCards[0],mobileCards[1]);
  const touchContext = await browser.newContext({viewport:{width:390,height:900},hasTouch:true,isMobile:true});
  const touchPage = await touchContext.newPage();
  await open(touchPage,'','MofuStudio');
  await touchPage.locator('.entry-card-dark .product-logo').tap();
  await touchPage.getByRole('heading',{name:'MofuKiki',exact:true}).waitFor();
  await touchContext.close();
  await page.screenshot({path:join(images,'09-brand-mobile.png'),fullPage:true,animations:'disabled'});
  await stop();

  for (const name of ['site','templates','media','data','build.mjs','schema.mjs','preview.mjs','package.json']) {
    await cp(join(root,name),join(temp,name),{recursive:true});
  }
  async function fixtureMedia(path) {
    if (!path) return '';
    const bytes = await readFile(path);
    const ref = 'media/'+createHash('sha256').update(bytes).digest('hex')+'.png';
    await writeFile(join(temp,ref),bytes);
    return ref;
  }
  const cover = await fixtureMedia(fixturePicture);
  const showcase = await fixtureMedia(legacyPicture);
  const makeRole = (id, name, order, published = true) => ({
    id, name, order, published, species:'樹靈', description:'僅用於瀏覽器驗收。', color:'#ae91c4', version:'1.0.0',
    fileSize:3000, cover, showcase, downloadUrl:'https://drive.google.com/file/d/TEST_ID_ONLY/view'
  });
  const longRole = {...makeRole('test-later','驗收角色乙',2), englishName:'Fixture B',
    rolePosition:'驗收夥伴', personality:'溫柔', description:'第一段介紹。\n\n'+('長篇介紹。'.repeat(290))};
  await patch('characters', data => {data.characters = [
    longRole, makeRole('test-hidden','驗收隱藏角色',1,false), makeRole('test-first','驗收角色甲',0),
    {...makeRole('test-pending','資料待提供角色',3), cover:'', downloadUrl:'', version:'', fileSize:0, species:''}
  ];});
  await patch('changelog', data => {data.releases = [
    {version:'1.0.0',title:'歷史測試',date:'2025-01-01',added:[],improved:[],fixed:['測試'],published:true},
    {version:'2.0.0',title:'最新測試',date:'2026-01-01',added:['測試'],improved:[],fixed:[],published:true}
  ];});
  build(temp);
  await start(temp);
  await page.setViewportSize({width:1440,height:1000});
  await open(page,'mofulink/characters/','角色圖鑑');
  assert.deepEqual(await page.locator('.character-card h2').allTextContents(),['驗收角色甲','驗收角色乙','資料待提供角色']);
  await page.getByRole('searchbox').fill('樹靈');
  assert.equal(await page.locator('.character-card').count(),2);
  await page.getByRole('searchbox').fill('乙');
  assert.equal(await page.locator('.character-card').count(),1);
  await page.getByRole('link',{name:'角色介紹'}).click();
  await page.getByRole('heading',{name:'驗收角色乙'}).waitFor();
  assert.equal(await page.getByRole('link',{name:'下載角色 ZIP'}).getAttribute('href'),'https://drive.google.com/file/d/TEST_ID_ONLY/view');
  await page.getByText('Fixture B',{exact:true}).waitFor();
  await checkRenderedFont('.profile-english');
  await checkRenderedFont('.detail-download .muted');
  await page.getByText('驗收夥伴',{exact:true}).waitFor();
  await page.getByText('溫柔',{exact:true}).waitFor();
  assert.equal(await page.locator('.profile-description').textContent(),longRole.description);
  assert.equal(await page.locator('.zoom-label').count(),0);
  if (cover) {
    const button = page.getByRole('button',{name:/放大.*角色封面/});
    assert.ok((await page.locator('.profile-cover').getAttribute('src')).endsWith(cover));
    await button.click();
    await page.getByRole('dialog').waitFor();
    assert.equal(await page.locator('.full-image').evaluate(node => getComputedStyle(node).objectFit),'contain');
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(),0);
  }
  async function checkAligned() {
    const art = await page.locator('.profile-art').boundingBox();
    const info = await page.locator('.profile-content').boundingBox();
    const button = await page.locator('.profile-download').boundingBox();
    assert.ok(Math.abs(art.width / art.height - .75) < .01);
    assert.ok(Math.abs(art.y-info.y) < 1);
    assert.ok(Math.abs(art.y+art.height-button.y-button.height) < 1);
    return button;
  }
  const longButton = await checkAligned();
  assert.ok(await page.locator('.profile-content').evaluate(node => node.scrollHeight > node.clientHeight));
  await page.screenshot({path:join(images,'10-character-detail-test-data.png'),fullPage:true,animations:'disabled'});
  const firstPath = 'mofulink/characters/test-first/';
  await open(page,firstPath,'驗收角色甲');
  assert.deepEqual(await checkAligned(),longButton);
  await open(page,'mofulink/characters/test-pending/','資料待提供角色');
  assert.ok(await page.locator('.profile-download[aria-disabled=true]').isVisible());
  assert.deepEqual(await checkAligned(),longButton);
  await page.setViewportSize({width:768,height:900});
  await open(page,firstPath,'驗收角色甲');
  await checkAligned();
  await page.setViewportSize({width:390,height:900});
  await open(page,'mofulink/characters/test-later/','驗收角色乙');
  assert.ok(await page.locator('.profile-info').evaluate(node => node.getBoundingClientRect().top >
    document.querySelector('.profile-art').getBoundingClientRect().bottom));
  assert.ok(await page.locator('.profile-content').evaluate(node => node.scrollHeight <= node.clientHeight));
  await page.screenshot({path:join(images,'11-character-detail-mobile-test-data.png'),fullPage:true,animations:'disabled'});
  await page.getByRole('link',{name:'返回角色圖鑑'}).click();
  assert.equal(new URL(page.url()).pathname,prefix+'/mofulink/characters/');
  assert.equal((await page.request.get(base+'mofulink/characters/test-hidden/')).status(),404);
  const publicData = await (await page.request.get(base+'data/characters.json')).json();
  assert.equal(publicData.characters.some(role => role.id === 'test-hidden'),false);
  assert.equal((await page.request.get(base+'mofulink/changelog/')).status(),404);
  await open(page,'download/','官方下載中心');
  const updates = page.locator('.dc-updates');
  assert.equal(await updates.getAttribute('open'),null);
  await updates.locator('summary').first().click();
  assert.match(await updates.locator('.dc-release summary').first().textContent(),/2.0.0 · 最新測試/);
  await updates.getByText(/1.0.0 · 歷史測試/).click();
  assert.equal(await updates.locator('.dc-release[open]').count(),1);
  assert.deepEqual(failures,[]);
  await stop();
  for (const choice of [
    {font:'genjyuu',family:'GenJyuuGothic',weight:700,asset:'GenJyuuGothic-Bold.woff2'},
    {font:'xiaolai',family:'Xiaolai',weight:400,asset:'Xiaolai-Regular.woff2'}
  ]) {
    await patch('site-config', data => {data.appearance={font:choice.font,weight:choice.weight,spacing:4,size:110};});
    build(temp);
    await start(temp);
    const themed = await context.newPage();
    const downloads = [];
    themed.on('request', request => {if (request.resourceType() === 'font') downloads.push(new URL(request.url()).pathname.split('/').at(-1));});
    for (const width of [1440,768,390,320]) {
      await themed.setViewportSize({width,height:900});
      for (const [path,heading] of routes) {
        await themed.goto(base+path);
        await themed.getByRole('heading',{name:heading,exact:true}).waitFor();
        assert.equal(await themed.locator('h1').evaluate(node => getComputedStyle(node).fontFamily.split(',')[0]),choice.family);
        assert.equal(await themed.locator('h1').evaluate(node => getComputedStyle(node).fontWeight),String(choice.weight));
        assert.equal(await themed.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,`${choice.font} ${width} ${path}`);
      }
    }
    assert.deepEqual([...new Set(downloads)],[choice.asset]);
    await themed.close();
    await stop();
  }
  console.log('PASS: website routes, 4 viewport sizes, stable navigation, approved artwork, card alignment, self-hosted font, responsive role profiles, subpath, search, download and zoom, prompts and accordions.');
} finally {
  await browser?.close();
  await stop();
  await rm(temp,{recursive:true,force:true});
}
