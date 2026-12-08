import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyShareCover, withShareMetadata, withFavicon } from '../share-preview.mjs';

test('share metadata is static, escaped, and canonical with a publicly routed image', () => {
  const cover = 'media/' + 'a'.repeat(64) + '.png';
  const share = {title:'新版本 " & <', description:'分享介紹', brand:'MofuStudio', color:'#123456', cover, width:1200, height:630};
  const html = withShareMetadata('<head><meta name="theme-color" content="#f8edf5"><title>MofuStudio</title></head>', 'download/', share);
  assert.match(html, /property="og:url" content="https:\/\/pipopa7887030.github.io\/MofuStudio-Website\/download\/"/);
  assert.match(html, /property="og:title" content="新版本 &quot; &amp; &lt;"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
  assert.match(html, /name="twitter:image:alt" content="新版本 &quot; &amp; &lt;分享封面"/);
  assert.ok(html.includes('content="https://pipopa7887030.github.io/MofuStudio-Website/' + cover + '"'));
  assert.equal(html.match(/name="theme-color"/g).length, 1);
  assert.match(html, /name="theme-color" content="#123456"/);
  assert.doesNotMatch(withShareMetadata('<head><title>官方下載中心</title></head>', 'download/'), /og:image|twitter:image/);
});

test('cover verification rejects wrong recorded dimensions or a mismatched format', () => {
  const pngHeader = Buffer.from('89504e470d0a1a0a0000000d49484452000004b000000276','hex');
  const share = {cover:'cover.png', width:1200, height:630};
  assert.doesNotThrow(() => verifyShareCover(share, pngHeader));
  assert.throws(() => verifyShareCover({...share, width:1199}, pngHeader), /尺寸/);
  assert.throws(() => verifyShareCover({...share, cover:'cover.jpg'}, pngHeader), /可辨識/);
});

test('favicon paths stay relative to the Pages project at each route depth', () => {
  const ref = 'media/' + 'a'.repeat(64) + '.png';
  assert.ok(withFavicon('<head></head>', '', ref).includes(`href="${ref}"`));
  assert.ok(withFavicon('<head></head>', 'download/', ref).includes(`href="../${ref}"`));
  assert.ok(withFavicon('<head></head>', 'mofulink/characters/test/', ref).includes(`href="../../../${ref}"`));
});
