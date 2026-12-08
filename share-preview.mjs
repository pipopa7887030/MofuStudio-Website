const officialBase = new URL('https://pipopa7887030.github.io/MofuStudio-Website/');
const metaPattern = /<meta\s+(?:property|name)="(?:og:[^"]+|twitter:[^"]+|theme-color)"[^>]*>/gi;
const safe = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

function dimensions(raw, ref) {
  if (ref.endsWith('.png') && raw.length >= 24 &&
      raw.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) &&
      raw.readUInt32BE(8) === 13 && raw.toString('ascii', 12, 16) === 'IHDR') {
    return [raw.readUInt32BE(16), raw.readUInt32BE(20)];
  }
  if (ref.endsWith('.jpg') && raw.length >= 4 && raw.readUInt16BE(0) === 0xffd8) {
    let offset = 2;
    while (offset + 3 < raw.length && raw[offset] === 0xff) {
      while (raw[offset] === 0xff) offset++;
      const marker = raw[offset++];
      if (marker === 0xda || marker === 0xd9 || offset + 2 > raw.length) break;
      const length = raw.readUInt16BE(offset);
      if (length < 2 || offset + length > raw.length) break;
      if ([0xc0,0xc1,0xc2].includes(marker) && length >= 8) {
        return [raw.readUInt16BE(offset + 5), raw.readUInt16BE(offset + 3)];
      }
      offset += length;
    }
  }
  throw new Error('分享封面實際檔案不是可辨識的 PNG 或 JPEG');
}

export function verifyShareCover(share, raw) {
  const [width, height] = dimensions(raw, share.cover);
  if (raw.length > 5 * 1024 * 1024 || width !== share.width || height !== share.height) {
    throw new Error('分享封面圖片大小或實際尺寸與記錄不符');
  }
}

export function withShareMetadata(html, route, override) {
  const isDownload = route === 'download/';
  // The source pages supply the existing title, description, and theme where present.
  const text = html.match(/<title>([^<]+)<\/title>/i)?.[1];
  const description = html.match(/<meta name="description" content="([^"]*)"/i)?.[1];
  const color = html.match(/<meta name="theme-color" content="(#[0-9a-f]{6})"/i)?.[1];
  const share = override ?? {
    title: text || 'MofuStudio',
    description: description || (isDownload ? '下載你的專屬桌面夥伴' : 'MofuStudio 官方網站，探索 MofuLink 與 MofuKiki。'),
    brand: 'MofuStudio',
    color: color || '#f8edf5'
  };
  const openGraph = {
    title: share.title, description: share.description, site_name: share.brand,
    url: new URL(route, officialBase).href, type: 'website', locale: 'zh_TW'
  };
  const twitter = { card: 'summary_large_image', title: share.title, description: share.description };
  if (share.cover) {
    const image = new URL(share.cover, officialBase).href;
    const alt = share.title + '分享封面';
    Object.assign(openGraph, { image, 'image:width': share.width, 'image:height': share.height, 'image:alt': alt });
    Object.assign(twitter, { image, 'image:alt': alt });
  }
  const tags = (namespace, attr, values) => Object.entries(values).map(([key,value]) =>
    `  <meta ${attr}="${namespace}:${key}" content="${safe(value)}">`);
  const lines = [
    ...tags('og', 'property', openGraph), ...tags('twitter', 'name', twitter),
    `  <meta name="theme-color" content="${safe(share.color)}">`
  ];
  return html.replace(metaPattern, '').replace(/<\/head>/i, () => '\n' + lines.join('\n') + '\n</head>');
}

export function withFavicon(html, route, icon) {
  if (!icon) return html;
  const prefix = '../'.repeat(route.split('/').filter(Boolean).length);
  const tag = `  <link rel="icon" href="${safe(prefix + icon)}">`;
  return html.replace(/<\/head>/i, () => tag + '\n</head>');
}
