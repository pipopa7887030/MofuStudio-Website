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
  try { if (typeof value === 'string' && value.startsWith('https://') && value.length <= 2048 && !/[\\\s]/.test(value) && value.trim() === value) parsed = new URL(value); } catch {}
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
// public-release-downloads
// public-dual-download-links
function optionalDrive(value, path) {
  if (value !== undefined) drive(value, path);
}
function downloadURL(value, path, repository) {
  const url = https(value, path);
  if (!url) return;
  if (url.hostname === 'drive.google.com') return drive(value, path, true);
  if (url.hostname === 'github.com') {
    const parts = url.pathname.split('/');
    const match = parts.length === 7 && parts[1] === 'pipopa7887030' && parts[2] === repository &&
      parts[3] === 'releases' && parts[4] === 'download';
    let asset = false;
    try {
      asset = parts.slice(5).every(part => /^[^/\\\u0000-\u001f\u007f]+$/.test(decodeURIComponent(part)));
    } catch {}
    if (!match || !asset || url.search || url.hash) fail(path, '需要指定儲存庫的 GitHub Releases 直接下載連結');
  }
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

// public-brand-icons
// public-share-preview
function validateSharePreview(value, path, refs) {
  if (value === undefined) return;
  object(value, path, ['title','description','brand','color','cover','width','height','favicon']);
  string(value.title, path + '.title', 160, true);
  string(value.description, path + '.description', 500, true);
  string(value.brand, path + '.brand', 120, true);
  if (typeof value.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.color)) fail(path, '需要六位 HEX 色碼');
  media(value.cover, path + '.cover', refs);
  media(value.favicon ?? '', path + '.favicon', refs);
  if (value.cover ? !/\.(png|jpg)$/.test(value.cover) ||
      ![value.width,value.height].every(size => Number.isInteger(size) && size > 0 && size <= 8192)
      : value.width !== 0 || value.height !== 0) fail(path, '分享封面格式或尺寸無效');
}

