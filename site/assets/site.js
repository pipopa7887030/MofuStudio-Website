import { DIALOGUE_MODES, MODES, makePrompt } from './prompt.js?v=studio-v1.1';
import { applyAppearance } from './appearance.js';
import { loadExperience, renderExperience, renderSmartScreen, gallery } from './experience.js';

const root = new URL('../', import.meta.url);
const url = (path = '') => new URL(path, root).href;
const main = document.querySelector('#main');
const header = document.querySelector('#header');
const footer = document.querySelector('#footer');
const page = document.body.dataset.page;
const navigation = [
  ['link', '首頁', 'mofulink/'], ['features', '功能介紹', 'mofulink/features/'],
  ['showcase', '程式展示', 'mofulink/showcase/'],
  ['characters', '角色圖鑑', 'mofulink/characters/'], ['studio', '角色創作工坊', 'mofulink/studio/'],
  ['guide', '使用指南', 'mofulink/guide/']
];
const features = [
  ['companion', '♡', '桌面陪伴', '讓喜歡的角色陪你度過日常。', ['日常互動及豐富表情', '桌寵模式及固定立繪模式', '角色大小及透明度調整', '專屬對話框與文字設定', '個別角色外觀記憶']],
  ['coach', '◇'],
  ['creation', '✦', '角色創作', '把自己的故事帶進桌面。', ['自訂角色 ZIP 匯入及更新', '專屬性格及互動台詞', '自訂基本表情及特殊立繪', '個人化對話框', 'Character Studio 創作工具']]
];

function el(tag, className, ...children) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children.filter(child => child != null));
  return element;
}
function link(text, address, className = '') {
  const a = el('a', className, text);
  a.href = address;
  return a;
}
function external(text, address, className, icon) {
  if (!address) {
    const pending = el('span', className, icon, text, el('small', '', '待提供'));
    pending.setAttribute('aria-disabled', 'true');
    return pending;
  }
  const a = link(text, address, className);
  if (icon) a.prepend(icon);
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
function safeHttps(value, allowedHost) {
  if (!value) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password &&
        (!allowedHost || allowedHost.includes(parsed.hostname))) return parsed.href;
  } catch {}
  return '';
}
function drive(value) {
  const href = safeHttps(value, ['drive.google.com']);
  if (!href) return '';
  const parsed = new URL(href);
  const isFile = /^\/file\/d\/[\w-]+(?:\/view|\/preview)?\/?$/.test(parsed.pathname);
  const isDirect = ['/open', '/uc'].includes(parsed.pathname) && /^[\w-]+$/.test(parsed.searchParams.get('id') ?? '');
  return !parsed.port && (isFile || isDirect) ? href : '';
}
const isMedia = file => /^media\/[a-f0-9]{64}\.(png|jpg|gif|webp)$/.test(file ?? '');
function picture(file, label, className, size) {
  if (isMedia(file)) {
    const image = el('img', className);
    image.alt = label;
    if (size) [image.width, image.height] = size;
    image.src = url(file);
    return image;
  }
  const placeholder = el('div', `${className} placeholder`, el('span', 'placeholder-mark', '✧'), el('span', '', label));
  return placeholder;
}
function title(kicker, heading, description) {
  return el('div', 'page-title', el('p', 'eyebrow', kicker), el('h1', '', heading),
    description && el('p', 'intro', description));
}
function accordion(heading, children, open) {
  const item = el('details', 'accordion', el('summary', '', heading), el('div', 'accordion-body', ...children));
  item.open = open;
  return item;
}
async function data(name, version = '') {
  const response = await fetch(url(`data/${name}.json`) + version);
  if (!response.ok) throw new Error(`無法載入 ${name}`);
  const payload = await response.json();
  if (payload.schemaVersion !== 1) throw new Error('網站資料版本不相容');
  return payload;
}
const config = await data('site-config').catch(() => ({}));
try {
  await applyAppearance(config.appearance);
} catch (error) {
  if (document.querySelector('meta[name="mofu-appearance-preview"]')) {
    main.append(el('p', 'panel', '無法載入所選字體，請確認官網檔案完整後重試。'));
    throw error;
  }
}

