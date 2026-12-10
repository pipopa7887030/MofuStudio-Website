import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicDownloadCenter, publicExperience, publicGuide, readMedia, validateData } from './schema.mjs';
import { withShareMetadata, verifyShareCover, withFavicon } from './share-preview.mjs';
import { activeFontAssets } from './site/assets/appearance.js';

const project = fileURLToPath(new URL('./', import.meta.url));
const names = { config: 'site-config', characters: 'characters', changelog: 'changelog', downloads: 'downloads', guide: 'guide', ai: 'ai-features', center: 'download-center', experience: 'experience' };
const files = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([key, name]) =>
  [key, JSON.parse(await readFile(join(project, 'data', name + '.json'), 'utf8'))])));
validateData(files);
if (files.characters.series) files.characters.series = files.characters.series.filter(series => series.published);
const publicSeries = new Set(files.characters.series?.map(item => item.id));
files.characters.characters = files.characters.characters.filter(role =>
  role.published && (!role.seriesId || publicSeries.has(role.seriesId)));
files.changelog.releases = files.changelog.releases.filter(release => release.published);
if (files.downloads.toolkitHidden) {
  files.downloads.toolkit.downloadUrl = '';
  delete files.downloads.toolkit.googleDriveUrl;
}
if (files.downloads.toolkits) files.downloads.toolkits = files.downloads.toolkits.filter(item => item.published);
files.ai.features = files.ai.features.filter(feature => feature.published && !feature.draft);
files.center = publicDownloadCenter(files.center);
files.experience = publicExperience(files.experience);
files.guide = publicGuide(files.guide);
const refs = validateData(files);
const out = resolve(project, 'dist');
await rm(out, { recursive: true, force: true });
try {
  const sourceFonts = join(project, 'site', 'assets', 'fonts');
  const outputFonts = join(out, 'assets', 'fonts');
  await cp(join(project, 'site'), out, { recursive: true, filter: source => source !== sourceFonts });
  const stylesheet = await readFile(join(out, 'assets', 'style.css'));
  const script = await readFile(join(out, 'assets', 'site.js'));
  const styleVersion = createHash('sha256').update(stylesheet).digest('hex').slice(0, 16);
  const experienceScript = await readFile(join(out, 'assets', 'experience.js'));
  const experienceVersion = createHash('sha256').update(experienceScript).digest('hex').slice(0, 16);
  for (const path of ['assets/site.js', 'download/download.js']) {
    const file = join(out, path);
    await writeFile(file, (await readFile(file, 'utf8')).replace('experience.js', 'experience.js?v=' + experienceVersion));
  }
  const siteVersion = createHash('sha256').update(script).update(experienceVersion).update(JSON.stringify([files.ai, files.experience, files.guide, files.characters, files.downloads])).digest('hex').slice(0, 16);
  for (const route of ['mofulink/index.html', 'mofulink/features/index.html', 'mofulink/showcase/index.html', 'mofulink/guide/index.html', 'mofulink/characters/index.html', 'mofulink/studio/index.html', 'mofukiki/index.html']) {
    const page = join(out, route);
    const html = await readFile(page, 'utf8');
    await writeFile(page, html
      .replace(/(assets\/style\.css)(?:\?[^"]*)?"/, `$1?v=${styleVersion}"`)
      .replace(/(assets\/site\.js)(?:\?[^"]*)?"/, `$1?v=${siteVersion}"`));
  }
  const downloadPage = join(out, 'download', 'index.html');
  const downloadScript = await readFile(join(out, 'download', 'download.js'));
  const downloadCSS = await readFile(join(out, 'download', 'download.css'));
  const centerVersion = createHash('sha256').update(downloadScript).update(JSON.stringify([files.center, files.experience, files.changelog])).digest('hex').slice(0, 16);
  const downloadStyleVersion = createHash('sha256').update(downloadCSS).digest('hex').slice(0, 16);
  const downloadHTML = await readFile(downloadPage, 'utf8');
  await writeFile(downloadPage, downloadHTML
    .replace('assets/style.css"', `assets/style.css?v=${styleVersion}"`)
    .replace('./download.css"', `./download.css?v=${downloadStyleVersion}"`)
    .replace('./download.js"', `./download.js?v=${centerVersion}"`));
  await mkdir(outputFonts, { recursive: true });
  const { font, faces } = activeFontAssets(files.config.appearance);
  await Promise.all([font.license, ...faces.map(([, file]) => file)].map(file =>
    cp(join(sourceFonts, file), join(outputFonts, file))));

  await mkdir(join(out, 'data'), { recursive: true });
  await mkdir(join(out, 'media'), { recursive: true });
  for (const [key, name] of Object.entries(names)) {
    await writeFile(join(out, 'data', name + '.json'), JSON.stringify(files[key], null, 2) + '\n');
  }
  for (const ref of refs) await writeFile(join(out, ref), await readMedia(project, ref));
  const template = (await readFile(join(project, 'templates', 'character.html'), 'utf8'))
    .replace('assets/style.css"', `assets/style.css?v=${styleVersion}"`)
    .replace('assets/site.js"', `assets/site.js?v=${siteVersion}"`);
  for (const role of files.characters.characters) {
    const directory = join(out, 'mofulink', 'characters', role.id);
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'index.html'), template);
  }
  for (const share of [files.config.sharePreview, files.center.sharePreview]) {
    if (share?.cover) verifyShareCover(share, await readFile(join(out, share.cover)));
  }
  for (const entry of await readdir(out, {recursive: true, withFileTypes: true})) {
    if (!entry.isFile() || entry.name !== 'index.html') continue;
    const file = join(entry.parentPath, entry.name);
    const route = relative(out, entry.parentPath).split(sep).filter(Boolean).join('/');
    const share = route === 'download' ? files.center.sharePreview : files.config.sharePreview;
    const icon = share?.favicon || (route === 'download' ? files.config.linkLogo : files.config.studioLogo);
    const routePath = route ? route + '/' : '';
    const html = withShareMetadata(await readFile(file, 'utf8'), routePath, share);
    await writeFile(file, withFavicon(html, routePath, icon));
  }
  await writeFile(join(out, '.nojekyll'), '');
  console.log(`Built ${files.characters.characters.length} character pages in dist/`);
} catch (error) {
  await rm(out, { recursive: true, force: true });
  throw error;
}
