import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateAppearance } from './site/assets/appearance.js';

// public-webp-media
export const mediaPattern = /^media\/([a-f0-9]{64})\.(png|jpg|gif|webp)$/;
export const idPattern = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const versionPattern = /^[a-z0-9][a-z0-9._+-]{0,63}$/i;

function fail(path, message) { throw new Error(`${path}: ${message}`); }
function object(value, path, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, '需要 JSON 物件');
  for (const key of Object.keys(value)) if (!fields.includes(key)) fail(path, `不明欄位 ${key}`);
}
function string(value, path, max = 300, required = false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail(path, '文字欄位無效');
  if (/(?:https?:\/\/|-----BEGIN .*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_)[\w]{16,})/i.test(value)) fail(path, '文字欄位不可含 URL 或憑證');
}
function array(value, path) {
  if (!Array.isArray(value)) fail(path, '需要陣列');
  return value;
}
function date(value, path, required = false) {
  if (!value && !required && value === '') return;
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) fail(path, '需要 YYYY-MM-DD');
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(+parsed) || parsed.toISOString().slice(0, 10) !== value) fail(path, '日期無效');
}
function version(value, path, required = false) {
  if (!value && !required && value === '') return;
  if (typeof value !== 'string' || !versionPattern.test(value)) fail(path, '版本格式無效');
}
function https(value, path) {
  if (value === '') return null;
  let parsed;
  try { if (typeof value === 'string' && value.length <= 2048 && value.trim() === value) parsed = new URL(value); } catch {}
  if (!parsed || parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) fail(path, '需要公開 HTTPS 連結');
  return parsed;
}
function drive(value, path, required = false) {
  const parsed = https(value, path);
  if (!parsed && !required) return;
  const isFile = /^\/file\/d\/[\w-]+(?:\/view|\/preview)?\/?$/.test(parsed?.pathname);
  const isDirect = ['/open', '/uc'].includes(parsed?.pathname) && /^[\w-]+$/.test(parsed.searchParams.get('id') ?? '');
  if (parsed?.hostname !== 'drive.google.com' || (!isFile && !isDirect)) fail(path, '需要 Google Drive 個別檔案分享連結');
}
function media(value, path, refs) {
  if (value === '') return;
  if (typeof value !== 'string' || !mediaPattern.test(value)) fail(path, '圖片路徑無效');
  refs.add(value);
}
function publication(value, path) { if (typeof value !== 'boolean') fail(path, '需要布林值'); }
function root(value, name, key) {
  object(value, name, ['schemaVersion', ...key]);
  if (value.schemaVersion !== 1) fail(name, '不支援的資料版本');
}