let productLogo;
function productHome(name, path) {
  productLogo = link(name, url(path), 'product-home');
  productLogo.setAttribute('aria-label', name);
  return productLogo;
}
let brandCommunity;
if (page === 'brand') {
  brandCommunity = el('div', 'community-slot');
  header.append(el('div', 'brand-top', link('MofuStudio', url(), 'wordmark'), brandCommunity));
} else if (page === 'kiki') {
  header.append(el('div', 'brand-top', link('← 返回 MofuStudio', url(), 'wordmark'), productHome('MofuKiki', 'mofukiki/')));
} else {
  const nav = el('nav', 'product-nav', ...navigation.map(([id, label, path]) => {
    const anchor = link(label, url(path));
    if (id === page || id === 'characters' && page === 'character') anchor.setAttribute('aria-current', 'page');
    return anchor;
  }));
  nav.setAttribute('aria-label', 'MofuLink');
  header.append(el('div', 'nav-shell', el('div', 'nav-identity',
    productHome('MofuLink', 'mofulink/'), link('MofuStudio', url(), 'wordmark')), nav));
}

const discord = safeHttps(config.discordUrl, ['discord.gg', 'discord.com', 'www.discord.com']);
const canonical = safeHttps(config.siteUrl);
if (canonical) {
  const target = document.createElement('link');
  target.rel = 'canonical';
  const relativePath = location.pathname.slice(root.pathname.length).replace(/index\.html$/, '');
  target.href = new URL(relativePath, canonical.replace(/\/$/, '') + '/').href;
  document.head.append(target);
}
const iconRef = config.sharePreview?.favicon || config.studioLogo;
if (!document.querySelector('link[rel="icon"]') && isMedia(iconRef)) {
  const favicon = document.createElement('link');
  favicon.rel = 'icon';
  favicon.href = url(iconRef);
  document.head.append(favicon);
}
const community = (label = 'Discord 官方社群', style = 'button ghost') => {
  const icon = isMedia(config.studioLogo) && picture(config.studioLogo, '', 'community-icon', [24, 24]);
  return external(label, discord, style + ' community', icon || null);
};
if (brandCommunity) brandCommunity.append(community('Discord 社群', 'top-link'));
if (productLogo) {
  const file = page === 'kiki' ? config.kikiLogo : config.linkLogo;
  if (isMedia(file)) productLogo.replaceChildren(picture(file, '', 'nav-logo', [52, 52]));
}
footer.append(el('div', 'footer-inner', link('MofuStudio', url(), 'wordmark'), community('Discord 官方社群', 'top-link')));

function brand() {
  main.append(el('section', 'brand-intro', picture(config.studioLogo, 'MofuStudio LOGO', 'brand-logo', [1254, 1254]),
    el('p', 'eyebrow', 'A LITTLE WORLD OF COMPANIONS'), el('h1', '', 'MofuStudio'),
    el('p', 'intro', '讓可愛的陪伴，走進你的日常。')));
  const links = [
    ['mofulink/', 'MofuLink', 'DESKTOP COMPANION', 'Windows 桌寵與 AI 智慧輔助，陪你度過日常，探索更多可能。', 'entry-card-light', config.linkLogo],
    ['mofukiki/', 'MofuKiki', 'LIVE2D COMPANION', '正在開發的 Live2D 桌面陪伴計畫，讓每一次相遇多一點生命力。', 'entry-card-dark', config.kikiLogo]
  ];
  main.append(el('div', 'entry-cards', ...links.map(([path, name, kicker, description, style, logo]) =>
    link(el('div', 'entry-card-content', picture(logo, '', 'product-logo', [1254, 1254]), el('p', 'eyebrow', kicker),
      el('h2', '', name), el('p', 'entry-card-copy', description)), url(path), `entry-card ${style}`))));
}
async function linkHome() {
  const { category } = await aiData();
  main.append(el('section', 'link-hero',
    el('div', 'hero-copy', el('p', 'eyebrow', 'YOUR LITTLE COMPANION'), el('h1', '', 'MofuLink'),
      el('p', 'lead', '讓每一天，都有可愛的陪伴。'),
      el('p', 'intro', '不只是桌寵，也是你的日常夥伴。'),
      el('div', 'actions', link('探索角色', url('mofulink/characters/'), 'button'), community('加入社群'))),
    picture(config.linkHero, '小紫音半身立繪', 'link-art', [1312, 1199])));
  main.append(el('section', 'feature-grid', ...features.map(([id, icon, name, description]) => {
    const isAI = id === 'coach';
    if (isAI && !category) return null;
    return link(el('div', '', isAI ? aiIcon(category.icon, icon) : el('span', 'feature-icon', icon),
      el('h2', '', isAI ? category.name : name), el('p', '', isAI ? category.summary : description)),
    url(`mofulink/features/#${id}`), 'feature-card');
  })));
}

