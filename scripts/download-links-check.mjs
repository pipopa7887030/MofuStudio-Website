import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const captures = resolve(process.argv[2] ?? 'dist/download-link-screenshots');
const site = await mkdtemp(join(tmpdir(), 'mofu-download-links-'));
const github = (repo, file) => 'https://github.com/pipopa7887030/' + repo + '/releases/download/fixture/' + file;
const drive = id => 'https://drive.google.com/file/d/' + id + '/view';
const backupLabel = '備用下載（Google Drive）';
let server, browser;
try {
  for (const name of ['site','templates','media','data','build.mjs','schema.mjs','share-preview.mjs','preview.mjs','package.json']) {
    await cp(join(root,name),join(site,name),{recursive:true});
  }
  async function fixture(name, edit) {
    const file = join(site, 'data', name + '.json');
    const data = JSON.parse(await readFile(file, 'utf8'));
    const result = edit(data);
    await writeFile(file, JSON.stringify(data));
    return result;
  }
  const roleIDs = await fixture('characters', data => {
    const existing = data.characters.find(role => role.published && role.cover && role.seriesId);
    assert.ok(existing);
    const primary = github('MofuLink-Characters', 'role.zip');
    const backup = drive('fixture_role_drive');
    const cases = [existing.id, 'fixture-primary', 'fixture-drive', 'fixture-none'];
    data.characters = cases.map((id, i) => ({
      ...existing, id, order:i, name:i ? ['','主要下載','舊版 Drive 下載','無下載'][i] : existing.name,
      downloadUrl: [primary, primary, '', ''][i],
      googleDriveUrl: [backup, '', backup, ''][i]
    }));
    return cases;
  });
  await fixture('downloads', data => {
    data.toolkit = {...data.toolkit, version:'1.0', date:'2026-12-08',
      downloadUrl:github('MofuLink-Toolkit','studio.zip'), googleDriveUrl:drive('fixture_studio_drive')};
    data.toolkitHidden = false;
    data.toolkits = [{...data.toolkit, name:'其他工具包驗收', id:'fixture-kit', published:true,
      downloadUrl:github('MofuLink-Toolkit','extra.zip'), googleDriveUrl:drive('fixture_extra_drive')}];
  });
  await fixture('download-center', data => {
    const release = data.products[0].releases[0];
    release.installer.googleDriveUrl = drive('fixture_installer_drive');
    release.portable.googleDriveUrl = drive('fixture_portable_drive');
  });
  execFileSync(process.execPath,['build.mjs'],{cwd:site,stdio:'inherit'});
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe,'listening');
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const base = 'http://127.0.0.1:' + port + '/MofuStudio-Website/';
  server = spawn(process.execPath, ['preview.mjs'], {cwd:site, env:{...process.env, PORT:String(port), BASE_PATH:'/MofuStudio-Website'},
    stdio:['ignore','pipe','inherit']});
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{ throw new Error('Preview exited'); })]);
  await mkdir(captures,{recursive:true});
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE});
  const page = await browser.newPage({viewport:{width:1440,height:960}});
  async function screenshot(name) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({path:join(captures,name+'.png'),animations:'disabled'});
  }
  async function assertBeside(primary, backup) {
    const [button, link] = await Promise.all([primary.boundingBox(), backup.boundingBox()]);
    assert.ok(link.x >= button.x + button.width && link.y >= button.y &&
      link.y + link.height <= button.y + button.height, 'backup link sits beside its primary button');
  }
  for (const [index,id] of roleIDs.entries()) {
    assert.equal((await page.goto(base + 'mofulink/characters/' + id + '/')).status(),200);
    const group = page.locator('.detail-download');
    await group.waitFor();
    const primary = group.getByRole('link',{name:'下載角色 ZIP',exact:true});
    const backup = group.getByRole('link',{name:backupLabel,exact:true});
    assert.equal(await primary.count(),index === 3 ? 0 : 1);
    assert.equal(await backup.count(),index === 0 ? 1 : 0);
    if (index === 3) assert.equal(await group.locator('[aria-disabled=true]').count(),1);
    else assert.equal(await primary.getAttribute('href'),index === 2 ? drive('fixture_role_drive') : github('MofuLink-Characters','role.zip'));
    if (index === 0) {
      assert.equal(await backup.getAttribute('href'),drive('fixture_role_drive'));
      await assertBeside(primary, backup);
      await group.scrollIntoViewIfNeeded();
      await screenshot('01-character-backup');
    }
  }
  await page.goto(base+'mofulink/characters/');
  await page.locator('.character-card').first().waitFor();
  assert.equal(await page.getByRole('link',{name:backupLabel,exact:true}).count(),0);
  await page.goto(base+'mofulink/studio/');
  const studio = page.locator('section').filter({has:page.getByRole('link',{name:'下載工具包',exact:true})});
  await studio.last().waitFor();
  assert.equal(await studio.count(),2);
  assert.equal(await studio.first().getByRole('link',{name:backupLabel,exact:true}).getAttribute('href'),drive('fixture_studio_drive'));
  assert.equal(await studio.last().getByRole('link',{name:backupLabel,exact:true}).getAttribute('href'),drive('fixture_extra_drive'));
  await assertBeside(studio.first().getByRole('link',{name:'下載工具包',exact:true}),studio.first().getByRole('link',{name:backupLabel,exact:true}));
  await studio.first().scrollIntoViewIfNeeded();
  await screenshot('02-toolkit-backup');
  await page.goto(base+'download/');
  const cards = page.locator('.dc-card');
  await cards.last().waitFor();
  assert.doesNotMatch(await page.locator('#products').innerText(), /undefined|null/);
  const link = cards.nth(0);
  const kiki = cards.nth(1);
  const backups = link.locator('.dc-backups');
  const disclosure = backups.getByText(backupLabel,{exact:true});
  const installer = backups.getByRole('link',{name:'安裝版',exact:true});
  const portable = backups.getByRole('link',{name:'免安裝版',exact:true});
  const selectors = ['.dc-logo','h2','.dc-subtitle','.dc-info','.dc-version',':scope > .button','.dc-history','.dc-links'];
  async function assertAligned() {
    for (const selector of selectors) {
      const [left,right] = await Promise.all([link.locator(selector).boundingBox(),kiki.locator(selector).boundingBox()]);
      assert.ok(left && right,selector);
      assert.ok(Math.abs(left.y-right.y) < 1,selector + ' top');
    }
    const [left,right] = await Promise.all([link.boundingBox(),kiki.boundingBox()]);
    assert.ok(Math.abs(left.y-right.y) < 1 && Math.abs(left.height-right.height) < 1,'card edges');
    assert.equal(await kiki.locator('.dc-backups,.dc-portable,a.button').count(),0);
  }
  assert.equal(await installer.isVisible(),false);
  assert.equal(await portable.isVisible(),false);
  await assertAligned();
  await screenshot('03-downloads-collapsed');
  const collapsed = await link.locator('.dc-history').boundingBox();
  await disclosure.click();
  assert.equal(await installer.getAttribute('href'),drive('fixture_installer_drive'));
  assert.equal(await portable.getAttribute('href'),drive('fixture_portable_drive'));
  assert.ok((await link.locator('.dc-history').boundingBox()).y > collapsed.y);
  await assertAligned();
  await screenshot('04-downloads-expanded');
  await disclosure.click();
  assert.equal(await installer.isVisible(),false);
  for (const width of [680,390,320]) {
    await page.setViewportSize({width,height:850});
    await disclosure.click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
    const [first,second] = await Promise.all([link.boundingBox(),kiki.boundingBox()]);
    assert.ok(second.y >= first.y + first.height,'mobile card stacking');
    await disclosure.click();
  }
  console.log('PASS: download links, desktop row alignment, responsive disclosure and preview captures.');
} finally {
  if (browser) await browser.close();
  if (server?.exitCode === null) {
    const exited = once(server,'exit');
    server.kill();
    await exited;
  }
  await rm(site,{recursive:true,force:true});
}
