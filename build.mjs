import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMedia, validateData } from './schema.mjs';
import { activeFontAssets } from './site/assets/appearance.js';

const project = fileURLToPath(new URL('./', import.meta.url));
const names = { config: 'site-config', characters: 'characters', changelog: 'changelog', downloads: 'downloads', guide: 'guide' };
const files = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([key, name]) =>
  [key, JSON.parse(await readFile(join(project, 'data', name + '.json'), 'utf8'))])));
validateData(files);
files.characters.characters = files.characters.characters.filter(role => role.published);
files.changelog.releases = files.changelog.releases.filter(release => release.published);
const refs = validateData(files);
const out = resolve(project, 'dist');
await rm(out, { recursive: true, force: true });
try {
  const sourceFonts = join(project, 'site', 'assets', 'fonts');
  const outputFonts = join(out, 'assets', 'fonts');
  await cp(join(project, 'site'), out, { recursive: true, filter: source => source !== sourceFonts });
  await mkdir(outputFonts, { recursive: true });
  const { font, faces } = activeFontAssets(files.config.appearance);
  await Promise.all([font.license, ...faces.map(([, file]) => file)].map(file =>
    cp(join(sourceFonts, file), join(outputFonts, file))));

  await mkdir(join(out, 'data'), { recursive: true });
  await mkdir(join(out, 'media'), { recursive: true });
  const downloadCenter = JSON.parse(await readFile(join(project, 'data', 'download-center.json'), 'utf8'));
  await writeFile(join(out, 'data', 'download-center.json'), JSON.stringify({schemaVersion: 1, products: downloadCenter.products.filter(p => p.published).map(p => ({...p, releases: p.releases.filter(r => r.published).map(r => ({...r, installer: r.installer?.published ? r.installer : null, portable: r.portable?.published ? r.portable : null}))}))}, null, 2));
  for (const [key, name] of Object.entries(names)) {
    await writeFile(join(out, 'data', name + '.json'), JSON.stringify(files[key], null, 2) + '\n');
  }
  for (const ref of refs) await writeFile(join(out, ref), await readMedia(project, ref));
  const template = await readFile(join(project, 'templates', 'character.html'));
  for (const role of files.characters.characters) {
    const directory = join(out, 'mofulink', 'characters', role.id);
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'index.html'), template);
  }
  await writeFile(join(out, '.nojekyll'), '');
  console.log(`Built ${files.characters.characters.length} character pages in dist/`);
} catch (error) {
  await rm(out, { recursive: true, force: true });
  throw error;
}
