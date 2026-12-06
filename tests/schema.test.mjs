import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readMedia, validateData } from '../schema.mjs';
import { DIALOGUE_MODES, MODES, makePrompt } from '../site/assets/prompt.js';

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
test('rejects a Drive folder or a published role with invalid metadata', () => {
  for (const update of [
    {downloadUrl:'https://drive.google.com/drive/folders/folder-id'},
    {fileSize:-1}, {version:'invalid version'}, {id:'../escape'}, {cover:'media/../secret.png'}
  ]) {
    const data = fixture();
    data.characters.characters = [{...role, ...update}];
    assert.throws(() => validateData(data));
  }
});
test('public landscape WebP cover and optional download metadata preserve the original bytes', async t => {
  const data = fixture();
  const bytes = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvC8AAEAdQuQK3vpGBiOh/AAA=', 'base64');
  const ref = `media/${createHash('sha256').update(bytes).digest('hex')}.webp`;
  data.characters.characters = [{...role, version:'', fileSize:0, cover:ref}];
  assert.ok(validateData(data).has(ref));
  const project = await mkdtemp(join(tmpdir(), 'mofu-webp-'));
  t.after(() => rm(project, {recursive:true, force:true}));
  await mkdir(join(project, 'media'));
  await writeFile(join(project, ref), bytes);
  assert.deepEqual(await readMedia(project, ref), bytes);
  const fake = Buffer.from('RIFF0000WAVE');
  const fakeRef = `media/${createHash('sha256').update(fake).digest('hex')}.webp`;
  await writeFile(join(project, fakeRef), fake);
  await assert.rejects(readMedia(project, fakeRef), /圖片格式無效/);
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
test('GPT prompts keep four modes and use only three dialogue submodes', () => {
  assert.deepEqual(Object.keys(MODES), ['full','assets','dialogue','update']);
  assert.deepEqual(Object.keys(DIALOGUE_MODES), ['full','fill','targeted']);
  for (const [mode,[label]] of Object.entries(MODES)) {
    const prompt = makePrompt(mode, {}, 'fill');
    assert.ok(prompt.includes(label));
    assert.match(prompt, /全新對話/);
    assert.match(prompt, /Character Studio/);
    assert.match(prompt, /DIALOGUE_WRITING\.md/);
    assert.match(prompt, /保留原角色 ID/);
    assert.match(prompt, /輸出前依工具包驗證/);
    assert.doesNotMatch(prompt, /undefined/);
    if (mode !== 'dialogue') assert.doesNotMatch(prompt, /缺少及不足台詞補齊/);
  }
  assert.match(makePrompt('full'), /可匯入角色 ZIP/);
  assert.match(makePrompt('assets'), /只有我要求封裝時/);
  assert.match(makePrompt('update'), /同 ID 更新包/);
  for (const [mode,[label]] of Object.entries(DIALOGUE_MODES)) {
    const prompt = makePrompt('dialogue', {name:'  阿星  '}, mode);
    assert.ok(prompt.includes(label));
    assert.match(prompt, /角色名稱：阿星/);
    assert.match(prompt, /單獨驗證 dialogues\.json/);
    assert.match(prompt, /只有我另要求封裝/);
  }
  assert.match(makePrompt('dialogue', {}, 'fill'), /目前生效的台詞快照/);
  assert.match(makePrompt('dialogue', {}, 'fill'), /每個變更事件須帶齊原有效台詞及追加句/);
  assert.match(makePrompt('dialogue', {}, 'targeted'), /省略未指定事件與欄位/);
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
