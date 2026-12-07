const media = /^media\/[a-f0-9]{64}\.(png|jpg|gif|webp)$/;
function node(tag, className, ...children) {
  const item = document.createElement(tag);
  item.className = className;
  item.append(...children.filter(child => child != null));
  return item;
}

export async function loadExperience(root, version = '') {
  const response = await fetch(new URL('data/experience.json' + version, root));
  if (!response.ok) return null;
  const data = await response.json();
  return data.schemaVersion === 1 ? data : null;
}

function image(ref, name, style, root) {
  const item = node('img', style);
  item.alt = name;
  if (media.test(ref)) item.src = new URL(ref, root);
  return item;
}

function petStage(pet, root) {
  const art = image(pet.normal, pet.name, 'experience-pet', root);
  const frame = image(pet.frame, '', 'experience-frame', root);
  const line = node('p', 'experience-line', pet.idleLine);
  line.setAttribute('role', 'status');
  const controls = node('div', 'experience-art', art);
  const stage = node('div', 'experience-stage', controls, node('div', 'experience-dialogue', frame, line));
  let timeout;
  const reactions = pet.reactions.filter(item => item.enabled && media.test(item.image) && item.lines.length);
  let previous;
  const warm = new Map();
  function trigger(target) {
    const matches = reactions.filter(item => item.target === target);
    const choices = matches.filter(item => item.id !== previous);
    const pool = choices.length ? choices : matches;
    if (!pool.length) return;
    const item = pool[Math.floor(Math.random() * pool.length)];
    const selectedLine = item.lines[Math.floor(Math.random() * item.lines.length)];
    previous = item.id;
    clearTimeout(timeout);
    // Keep the current artwork until the new image is decoded, even on a cold connection.
    const next = warm.get(item.id) ?? image(item.image, '', '', root);
    const request = Symbol();
    current = request;
    line.textContent = selectedLine;
    next.decode().then(() => {
      if (current === request) art.src = next.src;
    }).catch(() => {});
    timeout = setTimeout(() => {
      current = null;
      previous = undefined;
      art.src = new URL(pet.normal, root);
      line.textContent = pet.idleLine;
    }, 5000);
  }
  let current;
  for (const [target, label] of [['head', '摸摸頭'], ['body', '輕碰身體']]) {
    if (!reactions.some(item => item.target === target)) continue;
    const hit = node('button', 'experience-hit experience-' + target);
    hit.type = 'button';
    hit.setAttribute('aria-label', label);
    hit.addEventListener('click', () => trigger(target));
    controls.append(hit);
  }
  const preload = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    preload.disconnect();
    for (const item of reactions) {
      if (!warm.has(item.id)) warm.set(item.id, image(item.image, '', '', root));
    }
  }, {rootMargin: '200px'});
  preload.observe(stage);
  return stage;
}

export function gallery(root, primary = '', pictures = [], title = '', primaryCaption = '') {
  const entries = [...(primary ? [{image:primary, caption:primaryCaption}] : []), ...(pictures ?? [])]
    .filter(item => media.test(item.image));
  if (!entries.length) return null;
  let index = 0;
  const photo = image(entries[0].image, title, 'showcase-photo', root);
  const zoom = node('button', 'showcase-zoom', photo);
  zoom.type = 'button';
  zoom.setAttribute('aria-label', '放大圖片：' + title);
  const caption = node('figcaption', 'showcase-caption');
  caption.setAttribute('aria-live', 'polite');
  const status = node('span', 'muted');
  const lightbox = node('dialog', 'image-modal');
  lightbox.setAttribute('aria-label', title);
  const large = image(entries[0].image, title, 'full-image', root);
  const close = node('button', 'button showcase-close', '關閉圖片');
  close.type = 'button';
  close.addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('click', event => { if (event.target === lightbox) lightbox.close(); });
  lightbox.addEventListener('close', () => zoom.focus({preventScroll:true}));
  lightbox.append(close, large);
  zoom.addEventListener('click', () => {
    large.src = photo.src;
    large.alt = photo.alt;
    if (!lightbox.isConnected) document.body.append(lightbox);
    lightbox.showModal();
  });
  function update() {
    photo.src = new URL(entries[index].image, root);
    photo.alt = entries[index].caption || title;
    caption.textContent = entries[index].caption;
    status.textContent = (index + 1) + ' / ' + entries.length;
  }
  function step(label, delta) {
    const button = node('button', 'button ghost', label);
    button.type = 'button';
    button.addEventListener('click', () => { index = (index + delta + entries.length) % entries.length; update(); });
    return button;
  }
  update();
  return node('figure', 'showcase-gallery', zoom,
    entries.length > 1 ? node('div', 'showcase-controls', step('上一張', -1), status, step('下一張', 1)) : null,
    entries.some(entry => entry.caption) ? caption : null);
}

export function renderExperience(data, root, aiTrigger, category) {
  if (!data?.enabled) return null;
  const section = node('section', 'experience');
  section.id = 'interface-experience';
  const rows = data.windows.filter(item => item.enabled).sort((a,b) => a.order - b.order);
  let number = 1;
  const intro = (name, body, highlights, action) => node('div', 'showcase-copy',
    node('p', 'eyebrow', String(number++).padStart(2, '0')),
    node('h2', '', name), node('p', '', body),
    highlights?.length ? node('ul', '', ...highlights.map(point => node('li', '', point))) : null, action);
  if (media.test(data.pet?.normal) && media.test(data.pet?.frame)) {
    section.append(node('article', 'showcase-row', intro(data.title, data.introduction), petStage(data.pet, root)));
  }
  for (const item of rows) {
    const companion = rows.find(row => row.id === 'desktop-pet');
    if (item.id === 'dialogue' && companion) continue;
    const legacyDialogue = item === companion && rows.find(row => row.id === 'dialogue');
    const images = [...(item.images ?? [])];
    if (legacyDialogue) {
      if (legacyDialogue.image) images.push({image:legacyDialogue.image,caption:legacyDialogue.description});
      images.push(...(legacyDialogue.images ?? []));
    }
    const isAI = item.id === 'ai' && category;
    const name = isAI ? category.name : legacyDialogue ? '桌面陪伴與專屬對話' : item.title;
    const body = isAI ? category.summary : legacyDialogue ? item.description + legacyDialogue.description : item.description;
    const visuals = gallery(root, (isAI && category.image) || item.image, images, name, (isAI && category.image ? category.caption : item.caption) ?? '')
      ?? (isAI ? node('div', 'placeholder showcase-empty', 'AI 功能管理畫面待補') : null);
    section.append(node('article', 'showcase-row', intro(name, body,
      isAI ? category.highlights : item.highlights, isAI ? aiTrigger : null), visuals));
  }
  return section;
}

export function renderSmartScreen(faq, heading, pictures, root) {
  if (!faq?.enabled) return null;
  const content = node('div', 'accordion-body', node('p', '', faq.intro),
    node('ol', '', ...faq.steps.map(step => node('li', '', step))),
    node('p', '', faq.precaution), node('p', '', node('strong', '', faq.alert)),
    root ? gallery(root, '', pictures, heading) : null);
  const disclosure = node('details', 'accordion',
    node('summary', '', heading || faq.question), content);
  return heading ? disclosure : node('section', 'experience-faq', node('h2', '', '常見問題'), disclosure);
}