export function validateData({ config, characters, changelog, downloads, guide, ai }) {
  const refs = new Set();
  const logoFields = ['studioLogo','linkLogo','kikiLogo','linkHero'];
  root(config, 'site-config', ['siteUrl', 'discordUrl', 'appearance', ...logoFields]);
  validateAppearance(config.appearance);
  const site = https(config.siteUrl, 'siteUrl');
  if (site?.search || site?.hash) fail('siteUrl', '網站網址不可含查詢參數或錨點');
  const discord = https(config.discordUrl, 'discordUrl');
  if (discord && !(discord.hostname === 'discord.gg' && /^\/[\w-]+\/?$/.test(discord.pathname) ||
      ['discord.com','www.discord.com'].includes(discord.hostname) && /^\/invite\/[\w-]+\/?$/.test(discord.pathname))) fail('discordUrl', '需要 Discord 邀請連結');
  for (const key of logoFields) media(config[key], key, refs);
  root(characters, 'characters', ['characters']);
  const ids = new Set();
  for (const [index, role] of array(characters.characters, 'characters').entries()) {
    const name = `characters[${index}]`;
    object(role, name, ['id','name','englishName','species','rolePosition','personality','description','color','version','fileSize','downloadUrl','cover','showcase','order','published']);
    if (typeof role.id !== 'string' || !idPattern.test(role.id) || ids.has(role.id)) fail(name, '角色 ID 無效或重複');
    ids.add(role.id);
    string(role.name, name + '.name', 120, true);
    string(role.species, name + '.species', 120);
    string(role.englishName ?? '', name + '.englishName', 120);
    string(role.rolePosition ?? '', name + '.rolePosition', 120);
    string(role.personality ?? '', name + '.personality', 400);
    string(role.description, name + '.description', 2000);
    if (typeof role.color !== 'string' || !/^#[\da-f]{6}$/i.test(role.color)) fail(name, '需要六位十六進位主題色');
    // role-download-metadata-optional
    version(role.version, name + '.version');
    if (!Number.isSafeInteger(role.fileSize) || role.fileSize < 0) fail(name, '檔案大小無效');
    if (!Number.isSafeInteger(role.order) || role.order < 0) fail(name, '排序無效');
    publication(role.published, name + '.published');
    drive(role.downloadUrl, name + '.downloadUrl');
    media(role.cover, name + '.cover', refs);
    media(role.showcase ?? '', name + '.showcase', refs);
  }
  root(changelog, 'changelog', ['releases']);
  const versions = new Set();
  for (const [index, release] of array(changelog.releases, 'releases').entries()) {
    const name = `releases[${index}]`;
    object(release, name, ['version','date','title','added','improved','fixed','published']);
    version(release.version, name, true);
    const key = release.version.toLowerCase();
    if (versions.has(key)) fail(name, '版本重複');
    versions.add(key);
    date(release.date, name, true);
    string(release.title, name, 140, true);
    publication(release.published, name);
    for (const group of ['added','improved','fixed']) for (const item of array(release[group], name + '.' + group)) string(item, name, 1000, true);
  }
  root(downloads, 'downloads', ['toolkit']);
  object(downloads.toolkit, 'toolkit', ['name','version','date','description','downloadUrl']);
  const kit = downloads.toolkit;
  string(kit.name, 'toolkit.name', 120, true);
  version(kit.version, 'toolkit.version', !!kit.downloadUrl);
  date(kit.date, 'toolkit.date', !!kit.downloadUrl);
  string(kit.description, 'toolkit.description', 2000);
  drive(kit.downloadUrl, 'toolkit.downloadUrl');
  root(guide, 'guide', ['sections']);
  for (const section of array(guide.sections, 'sections')) {
    object(section, 'guide.section', ['title', 'paragraphs']);
    string(section.title, 'guide.title', 120, true);
    for (const paragraph of array(section.paragraphs, 'paragraphs')) string(paragraph, 'guide.paragraph', 2000, true);
  }
  if (ai !== undefined) validateAI(ai, refs);
  return refs;
}

// public-ai-features
// public-ai-category
function validateAI(ai, refs) {
  root(ai, 'ai-features', ['category','features']);
  const category = ai.category;
  object(category, 'ai-features.category', ['name','icon','summary','highlights','exploreLabel']);
  string(category.name, 'ai-features.category.name', 120, true);
  string(category.summary, 'ai-features.category.summary', 300, true);
  string(category.exploreLabel, 'ai-features.category.exploreLabel', 120, true);
  media(category.icon, 'ai-features.category.icon', refs);
  for (const point of array(category.highlights, 'ai-features.category.highlights')) {
    string(point, 'ai-features.category.highlights', 300, true);
  }
  const ids = new Set();
  for (const [index, feature] of array(ai.features, 'ai-features.features').entries()) {
    const name = `ai-features[${index}]`;
    object(feature, name, ['id','name','summary','description','icon','order','published','draft']);
    if (typeof feature.id !== 'string' || !idPattern.test(feature.id) || ids.has(feature.id)) fail(name, '功能 ID 無效或重複');
    ids.add(feature.id);
    publication(feature.published, name);
    if (feature.draft !== undefined) publication(feature.draft, name + '.draft');
    if (!Number.isSafeInteger(feature.order) || feature.order < 0) fail(name, '排序無效');
    if (feature.published && !feature.draft) {
      string(feature.name, name + '.name', 120, true);
      string(feature.summary, name + '.summary', 300, true);
      string(feature.description, name + '.description', 8000, true);
      media(feature.icon, name + '.icon', refs);
    }
  }
}

export async function readMedia(project, ref) {
  const bytes = await readFile(join(project, ref));
  const match = mediaPattern.exec(ref);
  if (!match || bytes.length > 48 * 1024 * 1024 || createHash('sha256').update(bytes).digest('hex') !== match[1]) fail(ref, '圖片雜湊或大小無效');
  const signatures = {
    png: [Buffer.from([137,80,78,71,13,10,26,10])],
    jpg: [Buffer.from([255,216,255])],
    gif: [Buffer.from('GIF87a'), Buffer.from('GIF89a')],
    webp: [Buffer.from('RIFF')]
  };
  if (!signatures[match[2]].some(signature => bytes.subarray(0, signature.length).equals(signature))) fail(ref, '圖片格式無效');
  if (match[2] === 'webp' && bytes.toString('ascii', 8, 12) !== 'WEBP') fail(ref, '圖片格式無效');
  return bytes;
}
