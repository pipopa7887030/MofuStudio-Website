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
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,path);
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
    ['mofulink/changelog/','版本更新','07-changelog'], ['mofukiki/','MofuKiki','08-mofukiki']
  ];
  for (const [path, heading, file] of routes) {
    await open(page,path,heading);
    await page.screenshot({path:join(images,file+'.png'), fullPage:true, animations:'disabled'});
  }
  await open(page,'','MofuStudio');
  await page.getByRole('link',{name:'探索世界'}).first().click();
  assert.equal(new URL(page.url()).pathname,prefix+'/mofulink/');
  await page.getByRole('link',{name:'MofuStudio'}).first().click();
  await page.getByRole('link',{name:'探索世界'}).last().click();
  await page.getByRole('link',{name:'返回 MofuStudio'}).click();
  assert.equal(page.url(),base);
  await open(page,'mofulink/','MofuLink');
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
  for (const width of [768, 390]) {
    await page.setViewportSize({width,height:900});
    for (const [path,heading] of routes) await open(page,path,heading);
  }
  await open(page,'','MofuStudio');
  await page.screenshot({path:join(images,'09-brand-mobile.png'),fullPage:true,animations:'disabled'});
  await stop();

  for (const name of ['site','templates','media','data','build.mjs','schema.mjs','preview.mjs','package.json']) {
    await cp(join(root,name),join(temp,name),{recursive:true});
  }
  let showcase = '';
  if (fixturePicture) {
    const bytes = await readFile(fixturePicture);
    showcase = 'media/'+createHash('sha256').update(bytes).digest('hex')+'.png';
    await writeFile(join(temp,showcase),bytes);
  }
  const makeRole = (id, name, order, published = true) => ({
    id, name, order, published, species:'樹靈', description:'僅用於瀏覽器驗收。', color:'#ae91c4', version:'1.0.0',
    fileSize:3000, cover:'', showcase, downloadUrl:'https://drive.google.com/file/d/TEST_ID_ONLY/view'
  });
  await patch('characters', data => {data.characters = [
    makeRole('test-later','驗收角色乙',2), makeRole('test-hidden','驗收隱藏角色',1,false), makeRole('test-first','驗收角色甲',0)
  ];});
  await patch('changelog', data => {data.releases = [
    {version:'1.0.0',title:'歷史測試',date:'2025-01-01',added:[],improved:[],fixed:['測試'],published:true},
    {version:'2.0.0',title:'最新測試',date:'2026-01-01',added:['測試'],improved:[],fixed:[],published:true}
  ];});
  build(temp);
  await start(temp);
  await page.setViewportSize({width:1440,height:1000});
  await open(page,'mofulink/characters/','角色圖鑑');
  assert.deepEqual(await page.locator('.character-card h2').allTextContents(),['驗收角色甲','驗收角色乙']);
  await page.getByRole('searchbox').fill('樹靈');
  assert.equal(await page.locator('.character-card').count(),2);
  await page.getByRole('searchbox').fill('乙');
  assert.equal(await page.locator('.character-card').count(),1);
  await page.getByRole('link',{name:'角色介紹'}).click();
  await page.getByRole('heading',{name:'驗收角色乙'}).waitFor();
  assert.equal(await page.getByRole('link',{name:'下載角色 ZIP'}).getAttribute('href'),'https://drive.google.com/file/d/TEST_ID_ONLY/view');
  if (showcase) {
    const button = page.getByRole('button',{name:/放大鑑賞/});
    await button.click();
    await page.getByRole('dialog').waitFor();
    assert.equal(await page.locator('.full-image').evaluate(node => getComputedStyle(node).objectFit),'contain');
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(),0);
  }
  await page.screenshot({path:join(images,'10-character-detail-test-data.png'),fullPage:true,animations:'disabled'});
  await page.getByRole('link',{name:'返回角色圖鑑'}).click();
  assert.equal(new URL(page.url()).pathname,prefix+'/mofulink/characters/');
  assert.equal((await page.request.get(base+'mofulink/characters/test-hidden/')).status(),404);
  const publicData = await (await page.request.get(base+'data/characters.json')).json();
  assert.equal(publicData.characters.some(role => role.id === 'test-hidden'),false);
  await open(page,'mofulink/changelog/','版本更新');
  assert.equal(await page.locator('details[open] summary strong').textContent(),'2.0.0 · 最新測試');
  await page.getByText('1.0.0 · 歷史測試').click();
  assert.equal(await page.locator('details[open]').count(),2);
  assert.deepEqual(failures,[]);
  console.log('PASS: all website routes, 3 viewport sizes, subpath, navigation, search, visibility, download destination, image dialog, prompts, clipboard, ChatGPT destination and accordions.');
} finally {
  await browser?.close();
  await stop();
  await rm(temp,{recursive:true,force:true});
}
