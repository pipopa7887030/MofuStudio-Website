import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publicDownloadCenter, publicExperience, publicGuide, readMedia, validateData } from '../schema.mjs';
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
test('release links point to assets in the corresponding public repository', () => {
  const data = fixture();
  const endpoint = 'https://github.com/pipopa7887030/';
  data.characters.characters = [{...role, downloadUrl:endpoint + 'MofuLink-Characters/releases/download/test-v1/role.zip'}];
  data.downloads.toolkit = {...data.downloads.toolkit, downloadUrl:endpoint + 'MofuLink-Toolkit/releases/download/1.1/tools.zip'};
  data.downloads.toolkits = [{...data.downloads.toolkit, id:'extra-kit', published:true}];
  assert.doesNotThrow(() => validateData(data));
  data.characters.characters[0].downloadUrl = endpoint + 'MofuLink-Characters/releases/tag/test-v1';
  assert.throws(() => validateData(data), /直接下載/);
  data.characters.characters[0].downloadUrl = endpoint + 'MofuLink-Toolkit/releases/download/test-v1/role.zip';
  assert.throws(() => validateData(data), /指定儲存庫/);
});
test('optional Drive fallback is independent of GitHub, including per-version and private assets', () => {
  const data = fixture();
  const drive = 'https://drive.google.com/file/d/fallback_asset/view';
  data.characters.characters = [{...role, downloadUrl:'', googleDriveUrl:drive}];
  data.downloads.toolkit = {...data.downloads.toolkit, version:'1.0', date:'2026-12-10', googleDriveUrl:drive};
  data.center = JSON.parse(readFileSync(new URL('../data/download-center.json', import.meta.url), 'utf8'));
  const version = data.center.products[0].releases[0];
  version.installer.googleDriveUrl = drive;
  version.portable = {...version.portable, url:'', googleDriveUrl:drive, published:false};
  assert.doesNotThrow(() => validateData(data));
  const result = publicDownloadCenter(data.center).products[0].releases[0];
  assert.equal(result.installer.googleDriveUrl, drive);
  assert.equal(result.portable, null);
  data.characters.characters[0].googleDriveUrl = 'https://drive.google.com/drive/folders/invalid';
  assert.throws(() => validateData(data), /Drive/);
  data.characters.characters[0].googleDriveUrl = drive;
  version.installer.url = '';
  assert.doesNotThrow(() => validateData(data));
  version.installer.googleDriveUrl = '';
  assert.throws(() => validateData(data), /下載網址須為 HTTPS/);
});
test('public AI records validate their text and icon; private drafts do not expose icon refs', () => {
  const data = fixture();
  const seed = JSON.parse(readFileSync(new URL('../data/ai-features.json', import.meta.url), 'utf8'));
  const icon = 'media/' + 'e'.repeat(64) + '.png';
  const draft = {id:'pending', name:'', summary:'', description:'', icon, order:1, published:false};
  data.ai = {...seed, features:[...seed.features,draft]};
  assert.equal(validateData(data).has(icon), false);
  draft.published = true;
  assert.throws(() => validateData(data), /ai-features.*name/);
  draft.draft = true;
  assert.equal(validateData(data).has(icon), false);
  Object.assign(draft,{name:'第二項驗收功能',summary:'簡介',description:'說明'});
  draft.draft = false;
  assert.ok(validateData(data).has(icon));
  draft.overviewHighlights = [''];
  assert.throws(() => validateData(data), /overviewHighlights/);
  draft.overviewHighlights = ['簡短功能特色'];
  assert.ok(validateData(data).has(icon));
  data.ai.category = {...seed.category, icon, highlights:['第一項', '第二項']};
  assert.ok(validateData(data).has(icon));
  assert.throws(() => validateData({...data, ai:{...data.ai, category:{...data.ai.category, highlights:['']}}}), /highlights/);
  draft.id = seed.features[0].id;
  assert.throws(() => validateData(data), /重複/);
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

test('download center preserves commissioned links and filters drafts and private assets', () => {
  const data = fixture();
  const center = JSON.parse(readFileSync(new URL('../data/download-center.json', import.meta.url), 'utf8'));
  data.config.linkLogo = 'media/' + 'a'.repeat(64) + '.png';
  data.config.kikiLogo = 'media/' + 'b'.repeat(64) + '.png';
  const first = center.products[0];
  const original = structuredClone(first.releases[0]);
  first.releases.push({
    id:'example-draft', version:'', date:'', published:false,
    installer:{url:'https://example.invalid/draft.zip',published:false,size:''},portable:null
  });
  first.releases[0].portable.published = false;
  data.center = center;
  validateData(data);
  const projected = publicDownloadCenter(center);
  assert.deepEqual(projected.products[0].releases[0].installer,original.installer);
  assert.equal(projected.products[0].releases[0].portable,null);
  assert.equal(projected.products[0].releases.length,1);
  first.latestReleaseId = 'example-draft';
  assert.throws(()=>validateData(data),/最新版本/);
  first.latestReleaseId = original.id;
  first.releases[0].installer.url = 'https://drive.google.com/drive/folders/example';
  assert.throws(()=>validateData(data),/Google Drive/);
});

test('experience independently hides private rows, assets and sections', () => {
  const experience = JSON.parse(readFileSync(new URL('../data/experience.json', import.meta.url), 'utf8'));
  const privateImage = 'media/' + 'a'.repeat(64) + '.png';
  const draft = {id:'draft',title:'',description:'',enabled:false,order:0,image:privateImage};
  const publicCount = experience.windows.length;
  experience.windows.unshift(draft);
  const files = {...fixture(), experience};
  assert.ok(validateData(files).has(privateImage));
  const publicData = publicExperience(experience);
  assert.equal(publicData.windows.length, publicCount);
  assert.equal(experience.windows.length, publicCount + 1);
  assert.ok(!validateData({...files, experience:publicData}).has(privateImage));
  assert.ok(publicExperience({...experience, enabled:false}).faq.enabled);
  assert.equal(publicExperience({...experience, enabled:false}).pet.normal, '');
  assert.throws(() => validateData({...files,experience:{...experience,windows:[draft,draft]}}), /ID/);
});

test('guide hides entire private categories and individual unpublished lessons with their media', () => {
  const hidden = {id:'offline', title:'內部', published:false, images:[{image:'media/'+ 'c'.repeat(64) +'.png',caption:''}]};
  const shown = {id:'visible', title:'公開', steps:['開啟設定']};
  const guide = {schemaVersion:1, sections:[
    {id:'help',title:'使用指南',topics:[hidden,shown]},
    {id:'internal',title:'內部說明',published:false,topics:[shown]}
  ]};
  assert.ok(validateData({...fixture(), guide}).has(hidden.images[0].image));
  const result = publicGuide(guide);
  assert.deepEqual(result.sections.map(row=>row.id), ['help']);
  assert.deepEqual(result.sections[0].topics.map(row=>row.id), ['visible']);
  assert.ok(!validateData({...fixture(), guide:result}).has(hidden.images[0].image));
});

test('share settings remain independent and cover references must be local public PNG or JPEG assets', () => {
  const data = fixture();
  data.center = {schemaVersion:1, products:[]};
  const cover = 'media/' + 'd'.repeat(64) + '.png';
  const shared = {title:'官方網站', description:'分享介紹', brand:'MofuStudio', color:'#f8edf5', cover, width:1200, height:630};
  data.config.sharePreview = shared;
  data.center.sharePreview = {...shared, title:'獨立下載中心', cover:'', width:0, height:0};
  assert.ok(validateData(data).has(cover));
  assert.equal(publicDownloadCenter(data.center).sharePreview.title, '獨立下載中心');
  data.config.sharePreview = {...shared, cover:'https://drive.google.com/file/d/EXAMPLE/view'};
  assert.throws(() => validateData(data), /圖片路徑無效/);
  data.config.sharePreview = {...shared, width:0};
  assert.throws(() => validateData(data), /尺寸/);
});

test('custom site icons and optional character galleries include their managed images', () => {
  const data = fixture();
  const favicon = 'media/' + 'f'.repeat(64) + '.png';
  data.config.sharePreview = {title:'官網', description:'分享', brand:'MofuStudio', color:'#123456', cover:'', width:0, height:0, favicon};
  const image = 'media/' + 'a'.repeat(64) + '.jpg';
  data.characters.characters = [{...role, images:[{image, caption:'追加展示'}]}];
  const refs = validateData(data);
  assert.ok(refs.has(favicon));
  assert.ok(refs.has(image));
  data.config.sharePreview.favicon = 'https://example.invalid/private.png';
  assert.throws(() => validateData(data), /圖片路徑/);
});

test('optional MofuKiki showcase does not depend on MofuLink visibility', () => {
  const data = fixture();
  const value = JSON.parse(readFileSync(new URL('../data/experience.json', import.meta.url),'utf8'));
  const image = 'media/' + 'b'.repeat(64) + '.png';
  value.enabled = false;
  value.kikiWindows = [
    {id:'draft',title:'',description:'',image:'',order:0,enabled:false},
    {id:'kiki',title:'展示',description:'照片說明',image,order:1,enabled:true}
  ];
  data.experience = value;
  assert.ok(validateData(data).has(image));
  const projected = publicExperience(value);
  assert.deepEqual(projected.windows, []);
  assert.deepEqual(projected.kikiWindows.map(item=>item.id), ['kiki']);
});

test('character series accept legacy data and validate referenced IDs', () => {
  const data = fixture();
  data.characters.characters = [role];
  delete data.characters.series;
  assert.doesNotThrow(() => validateData(data));
  const classification = {id:'third-series', name:'驗收系列', englishName:'Test series', order:2, published:true};
  data.characters.series = [classification];
  data.characters.characters = [{...role, seriesId:classification.id}];
  assert.doesNotThrow(() => validateData(data));
  data.characters.series.push({...classification, name:'重複 ID'});
  assert.throws(() => validateData(data), /系列 ID 無效或重複/);
  data.characters.series = [];
  assert.throws(() => validateData(data), /角色所屬系列不存在/);
});
