export const fonts = Object.freeze({
  jason: { family: 'JasonHandwriting3', capHeight: .72, faces: { 400: 'JasonHandwriting3.woff2' }, license: 'OFL.txt' },
  genjyuu: { family: 'GenJyuuGothic', capHeight: null, faces: { 500: 'GenJyuuGothic-Medium.woff2', 700: 'GenJyuuGothic-Bold.woff2' }, license: 'GenJyuuGothic-LICENSE.txt' },
  xiaolai: { family: 'Xiaolai', capHeight: null, faces: { 400: 'Xiaolai-Regular.woff2' }, license: 'Xiaolai-OFL.txt' }
});

export const defaultAppearance = Object.freeze({ font: 'jason', weight: 0, spacing: 0, size: 100 });

export function validateAppearance(value) {
  if (value === undefined) return defaultAppearance;
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 4 ||
      !Object.hasOwn(fonts, value.font) ||
      !Number.isInteger(value.weight) || (value.weight !== 0 && !Object.hasOwn(fonts[value.font].faces, value.weight)) ||
      !Number.isInteger(value.spacing) || value.spacing < -2 || value.spacing > 4 ||
      !Number.isInteger(value.size) || value.size < 90 || value.size > 110) {
    throw new Error('網站外觀設定格式無效');
  }
  return value;
}

export function activeFontAssets(value) {
  const appearance = validateAppearance(value);
  const font = fonts[appearance.font];
  return {
    font, appearance,
    faces: appearance.weight ? [[appearance.weight, font.faces[appearance.weight]]] : Object.entries(font.faces)
  };
}

export async function applyAppearance(value) {
  const { font, appearance, faces } = activeFontAssets(value);
  const root = document.documentElement;
  const requests = faces.map(([weight, file]) => new FontFace(
    font.family, `url("${new URL('fonts/' + file, import.meta.url).href}") format("woff2")`, {weight: String(weight)}
  ));
  let timer;
  try {
    await Promise.race([
      Promise.all(requests.map(face => face.load())),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('字體載入逾時')), 8000); })
    ]);
  } finally {
    clearTimeout(timer);
  }
  requests.forEach(face => document.fonts.add(face));
  root.style.setProperty('--site-font', font.family);
  if (font.capHeight !== null) root.style.setProperty('--font-adjust', `cap-height ${font.capHeight}`);
  root.style.setProperty('--text-scale', appearance.size / 100);
  root.style.setProperty('--spacing-adjust', `${appearance.spacing / 100}em`);
  if (appearance.weight !== 0) {
    for (const name of ['--text-weight', '--display-weight']) root.style.setProperty(name, appearance.weight);
  }
  // Keep the existing default heading treatment on Jason. Other faces use their actual weights.
  if (appearance.font === 'xiaolai' && appearance.weight === 0) root.style.setProperty('--synthesis', 'none');
  root.classList.add('site-font-ready');
}