// public-role-gallery
export function validateData({ config, characters, changelog, downloads, guide, ai, center, experience }) {
  const refs = new Set();
  const logoFields = ['studioLogo','linkLogo','kikiLogo','linkHero'];
  root(config, 'site-config', ['siteUrl', 'discordUrl', 'appearance', 'sharePreview', ...logoFields]);
  validateAppearance(config.appearance);
  validateSharePreview(config.sharePreview, 'site-config.sharePreview', refs);
  const site = https(config.siteUrl, 'siteUrl');
  if (site?.search || site?.hash) fail('siteUrl', '網站網址不可含查詢參數或錨點');
  const discord = https(config.discordUrl, 'discordUrl');
  if (discord && !(discord.hostname === 'discord.gg' && /^\/[\w-]+\/?$/.test(discord.pathname) ||
      ['discord.com','www.discord.com'].includes(discord.hostname) && /^\/invite\/[\w-]+\/?$/.test(discord.pathname))) fail('discordUrl', '需要 Discord 邀請連結');
  for (const key of logoFields) media(config[key], key, refs);
  // public-character-series
  root(characters, 'characters', ['characters', 'series']);
  const seriesIDs = new Set();
  if (characters.series !== undefined) {
    for (const [index, series] of array(characters.series, 'characters.series').entries()) {
      const path = `characters.series[${index}]`;
      object(series, path, ['id', 'name', 'englishName', 'order', 'published']);
      if (typeof series.id !== 'string' || !idPattern.test(series.id) || seriesIDs.has(series.id)) fail(path, '系列 ID 無效或重複');
      seriesIDs.add(series.id);
      string(series.name, path + '.name', 120, true);
      string(series.englishName, path + '.englishName', 120);
      order(series.order, path);
      publication(series.published, path + '.published');
    }
  }
  const ids = new Set();
  for (const [index, role] of array(characters.characters, 'characters').entries()) {
    const name = `characters[${index}]`;
    object(role, name, ['id','name','englishName','species','rolePosition','personality','description','color','version','fileSize','downloadUrl','googleDriveUrl','cover','showcase','images','order','published','seriesId']);
    if (typeof role.id !== 'string' || !idPattern.test(role.id) || ids.has(role.id)) fail(name, '角色 ID 無效或重複');
    ids.add(role.id);
    if (role.seriesId !== undefined && !seriesIDs.has(role.seriesId)) fail(name, '角色所屬系列不存在');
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
    downloadURL(role.downloadUrl, name + '.downloadUrl', 'MofuLink-Characters');
    optionalDrive(role.googleDriveUrl, name + '.googleDriveUrl');
    media(role.cover, name + '.cover', refs);
    media(role.showcase ?? '', name + '.showcase', refs);
    pictures(role.images, name + '.images', refs);
  }
  root(changelog, 'changelog', ['releases']);
  const versions = new Set();
  for (const [index, release] of array(changelog.releases, 'releases').entries()) {
    const name = `releases[${index}]`;
    object(release, name, ['version','date','title','added','improved','fixed','published','order']);
    version(release.version, name, true);
    const key = release.version.toLowerCase();
    if (versions.has(key)) fail(name, '版本重複');
    versions.add(key);
    date(release.date, name, true);
    if (release.order != null) order(release.order, name);
    string(release.title, name, 140, true);
    publication(release.published, name);
    for (const group of ['added','improved','fixed']) for (const item of array(release[group], name + '.' + group)) string(item, name, 1000, true);
  }
  root(downloads, 'downloads', ['toolkit','toolkitHidden','toolkits']);
  if (downloads.toolkitHidden !== undefined) publication(downloads.toolkitHidden, 'toolkitHidden');
  const checkToolkit = (kit, extra = []) => {
    object(kit, 'toolkit', ['name','version','date','description','downloadUrl','googleDriveUrl',...extra]);
    string(kit.name, 'toolkit.name', 120, kit.published !== false);
    version(kit.version, 'toolkit.version', !!(kit.downloadUrl || kit.googleDriveUrl));
    date(kit.date, 'toolkit.date', !!(kit.downloadUrl || kit.googleDriveUrl));
    string(kit.description, 'toolkit.description', 2000);
    downloadURL(kit.downloadUrl, 'toolkit.downloadUrl', 'MofuLink-Toolkit');
    optionalDrive(kit.googleDriveUrl, 'toolkit.googleDriveUrl');
  };
  checkToolkit(downloads.toolkit);
  const toolkitIDs = new Set(['character-studio']);
  for (const kit of array(downloads.toolkits ?? [], 'toolkits')) {
    checkToolkit(kit, ['id','published']);
    publication(kit.published, 'toolkit.published');
    if (typeof kit.id !== 'string' || !idPattern.test(kit.id) || toolkitIDs.has(kit.id)) fail('toolkit.id','工具包 ID 無效或重複');
    toolkitIDs.add(kit.id);
  }
  validateGuide(guide, refs);
  if (ai !== undefined) validateAI(ai, refs);
  if (center !== undefined) validateDownloadCenter(center, config, refs);
  if (experience !== undefined) validateExperience(experience, refs);
  return refs;
}

function order(value, path) {
  if (!Number.isSafeInteger(value) || value < 0) fail(path, '排序無效');
}
function highlights(values, path, limit = 300) {
  if (values !== undefined) for (const value of array(values, path)) string(value, path, limit, true);
}
function pictures(values, path, refs) {
  if (values === undefined) return;
  for (const item of array(values, path)) {
    object(item, path, ['image','caption']);
    if (!item.image) fail(path, '請選擇圖片');
    media(item.image, path, refs);
    string(item.caption, path, 400);
  }
}

// public-editable-guide
// public-showcase-gallery
function validateGuide(guide, refs) {
  root(guide, 'guide', ['sections']);
  function check(rows, fields, checkRow) {
    const seen = new Set();
    for (const row of array(rows, 'guide')) {
      object(row, 'guide', ['id','title','paragraphs','order','published',...fields]);
      if (row.id !== undefined) {
        if (typeof row.id !== 'string' || !idPattern.test(row.id) || seen.has(row.id)) fail('guide', '教學 ID 無效或重複');
        seen.add(row.id);
      }
      if (row.order !== undefined) order(row.order, 'guide');
      if (row.published !== undefined) publication(row.published, 'guide');
      string(row.title, 'guide.title', 120, row.published !== false);
      highlights(row.paragraphs, 'guide.paragraphs', 2000);
      checkRow(row);
    }
  }
  check(guide.sections, ['topics'], section => {
    if (section.topics === undefined) return;
    check(section.topics, ['steps','notes','images'], topic => {
      highlights(topic.steps, 'guide.steps', 1000);
      highlights(topic.notes, 'guide.notes', 1000);
      pictures(topic.images, 'guide.images', refs);
    });
  });
}

export function publicGuide(data) {
  const visible = rows => rows.filter(row => row.published !== false);
  return {...data, sections: visible(data.sections).map(section =>
    section.topics ? {...section, topics:visible(section.topics)} : section)};
}

