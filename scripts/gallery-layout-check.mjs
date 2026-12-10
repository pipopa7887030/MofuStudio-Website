import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const site = await mkdtemp(join(tmpdir(),'mofu-site-test-'));
const captures = resolve(process.argv[2] ?? 'dist/gallery-screenshots');
const sample = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvC8AAEAdQuQK3vpGBiOh/AAA=', 'base64');
const logo = 'media/7bc9ff9707472d9ea0af895adfe6aff25edec08e8689b0e83f46ce735c6c691a.png';
const landscape = 'media/' + createHash('sha256').update(sample).digest('hex') + '.webp';
const text = '驗收角色';
let app,browser;
try {
  await cp(process.cwd(),site,{recursive:true,filter:source=>!['.git','dist','node_modules'].includes(source.split('/').at(-1))});
  await writeFile(join(site,landscape),sample);
  const roles=Array.from({length:30},(_,i)=>({
    id:'fixture-'+i,
    name:i===1?'文字很長的角色'.repeat(12):text+(i+1), englishName:'Fixture '+String(i).padStart(2,'0'),
    species:i===1?'種族很長'.repeat(20):i===2?'':'樣本種族',
    description:'角色詳細頁保留原有顯示。', color:'#9c85b1', version:'', fileSize:0,
    downloadUrl:i%2?'':'https://drive.google.com/file/d/FIXTURE_ONLY/view',
    cover:[landscape,logo,''][i%3], order:i, published:true
  }));
  await writeFile(join(site,'data/characters.json'),JSON.stringify({schemaVersion:1,characters:roles}));
  execFileSync('npm',['run','build'],{cwd:site,stdio:'inherit'});
  assert.deepEqual(await readFile(join(site,'dist',landscape)),sample);
  const probe=createServer();
  probe.listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  app=spawn(process.execPath,['preview.mjs'],{cwd:site,env:{...process.env,BASE_PATH:'MofuStudio-Website',PORT:String(port)},stdio:['ignore','pipe','inherit']});
  await once(app.stdout,'data');
  const root='http://127.0.0.1:'+port+'/MofuStudio-Website/';
  const coverResponse=await fetch(root+landscape);
  assert.equal(coverResponse.headers.get('content-type'),'image/webp');
  await mkdir(captures,{recursive:true});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE, channel:process.env.MOFU_BROWSER_CHANNEL});
  const page=await browser.newPage();
  page.setDefaultTimeout(15000);
  let visibleRoles = roles;
  await page.route(url=>url.pathname.endsWith('/data/characters.json'), route => route.fulfill({json:{schemaVersion:1, characters:visibleRoles}}));
  for(const [width,height,columns] of [[1440,1050,4],[1024,960,4],[820,1024,3],[650,960,2],[480,900,2],[390,844,1]]){
    await page.setViewportSize({width,height});
    let reference;
    for (const count of [1,4,7,9,20,30]) {
      visibleRoles = roles.slice(0,count);
      await page.goto(root+'mofulink/characters/');
      await page.locator('html.site-font-ready').waitFor();
      await page.locator('.character-card').nth(count-1).waitFor();
      assert.equal(await page.locator('.character-card').count(),count);
      assert.equal(await page.locator('.character-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),columns);
      const boxes=await page.locator('.character-card').evaluateAll(cards=>cards.map(card=>{
        const box=el=>el.getBoundingClientRect().toJSON();
        const cover=card.querySelector('.character-cover');
        return {
          card:box(card),cover:box(cover),name:box(card.querySelector('h2')),
          species:box(card.querySelector('.card-body p')),fit:getComputedStyle(cover).objectFit,
          buttons:Array.from(card.querySelectorAll('.actions .button'),box)
        };
      }));
      const near=(a,b)=>assert.ok(Math.abs(a-b)<1,JSON.stringify({width,count,a,b}));
      reference ??= boxes[0].card;
      assert.ok(reference.width <= 288.01);
      if (width === 1440 || width === 390) near(reference.width,288);
      for(const [index,box] of boxes.entries()){
        near(box.card.width,reference.width);
        near(box.card.height,reference.height);
        near(box.card.x,reference.x + (index % columns) * (reference.width+12));
        near(box.card.y,reference.y + Math.floor(index / columns) * (reference.height+12));
        near(box.cover.height,box.cover.width*4/3);
        assert.ok(box.cover.x-box.card.x>=8 && box.cover.y-box.card.y>=8);
        assert.equal(box.fit,'contain');
        near(box.name.y-box.card.y,boxes[0].name.y-boxes[0].card.y);
        near(box.species.y-box.card.y,boxes[0].species.y-boxes[0].card.y);
        near(box.species.top-box.name.bottom,5);
        near(box.buttons[0].width,box.buttons[1].width);
        near(box.buttons[0].height,box.buttons[1].height);
        near(box.buttons[0].top,box.buttons[1].top);
        near(box.buttons[1].left-box.buttons[0].right,8);
        near(box.buttons[0].top-box.species.bottom,5);
        near(box.buttons[0].top-box.card.top,boxes[0].buttons[0].top-boxes[0].card.top);
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.equal(await page.locator('.character-grid').evaluate(el=>getComputedStyle(el).overflowY),'visible');
      if (count === 30) {
        await page.evaluate(()=>window.scrollTo(0,document.scrollingElement.scrollHeight));
        assert.ok(await page.evaluate(()=>window.scrollY>0));
        await page.evaluate(()=>window.scrollTo(0,0));
      }
      assert.deepEqual(await page.locator('.character-card img').first().evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight];}),[12,4]);
      assert.equal(await page.getByRole('link',{name:'下載角色',exact:true}).first().getAttribute('href'),'https://drive.google.com/file/d/FIXTURE_ONLY/view');
      if ([1440,820,390].includes(width) || count===30) {
        await page.screenshot({path:join(captures,`gallery-${width}-${count}.png`),fullPage:width===1440||count===7});
      }
    }
    await page.getByRole('searchbox').fill('Fixture 01');
    assert.equal(await page.locator('.character-card').count(),1);
    await page.getByRole('link',{name:'角色介紹'}).click();
    await page.getByRole('heading',{name:roles[1].name,exact:true}).waitFor();
    assert.ok(page.url().endsWith('/mofulink/characters/fixture-1/'));
  }
  await page.goto(root+'mofulink/studio/');
  await page.getByRole('heading',{name:'角色創作工坊',exact:true}).waitFor();
  console.log('PASS: six character counts across six widths, 4/3/2/1 columns, equal non-growing cards, aligned incomplete rows, page scroll and original cover ratios.');
} finally {
  await browser?.close();
  if(app?.exitCode===null){const ended=once(app,'exit');app.kill();await ended;}
  await rm(site,{recursive:true,force:true});
}
