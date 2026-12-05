import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateData } from '../schema.mjs';
import { MODES, makePrompt } from '../site/assets/prompt.js';

function fixture() {
  const names = {config:'site-config',characters:'characters',changelog:'changelog',downloads:'downloads',guide:'guide'};
  return Object.fromEntries(Object.entries(names).map(([key, name]) =>
    [key, JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'))]));
}
const role = {
  id:'test-role', name:'驗收角色', species:'', description:'', color:'#ba98dd', version:'1.0.0',
  fileSize:3000, downloadUrl:'https://drive.google.com/file/d/TEST_NAME/view', cover:'', showcase:'', order:0, published:true
};
test('published role, default site and toolkit specifications', () => {
  const data = fixture();
  data.characters.characters = [role];
  assert.doesNotThrow(() => validateData(data));
});
test('rejects duplicate IDs, future schemas and additional private fields', () => {
  for (const update of [
    data => { data.characters.characters = [role, role]; },
    data => { data.guide.schemaVersion = 2; },
    data => { data.config.privateDownload = ''; },
    data => { data.downloads.toolkit.description = '連結 https://drive.google.com/file/d/REDACTED/view'; }
  ]) {
    const data = fixture();
    update(data);
    assert.throws(() => validateData(data));
  }
});
test('rejects a Drive folder or a published role with unavailable metadata', () => {
  for (const update of [
    {downloadUrl:'https://drive.google.com/drive/folders/folder-id'},
    {fileSize:0}, {version:''}, {id:'../escape'}, {cover:'media/../secret.png'}
  ]) {
    const data = fixture();
    data.characters.characters = [{...role, ...update}];
    assert.throws(() => validateData(data));
  }
});
test('v1 role details accept legacy data and missing public downloads', () => {
  const data = fixture();
  const { showcase, ...withoutPoster } = role;
  data.characters.characters = [
    {...role, showcase:'media/' + 'd'.repeat(64) + '.png'},
    {...withoutPoster, id:'phase-two-role', englishName:'Example', rolePosition:'夥伴', personality:'溫柔',
      downloadUrl:'', version:'', fileSize:0}
  ];
  assert.ok([...validateData(data)].some(ref => ref.endsWith('d'.repeat(64) + '.png')));
  data.characters.characters[1].englishName = 2;
  assert.throws(() => validateData(data), /englishName/);
});
test('all GPT modes support blank optional fields and request output validation', () => {
  for (const [mode, [label]] of Object.entries(MODES)) {
    const prompt = makePrompt(mode);
    assert.ok(prompt.includes(label));
    assert.match(prompt, /Character Studio/);
    assert.match(prompt, /保留原角色 ID/);
    assert.match(prompt, /角色 ZIP/);
    assert.match(prompt, /輸出前依工具包驗證/);
    assert.doesNotMatch(prompt, /undefined/);
  }
  assert.match(makePrompt('dialogue', {name:'  阿星  '}), /角色名稱：阿星/);
});

test('appearance accepts the built-in families and their native weights', () => {
  const data = fixture();
  for (const [font, weight] of [['jason',0],['genjyuu',700],['xiaolai',400]]) {
    data.config.appearance = {font,weight,spacing:4,size:110};
    assert.doesNotThrow(() => validateData(data));
  }
  for (const overrides of [{font:'https://example.invalid/font.woff2'},{weight:700},{spacing:5},{size:200},{unexpected:true}]) {
    data.config.appearance = {font:'xiaolai',weight:400,spacing:0,size:100,...overrides};
    assert.throws(() => validateData(data),/網站外觀/);
  }
});