async function showcase() {
  const [experience, {category, features: records = []}] = await Promise.all([experienceData(), aiData()]);
  main.append(title('MOFULINK SHOWCASE', '程式展示'));
  const ai = category && aiFeatureCard(category, records, location.hash.slice(1), true);
  const presentation = renderExperience(experience, root, ai, category);
  if (presentation) main.append(presentation);
}

function experienceData() {
  return loadExperience(root, new URL(import.meta.url).search).catch(() => null);
}

function aiData() {
  return data('ai-features', new URL(import.meta.url).search).catch(() => ({}));
}
function aiIcon(ref, fallback = '') {
  return isMedia(ref) ? picture(ref, '', 'feature-icon ai-icon', [38, 38]) : fallback && el('span', 'feature-icon', fallback);
}
function aiFeatureCard(category, records, hash, showcase = false) {
  const trigger = el('button', 'button ghost ai-feature-trigger', (showcase ? '查看詳細展示' : category.exploreLabel), el('span', '', '⌄'));
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'dialog');
  const close = el('button', 'ai-dialog-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', '關閉 AI 輔助功能');
  const heading = el('h2', '', showcase ? 'AI 智慧輔助詳細展示' : 'AI 輔助功能');
  heading.id = 'ai-dialog-title';
  const items = records.filter(record => record.published && !record.draft)
    .sort((a,b) => a.order - b.order || a.id.localeCompare(b.id));
  const dialog = el('dialog', 'ai-feature-dialog', el('div', 'ai-dialog-header', heading, close),
    el('div', 'ai-dialog-content',
      showcase ? null : el('p', 'ai-project-count muted', `目前提供 ${items.length} 項 AI 輔助功能`),
      ...items.map(item => {
        const points = showcase ? item.highlights : item.overviewHighlights;
        const highlights = points?.length ? el('ul', '', ...points.map(point => el('li', '', point))) : null;
        const section = accordion(el('span', 'ai-item-name', aiIcon(item.icon) || null, item.name),
          showcase ? [el('p', '', item.summary),
            el('ul', '', ...item.description.split(/\r?\n/).map(text => text.trim()).filter(Boolean).map(text => el('li', '', text))),
            highlights, gallery(root, item.image, item.images, item.name, item.caption)] : [highlights],
          showcase && hash === 'ai-' + item.id);
        section.classList.add('ai-feature-item');
        return section;
      })));
  dialog.setAttribute('aria-labelledby', heading.id);
  const open = () => {
    if (!showcase) dialog.querySelectorAll('.ai-feature-item[open]').forEach(item => { item.open = false; });
    dialog.showModal();
    document.documentElement.classList.add('ai-dialog-open');
    close.focus({ preventScroll: true });
  };
  trigger.disabled = showcase && items.length === 0;
  trigger.addEventListener('click', open);
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('ai-dialog-open');
    trigger.focus({ preventScroll: true });
  });
  document.body.append(dialog);
  if (items.some(item => hash === 'ai-' + item.id)) requestAnimationFrame(open);
  if (showcase) return trigger;
  const card = el('article', 'feature-card ai-feature-card', aiIcon(category.icon, '◇'), el('h2', '', category.name),
    el('ul', '', ...category.highlights.map(point => el('li', '', point))), trigger);
  card.id = 'coach';
  return card;
}
async function featurePage() {
  const { category, features: records = [] } = await aiData();
  const hash = location.hash.slice(1);
  main.append(title('MOFULINK FEATURES', '功能介紹'), el('div', 'feature-grid', ...features.map(([id, icon, heading, , items]) => {
    if (id === 'coach') return category ? aiFeatureCard(category, records, hash) : null;
    const card = el('article', 'feature-card', el('span', 'feature-icon', icon), el('h2', '', heading),
      el('ul', '', ...items.map(item => el('li', '', item))));
    card.id = id;
    return card;
  })));
  if (hash) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView());
}
const characterPath = id => url(`mofulink/characters/${encodeURIComponent(id)}/`);
function downloadHref(value) {
  const href = safeHttps(value);
  return href && new URL(href).hostname === 'drive.google.com' ? drive(href) : href;
}
const downloadRole = (role, style, label = '下載角色 ZIP') => external(label, downloadHref(role.downloadUrl) || downloadHref(role.googleDriveUrl), style);
function downloadActions(item, label, style) {
  const primary = downloadHref(item.downloadUrl);
  const backup = downloadHref(item.googleDriveUrl);
  return el('div', 'download-actions',
    external(label, primary || backup, style),
    primary && backup && primary !== backup
      ? external('備用下載（Google Drive）', backup, 'download-backup') : null);
}
async function characterPage() {
  const { characters, series } = await data('characters', new URL(import.meta.url).search);
  const byOrder = (a, b) => a.order - b.order || a.id.localeCompare(b.id);
  const publicSeries = (series ?? []).filter(item => item.published).sort(byOrder);
  const seriesIDs = new Set(publicSeries.map(item => item.id));
  const roles = characters.filter(role => role.published && (!role.seriesId || seriesIDs.has(role.seriesId))).sort(byOrder);
  const picker = el('select', '');
  for (const item of publicSeries) {
    const option = el('option', '', item.englishName ? `${item.name}（${item.englishName}）` : item.name);
    option.value = item.id;
    picker.append(option);
  }
  if (series !== undefined && roles.some(role => !role.seriesId)) {
    const option = el('option', '', '未分類');
    option.value = '';
    picker.append(option);
  }
  const seriesLabel = picker.options.length ? el('label', 'search-label', el('span', '', '角色系列'), picker) : null;
  const search = el('input', '');
  search.type = 'search';
  search.placeholder = '搜尋角色名稱或種族';
  const label = el('label', 'search-label', el('span', '', '搜尋角色'), search);
  const results = el('div', 'character-grid');
  const status = el('p', 'muted');
  status.setAttribute('aria-live', 'polite');
  function render() {
    const needle = search.value.trim().normalize('NFKC').toLocaleLowerCase('zh-Hant');
    const selected = seriesLabel ? roles.filter(role => (role.seriesId ?? '') === picker.value) : roles;
    const matches = selected.filter(role => [role.name, role.englishName ?? '', role.species].some(value =>
      value.normalize('NFKC').toLocaleLowerCase('zh-Hant').includes(needle)));
    status.textContent = matches.length ? `${matches.length} 位角色` :
      selected.length ? '找不到符合的角色。' : seriesLabel ? '此系列目前沒有角色。' : '官方角色準備中。';
    results.replaceChildren(...matches.map(role => {
      const name = el('h2', '', role.name);
      name.title = role.name;
      const species = el('p', 'muted', role.species);
      if (role.species) species.title = role.species;
      const card = el('article', 'character-card', picture(role.cover, `${role.name}角色封面`, 'character-cover'),
        el('div', 'card-body', name, species,
          el('div', 'actions', link('角色介紹', characterPath(role.id), 'button small'),
            downloadRole(role, 'button ghost small', '下載角色'))));
      if (/^#[0-9a-f]{6}$/i.test(role.color)) card.style.setProperty('--role-color', role.color);
      return card;
    }));
  }
  search.addEventListener('input', render);
  picker.addEventListener('change', render);
  main.append(title('CHARACTER COLLECTION', '角色圖鑑'), el('div', 'character-filters', seriesLabel, label), status, results);
  render();
}
async function characterDetail() {
  const { characters } = await data('characters', new URL(import.meta.url).search);
  const id = decodeURIComponent(location.pathname.replace(/\/(?:index\.html)?$/, '').split('/').at(-1));
  const role = characters.find(item => item.published && item.id === id);
  const back = link('← 返回角色圖鑑', url('mofulink/characters/'), 'back');
  if (!role) {
    main.append(back, title('CHARACTER COLLECTION', '找不到角色'));
    return;
  }
  document.title = `${role.name}｜MofuLink`;
  const roleImages = (role.images ?? []).filter(item => isMedia(item.image) && item.image !== role.cover);
  const art = picture(role.cover, role.cover ? `${role.name}角色封面` : '角色封面待提供', 'profile-cover', [300, 400]);
  let artArea = el('div', 'profile-art', art);
  if (roleImages.length) {
    artArea = gallery(root, role.cover, roleImages, role.name + '角色介紹');
    artArea.classList.add('role-gallery');
  } else if (art instanceof HTMLImageElement) {
    const zoom = el('button', 'zoom', art);
    zoom.type = 'button';
    zoom.setAttribute('aria-label', `放大${role.name}角色封面`);
    const close = el('button', 'button ghost', '關閉');
    close.type = 'button';
    const dialog = el('dialog', 'image-modal', close, picture(role.cover, art.alt, 'full-image'));
    dialog.setAttribute('aria-label', art.alt);
    zoom.addEventListener('click', () => dialog.showModal());
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    artArea = el('div', 'profile-art', zoom, dialog);
  }

  const fields = [['種族', role.species], ['角色定位', role.rolePosition], ['性格', role.personality]];
  const metadata = [role.version && `版本 ${role.version}`, role.fileSize && readableBytes(role.fileSize)].filter(Boolean).join(' • ');
  const details = el('div', 'profile-content',
    el('h1', '', role.name),
    el('p', 'profile-english', role.englishName?.trim() || '英文名稱待提供'),
    el('dl', 'profile-fields', ...fields.flatMap(([label, value]) => [el('dt', '', label), el('dd', '', value?.trim() || '待提供')])),
    el('h2', '', '人物介紹'),
    el('p', 'profile-description', role.description?.trim() ? role.description : '人物介紹待提供。'));
  details.tabIndex = 0;
  details.setAttribute('role', 'region');
  details.setAttribute('aria-label', '角色資料');
  main.append(back, el('div', 'character-profile', artArea, el('div', 'profile-info', details,
    el('div', 'detail-download', metadata && el('span', 'muted', metadata), downloadActions(role, '下載角色 ZIP', 'button profile-download')))));
}
function readableBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KiB` : `${(bytes / 1048576).toFixed(1)} MiB`;
}
async function studio() {
  const { toolkit, toolkitHidden, toolkits = [] } = await data('downloads', new URL(import.meta.url).search);
  const steps = [
    '準備 Character Studio 工具包。首次使用請到本頁底部下載。',
    '製作角色 ZIP 時準備至少一張普通立繪。只寫台詞時，準備角色設定或現有台詞。',
    '使用下方 GPT 指令產生器。',
    '上傳工具包與素材至 ChatGPT，再貼上指令。',
    '按所選類型取得成果。完整角色 ZIP 可匯入 MofuLink，台詞 JSON 可獨立驗證及交付。'
  ];
  main.append(title('CHARACTER STUDIO', '角色創作工坊'),
    el('section', 'panel', el('h2', '', '簡單五步，完成創作'), el('ol', 'steps', ...steps.map(step => el('li', '', step)))));
  const mode = el('select', '');
  for (const [key, [name]] of Object.entries(MODES)) {
    const option = el('option', '', name);
    option.value = key;
    mode.append(option);
  }
  const dialogueMode = el('select', '');
  for (const [key, [name]] of Object.entries(DIALOGUE_MODES)) {
    const option = el('option', '', name);
    option.value = key;
    dialogueMode.append(option);
  }
  const dialogueLabel = el('label', '', '台詞製作方式', dialogueMode);
  const dialogueSection = el('div', '', dialogueLabel);
  const fields = [
    ['name', '角色名稱'], ['species', '角色種族'], ['personality', '角色性格'], ['voice', '說話風格']
  ].map(([key, name]) => {
    const input = el('input', '');
    input.maxLength = 180;
    input.placeholder = '選填';
    return [key, input, el('label', '', name, input)];
  });
  const preview = el('textarea', 'prompt');
  preview.readOnly = true;
  preview.rows = 11;
  const refresh = () => {
    dialogueSection.hidden = dialogueMode.disabled = mode.value !== 'dialogue';
    preview.value = makePrompt(mode.value, Object.fromEntries(fields.map(([key, input]) => [key, input.value])), dialogueMode.value);
  };
  mode.addEventListener('change', refresh);
  dialogueMode.addEventListener('change', refresh);
  fields.forEach(([, input]) => input.addEventListener('input', refresh));
  refresh();
  const copy = el('button', 'button', '一鍵複製');
  const feedback = el('span', 'muted');
  feedback.setAttribute('role', 'status');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(preview.value);
      feedback.textContent = '已複製指令。';
    } catch {
      preview.focus();
      preview.select();
      feedback.textContent = document.execCommand('copy') ? '已複製指令。' : '已選取指令，可使用鍵盤複製。';
    }
  });
  main.append(el('section', 'panel', el('h2', '', 'GPT 指令產生器'), el('label', '', '製作類型', mode), dialogueSection,
    el('div', 'fields', ...fields.map(([, , label]) => label)), el('label', '', '指令預覽', preview),
    el('div', 'actions', copy, external('開啟 ChatGPT', 'https://chatgpt.com/', 'button ghost'), feedback)));
  for (const kit of [...(toolkitHidden ? [] : [toolkit]), ...toolkits.filter(item => item.published)]) {
    main.append(el('section', 'panel', el('h2', '', kit.name),
      el('p', 'muted', [kit.version && `版本 ${kit.version}`, kit.date && `更新日期 ${kit.date}`].filter(Boolean).join(' • ')),
      el('p', '', kit.description), downloadActions(kit, '下載工具包', 'button')));
  }
}
async function guide() {
  const [{sections}, experience] = await Promise.all([data('guide'), experienceData()]);
  const faq = experience?.faq;
  const visible = rows => rows.filter(item => item.published !== false).sort((a,b) => (a.order ?? 0) - (b.order ?? 0));
  main.append(title('MOFULINK GUIDE', '使用指南'),
    ...visible(sections).map(section => {
      const lessons = visible(section.topics ?? []).flatMap(topic => {
        const list = (tag, heading, entries) => entries?.length ? el('section', '', el('h3', '', heading),
          el(tag, '', ...entries.map(entry => el('li', '', entry)))) : null;
        const details = [
          ...(topic.paragraphs ?? []).map(text => el('p', '', text)),
          list('ol', '操作步驟', topic.steps), list('ul', '注意事項', topic.notes),
          gallery(root, '', topic.images, topic.title)
        ];
        if (topic.id === 'windows-safety' && faq?.enabled) {
          const warning = renderSmartScreen(faq, topic.title);
          warning.querySelector('.accordion-body').append(...details.filter(Boolean));
          return [warning];
        }
        return [accordion(topic.title, details, false)];
      });
      if (!section.topics && /常見問題/.test(section.title) && faq?.enabled) lessons.push(renderSmartScreen(faq, 'Windows 安全性警告'));
      return accordion(section.title, section.topics || section.id ? lessons :
        [accordion('操作說明', (section.paragraphs ?? []).map(text => el('p', '', text)), false), ...lessons], false);
    }), el('div', 'actions guide-community', community()));
}
async function kiki() {
  main.append(el('section', 'kiki-hero', el('div', 'moon', el('div', 'moon-light')),
    picture(config.kikiLogo, 'MofuKiki LOGO', 'kiki-logo', [1254, 1254]), el('p', 'eyebrow', 'LIVE2D COMPANION'),
    el('h1', '', 'MofuKiki'), el('p', 'lead', '讓陪伴，擁有更多生命力。'),
    el('p', 'intro', 'MofuKiki 是獨立的 Live2D 桌面陪伴計畫，正在打造與你一起生活的桌面夥伴。'),
    el('p', 'development', '開發中・敬請期待'), community()));
  const { kikiWindows = [] } = await experienceData() ?? {};
  for (const item of kikiWindows.filter(item => item.enabled)) {
    main.append(el('section','panel kiki-showcase',el('h2','',item.title),el('p','',item.description),
      item.highlights?.length ? el('ul','',...item.highlights.map(point=>el('li','',point))) : null,
      gallery(root,item.image,item.images,item.title,item.caption)));
  }
}
function appearanceSample() {
  main.append(title('MOFUSTUDIO 0123456789', '字體預覽', '讓每一天，都有可愛的陪伴。 MofuStudio 2026'),
    el('article', 'panel', el('h2', '', '角色名稱範例 • MofuLink 01'),
      el('p', '', '以純文字檢查繁體中文、English 和數字 1234567890 的閱讀效果。'),
      el('button', 'button', '探索世界 123')));
}
const render = { brand, link: linkHome, features: featurePage, characters: characterPage, character: characterDetail, studio, guide, showcase, kiki, appearance: appearanceSample };
try {
  await render[page]();
  if (location.hash === '#interface-experience') document.getElementById('interface-experience')?.scrollIntoView();
} catch (error) {
  console.error(error);
  main.replaceChildren(el('p', 'panel', '暫時無法讀取頁面資料，請重新整理或稍後再試。'));
}