// public-ai-features
// public-ai-category
// public-ai-overview-highlights
function validateAI(ai, refs) {
  root(ai, 'ai-features', ['category','features']);
  const category = ai.category;
  object(category, 'ai-features.category', ['name','icon','summary','highlights','exploreLabel','image','caption']);
  string(category.name, 'ai-features.category.name', 120, true);
  string(category.summary, 'ai-features.category.summary', 300, true);
  string(category.exploreLabel, 'ai-features.category.exploreLabel', 120, true);
  media(category.icon, 'ai-features.category.icon', refs);
  media(category.image ?? '', 'ai-features.category.image', refs);
  string(category.caption ?? '', 'ai-features.category.caption', 400);
  for (const point of array(category.highlights, 'ai-features.category.highlights')) {
    string(point, 'ai-features.category.highlights', 300, true);
  }
  const ids = new Set();
  for (const [index, feature] of array(ai.features, 'ai-features.features').entries()) {
    const name = `ai-features[${index}]`;
    object(feature, name, ['id','name','summary','description','icon','order','published','draft','image','images','highlights','caption','overviewHighlights']);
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
      media(feature.image ?? '', name + '.image', refs);
      string(feature.caption ?? '', name + '.caption', 400);
      pictures(feature.images, name + '.images', refs);
      highlights(feature.highlights, name + '.highlights');
      highlights(feature.overviewHighlights, name + '.overviewHighlights');
    }
  }
}

// public-download-center
function validateDownloadCenter(center, config, refs) {
  root(center, 'download-center', ['products','sharePreview']);
  validateSharePreview(center.sharePreview, 'download-center.sharePreview', refs);
  const products = new Set();
  for (const product of array(center.products, 'download-center.products')) {
    const name = 'download-center.product';
    object(product, name, ['id','name','subtitle','description','logoKey','logo','system','published','status','latestReleaseId','releases']);
    if (typeof product.id !== 'string' || !idPattern.test(product.id) || products.has(product.id)) fail(name, '產品 ID 無效或重複');
    products.add(product.id);
    if (!['development','released'].includes(product.status) || !['studioLogo','linkLogo','kikiLogo'].includes(product.logoKey)) fail(name, '產品狀態或 LOGO 欄位無效');
    publication(product.published, name);
    string(product.name, name + '.name', 120, product.published);
    string(product.subtitle, name + '.subtitle', 180);
    string(product.description ?? '', name + '.description', 2000);
    string(product.system, name + '.system', 500);
    if (product.logo && !mediaPattern.test(product.logo)) fail(name, '產品 LOGO 無效');
    if (product.published) {
      const logo = product.logo || config[product.logoKey];
      if (!logo) fail(name, '公開產品需要 LOGO');
      media(logo, name + '.logo', refs);
    }
    const releases = new Set(), versions = new Set(), visible = new Set();
    for (const item of array(product.releases, name + '.releases')) {
      const release = name + '.release';
      object(item, release, ['id','version','date','published','notes','installer','portable']);
      if (typeof item.id !== 'string' || !idPattern.test(item.id) || releases.has(item.id)) fail(release, '版本 ID 無效或重複');
      releases.add(item.id);
      publication(item.published, release);
      const publicRelease = product.published && product.status === 'released' && item.published;
      const legacy = product.id === 'mofulink' && item.id === 'current';
      version(item.version, release, publicRelease && !legacy);
      date(item.date, release, publicRelease && !legacy);
      if (item.version) {
        const key = item.version.toLowerCase();
        if (versions.has(key)) fail(release, '版本號重複');
        versions.add(key);
      }
      for (const note of array(item.notes ?? [], release + '.notes')) string(note, release + '.notes', 1000, true);
      let assetCount = 0;
      for (const asset of [item.installer,item.portable]) {
        if (asset === null) continue;
        object(asset, release, ['url','googleDriveUrl','published','size']);
        publication(asset.published, release);
        const publicAsset = publicRelease && asset.published;
        downloadURL(asset.url, release + '.url', 'MofuLink-Download');
        optionalDrive(asset.googleDriveUrl, release + '.googleDriveUrl');
        if (publicAsset && !asset.url && !asset.googleDriveUrl) fail(release, '下載網址須為 HTTPS');
        string(asset.size, release + '.size', 80, publicAsset && !legacy);
        if (publicAsset) assetCount++;
      }
      if (publicRelease && !assetCount) fail(release, '公開版本需要公開的下載檔案');
      if (publicRelease) visible.add(item.id);
    }
    if (product.latestReleaseId !== null && !releases.has(product.latestReleaseId) ||
        visible.size && !visible.has(product.latestReleaseId)) fail(name, '最新版本須指向有效公開版本');
  }
}

