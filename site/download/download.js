import {loadExperience,renderSmartScreen} from '../assets/experience.js';
import {applyAppearance} from '../assets/appearance.js';
const root=new URL('../',import.meta.url);
const officialSite='https://pipopa7887030.github.io/MofuStudio-Website/';
const get=async path=>{const r=await fetch(new URL(path,root),{cache:'no-store'});if(!r.ok)throw Error(path);return r.json()};
const el=(tag,cls,...children)=>{const n=document.createElement(tag);n.className=cls;n.append(...children.filter(child=>child!=null));return n};
const safe=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};
const anchor=(label,href,cls='')=>{const a=el('a',cls,label);a.href=href;return a};
const mediaURL=path=>/^media\/[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(path||'') ? new URL(path,root).href : '';
const logo=(path,alt)=>{const n=el('img','dc-logo');n.alt=alt;const src=mediaURL(path);if(src)n.src=src;return n};
const disabled=label=>{const n=el('span','button',label);n.setAttribute('aria-disabled','true');return n};
const downloadSlots=[['installer','安裝版'],['portable','免安裝版']];
const download=(asset,label,cls)=>{
 const href=asset?.published && (safe(asset.url)||safe(asset.googleDriveUrl));
 return href?anchor(label+(asset.size?' · '+asset.size:''),href,cls):null;
};
const backupDownload=asset=>{
 return asset?.published ? safe(asset.googleDriveUrl) : '';
};
try{
 const [config,data]=await Promise.all([get('data/site-config.json'),get('data/download-center.json'+new URL(import.meta.url).search)]);
 const icon=mediaURL(data.sharePreview?.favicon || config.linkLogo);
 if(icon&&!document.querySelector('link[rel="icon"]')){
   const favicon=el('link','');favicon.rel='icon';favicon.href=icon;document.head.append(favicon);
 }
 try{await applyAppearance(config.appearance)}catch{}
 const brand=document.querySelector('#studio-logo');brand.src=logo(config.studioLogo,'MofuStudio').src;
 const cards=data.products.filter(p=>p.published).map(p=>{
 const releases=p.status==='released'?p.releases.filter(r=>r.published):[];
 const latest=releases.find(r=>r.id===p.latestReleaseId);
 const card=el('article','dc-card '+(p.id==='mofukiki'?'kiki':''),
  logo(p.logo||config[p.logoKey],p.name),el('h2','',p.name),el('p','dc-meta dc-subtitle',p.subtitle),
  el('div','dc-info',p.system && el('p','dc-meta',p.system),p.description && el('p','dc-meta',p.description)),
  el('p','dc-meta dc-version',latest?'最新正式版本 '+latest.version:(p.status==='development'?'開發中・敬請期待':'尚未發布下載')),
  download(latest?.installer,'下載 '+p.name+' · Windows 安裝版','button')||
    disabled(p.status==='development'?'開發中・敬請期待':'安裝版尚未提供'));
 const portable=download(latest?.portable,'免安裝版下載（ZIP）','dc-portable');
 if(portable) card.append(portable);
 else if(p.status!=='development') card.append(el('span','dc-portable','免安裝版（尚未提供）'));
 const backupLinks=downloadSlots.flatMap(([slot,label])=>{
  const href=backupDownload(latest?.[slot]);
  return href?[anchor(label,href)]:[];
 });
 if(backupLinks.length) {
  card.append(el('details','dc-backups',el('summary','','備用下載（Google Drive）'),
    el('div','dc-backup-links',...backupLinks)));
 }
 const history=el('details','dc-history',el('summary','','歷史版本'));
 const list=el('ul','');
 for(const r of releases) {
  const item=el('li','',r.version+' '+(r.date||''));
  for(const [slot,label] of downloadSlots) {
   const asset=r[slot];
   const link=download(asset,label,'');
   if(link) item.append(' · ',link);
   const backup=backupDownload(asset);
   if(backup && safe(asset.url) && safe(asset.url)!==backup) item.append(' · ',anchor(label+'備用下載（Google Drive）',backup,'dc-history-backup'));
  }
  if(r.notes?.length) item.append(el('ul','',...r.notes.map(note=>el('li','',note))));
  list.append(item);
 }
 history.append(releases.length?list:el('p','dc-meta','尚無公開版本'));
 const links=el('div','dc-links');
 if(p.id==='mofulink') links.append(anchor('使用指南',new URL('mofulink/guide/',officialSite).href));
 if(['mofulink','mofukiki'].includes(p.id)) links.append(anchor('產品介紹',new URL(p.id+'/',officialSite).href));
 card.append(history,links);
 return card;
 });document.querySelector('#products').replaceChildren(...cards);
}catch(e){document.querySelector('#products').textContent='暫時無法載入下載資訊，請稍後重新整理。';console.error(e)}
const faq=renderSmartScreen((await loadExperience(root,new URL(import.meta.url).search).catch(()=>null))?.faq);
if(faq)document.querySelector('.dc-main').append(faq);

try {
 const {releases} = await get('data/changelog.json'+new URL(import.meta.url).search);
 const published = releases.filter(item=>item.published).sort((a,b)=>
  (a.order ?? Infinity) - (b.order ?? Infinity) || b.date.localeCompare(a.date) ||
  b.version.localeCompare(a.version, undefined, {numeric:true}));
 const items = published.map(release=>{
  const parts = [['新增功能',release.added],['功能改善',release.improved],['錯誤修正',release.fixed]];
  return el('details','dc-release',el('summary','',release.version+' · '+release.title+' · '+release.date),
   ...parts.filter(([,notes])=>notes.length).map(([title,notes])=>el('div','',el('strong','',title),el('ul','',...notes.map(note=>el('li','',note))))));
 });
 document.querySelector('.dc-main').append(el('details','accordion dc-updates',el('summary','','版本更新'),
  el('div','accordion-body',...(items.length?items:[el('p','muted','目前沒有已發布的版本紀錄。')]))));
} catch(error) { console.error(error); }
