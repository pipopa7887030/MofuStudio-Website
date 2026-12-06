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

export function renderExperience(data, root) {
  if (!data?.enabled) return null;
  const section = node('section', 'experience',
    node('h2', '', data.title), node('p', 'intro', data.introduction));
  section.id = 'interface-experience';
  if (media.test(data.pet?.normal) && media.test(data.pet?.frame)) section.append(petStage(data.pet, root));
  const cards = data.windows.filter(item => item.enabled).sort((a, b) => a.order - b.order);
  if (cards.length) section.append(node('div', 'experience-windows', ...cards.map(item => {
    const screenshot = media.test(item.image) ? image(item.image, item.title + '實際畫面', 'experience-screenshot', root) : null;
    if (screenshot) screenshot.loading = 'lazy';
    return node('article', 'panel experience-window', node('h3', '', item.title), screenshot, node('p', '', item.description));
  })));
  return section;
}

export function renderSmartScreen(faq) {
  if (!faq?.enabled) return null;
  return node('section', 'experience-faq', node('h2', '', '常見問題'),
    node('details', 'accordion', node('summary', '', faq.question),
      node('div', 'accordion-body', node('p', '', faq.intro),
        node('ol', '', ...faq.steps.map(step => node('li', '', step))),
        node('p', '', faq.precaution), node('p', '', node('strong', '', faq.alert)))));
}