export function publicDownloadCenter(center) {
  return {schemaVersion: 1, ...(center.sharePreview && {sharePreview: center.sharePreview}), products: center.products.filter(product => product.published).map(product => {
    const releases = product.status === 'released' ? product.releases.filter(release => release.published).map(release => ({
      ...release, installer: release.installer?.published ? release.installer : null,
      portable: release.portable?.published ? release.portable : null
    })) : [];
    return {...product, latestReleaseId: releases.length ? product.latestReleaseId : null, releases};
  })};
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

// public-experience
// public-kiki-showcase
function validateExperience(value, refs) {
  const name = 'experience';
  root(value, name, ['enabled','title','introduction','pet','windows','faq','kikiWindows']);
  publication(value.enabled, name);
  string(value.title, name + '.title', 120, value.enabled);
  string(value.introduction, name + '.introduction', 500, value.enabled);
  const pet = value.pet;
  object(pet, name + '.pet', ['name','normal','frame','idleLine','reactions']);
  string(pet.name, name + '.pet.name', 120, Boolean(pet.normal));
  string(pet.idleLine, name + '.pet.idleLine', 120);
  if (Boolean(pet.normal) !== Boolean(pet.frame)) fail(name, '桌寵立繪及對話框素材請同時提供');
  for (const key of ['normal','frame']) media(pet[key], name + '.pet.' + key, refs);

  function checkRows(rows, field, fields, check) {
    const ids = new Set();
    for (const [index, row] of array(rows, field).entries()) {
      const path = field + '[' + index + ']';
      object(row, path, ['id','image','order','enabled',...fields]);
      if (typeof row.id !== 'string' || !idPattern.test(row.id) || ids.has(row.id)) fail(path, 'ID 無效或重複');
      ids.add(row.id);
      publication(row.enabled, path);
      if (!Number.isSafeInteger(row.order) || row.order < 0) fail(path, '排序無效');
      media(row.image, path + '.image', refs);
      check(row, path);
    }
  }
  checkRows(pet.reactions, name + '.pet.reactions', ['target','lines'], (row, path) => {
    if (!['head','body'].includes(row.target)) fail(path, '需指定頭部或身體');
    if (row.enabled && (!row.image || !row.lines?.length || !pet.normal)) fail(path, '啟用反應需要桌寵、表情及台詞');
    for (const line of array(row.lines, path + '.lines')) string(line, path + '.lines', 120, true);
  });
  for (const field of ['windows','kikiWindows']) {
    checkRows(value[field] ?? (field === 'kikiWindows' ? [] : undefined), name + '.' + field, ['title','description','images','highlights','caption'], (row, path) => {
      string(row.title, path + '.title', 120, row.enabled);
      string(row.description, path + '.description', 400, row.enabled);
      pictures(row.images, path + '.images', refs);
      string(row.caption ?? '', path + '.caption', 400);
      highlights(row.highlights, path + '.highlights');
    });
  }

  const faq = value.faq;
  object(faq, name + '.faq', ['enabled','question','intro','steps','precaution','alert']);
  publication(faq.enabled, name + '.faq');
  for (const key of ['question','intro','precaution','alert']) string(faq[key], name + '.faq.' + key, 800, faq.enabled);
  const steps = array(faq.steps, name + '.faq.steps');
  if (faq.enabled && !steps.length) fail(name + '.faq', '啟用 FAQ 需要操作步驟');
  for (const step of steps) string(step, name + '.faq.steps', 400, true);
}

export function publicExperience(data) {
  const enabled = data.enabled;
  const pet = enabled ? data.pet : {name:'',normal:'',frame:'',idleLine:'',reactions:[]};
  const select = rows => rows.filter(row => row.enabled).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id, 'en'));
  return {...data,
    title: enabled ? data.title : '', introduction: enabled ? data.introduction : '',
    pet: {...pet, reactions: select(pet.reactions)}, windows: enabled ? select(data.windows) : [],
    ...(data.kikiWindows && {kikiWindows: select(data.kikiWindows)}),
    faq: data.faq.enabled ? data.faq : {enabled:false,question:'',intro:'',steps:[],precaution:'',alert:''}};
}
