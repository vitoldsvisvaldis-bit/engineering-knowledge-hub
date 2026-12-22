document.documentElement.dataset.ekhAppLoaded = "true";
"use strict";
const BASE="/engineering-knowledge-hub/";
const MAX_SNAPSHOT_BYTES=2_000_000;
const NOTE_PATHS=["wiki/Start-here.md","wiki/Architecture.md","wiki/Research-workflow.md","wiki/Private-vault.md"];
const state={notes:[],repositories:[],files:[],relationships:[],tabs:[],activeId:null,activeDocument:null,searchItems:[],searchIndex:0,searchMatches:[],readingMode:false};
const $=s=>document.querySelector(s);
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const noteId=n=>"note:"+n.path, repoId=r=>"repo:"+r.owner+"/"+r.name, fileId=f=>"file:"+f.owner+"/"+f.repo+"/"+f.path;
const byId=id=>state.tabs.find(t=>t.id===id);
function setStatus(s){$("#document-status").textContent=s;}
async function loadJSON(path){const r=await fetch(new URL(path,document.baseURI),{cache:"no-store"});if(!r.ok)throw new Error(path+" HTTP "+r.status);return r.json();}
async function loadText(path){const r=await fetch(new URL(path,document.baseURI),{cache:"no-cache"});if(!r.ok)throw new Error(path+" HTTP "+r.status);return r.text();}
function noteTitle(n){const m=n.content.match(/^---\s*[\s\S]*?^title:\s*["']?(.+?)["']?\s*$/m);return m?m[1]:n.path.split("/").pop().replace(/\.md$/i,"").replace(/[-_]/g," ");}
function stripFrontMatter(s){return s.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/,"");}
function slug(s){return String(s).toLowerCase().trim().replace(/[^\p{L}\p{N}\s-]/gu,"").replace(/\s+/g,"-");}
function safeHref(s){try{const u=new URL(s,document.baseURI);return ["http:","https:","mailto:"].includes(u.protocol)?u.href:"#";}catch(_){return "#";}}
function inlineMarkdown(s){
 const tokens=[];let v=esc(s);
 v=v.replace(/\[\[([^\]]+)\]\]/g,(_,target)=>{const i=tokens.push('<button type="button" class="wiki-link" data-target="'+esc(target.trim())+'">'+esc(target.split("/").pop().replace(/\.md$/i,"").replace(/[-_]/g," "))+'</button>')-1;return "%%WIKI"+i+"%%";});
 v=v.replace(/\x60([^\x60]+)\x60/g,"<code>$1</code>");
 v=v.replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/\*([^*]+)\*/g,"<em>$1</em>");
 v=v.replace(/\[([^\]]+)\]\(([^)]+)\)/g,(_,label,url)=>'<a href="'+safeHref(url)+'" target="_blank" rel="noopener noreferrer">'+label+"</a>");
 return v.replace(/%%WIKI(\d+)%%/g,(_,i)=>tokens[Number(i)]||"");
}
function renderMarkdown(source){
 const lines=stripFrontMatter(source).replace(/\r\n?/g,"\n").split("\n"),out=[];
 let para=[],list=[],ordered=false,code=[],inCode=false,lang="";
 function fp(){if(para.length){out.push("<p>"+para.map(inlineMarkdown).join("<br>")+"</p>");para=[];}}
 function fl(){if(list.length){const tag=ordered?"ol":"ul";out.push("<"+tag+">"+list.map(x=>"<li>"+inlineMarkdown(x)+"</li>").join("")+"</"+tag+">");list=[];}}
 for(let i=0;i<lines.length;i++){ const line=lines[i];
  if(line.includes("|")&&i+1<lines.length&&/^\s*\|?\s*:?-{3,}/.test(lines[i+1])){fp();fl();const rows=[line,...[]];let j=i+2;while(j<lines.length&&lines[j].includes("|")){rows.push(lines[j]);j++;}const cells=row=>row.trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map(x=>x.trim());const head=cells(rows[0]);const body=rows.slice(1).map(cells);out.push("<table><thead><tr>"+head.map(x=>"<th>"+inlineMarkdown(x)+"</th>").join("")+"</tr></thead><tbody>"+body.map(r=>"<tr>"+head.map((_,k)=>"<td>"+inlineMarkdown(r[k]||"")+"</td>").join("")+"</tr>").join("")+"</tbody></table>");i=j-1;continue;}

  const fence=line.match(/^\s*\x60{3}([\w+-]*)\s*$/);
  if(fence&&!inCode){fp();fl();inCode=true;lang=fence[1];code=[];continue;}
  if(/^\s*\x60{3}\s*$/.test(line)&&inCode){out.push('<pre><code class="language-'+esc(lang)+'">'+esc(code.join("\n"))+"</code></pre>");inCode=false;continue;}
  if(inCode){code.push(line);continue;}
  if(!line.trim()){fp();fl();continue;}
  const h=line.match(/^(#{1,4})\s+(.+)$/);
  if(h){fp();fl();const n=h[1].length,id=slug(h[2]);out.push("<h"+n+' id="'+esc(id)+'">'+inlineMarkdown(h[2])+"</h"+n+">");continue;}
  const u=line.match(/^\s*[-*+]\s+(.+)$/),o=line.match(/^\s*\d+[.)]\s+(.+)$/);
  if(u||o){fp();const next=!!o;if(list.length&&ordered!==next)fl();ordered=next;list.push((u||o)[1]);continue;}
  const q=line.match(/^\s*>\s?(.*)$/);
  if(q){fp();fl();out.push("<blockquote><p>"+inlineMarkdown(q[1])+"</p></blockquote>");continue;}
  if(/^\s*---+\s*$/.test(line)){fp();fl();out.push("<hr>");continue;}
  para.push(line);
 }
 fp();fl();if(inCode)out.push("<pre><code>"+esc(code.join("\n"))+"</code></pre>");
 return out.join("\n");
}
function bytes(n){if(n==null)return "size n/a";if(n<1024)return n+" B";if(n<1048576)return (n/1024).toFixed(1)+" KB";return (n/1048576).toFixed(2)+" MB";}
function renderNote(n){return '<article class="document"><div class="doc-eyebrow"><span class="doc-kind">WIKI NOTE</span><span>·</span><span>Hub-managed Markdown</span></div><h1>'+esc(noteTitle(n))+'</h1><div class="doc-meta"><span class="meta-chip">Markdown</span><span class="meta-chip">'+esc(n.path)+'</span><span class="meta-chip">Versioned in EKH</span></div>'+renderMarkdown(n.content)+'<div class="doc-footer">Wiki page · '+esc(n.path)+' · Versioned in the EKH repository</div></article>';}
function rawFileUrl(f){
 const path=String(f.path||"").split("/").map(encodeURIComponent).join("/");
 return "https://raw.githubusercontent.com/"+encodeURIComponent(f.owner)+"/"+encodeURIComponent(f.repo)+"/"+encodeURIComponent(f.source_commit)+"/"+path;
}
function snapshotUrl(file){
 if(!file||!file.content_available||!file.content_url)return null;
 try{
  const root=new URL(BASE,location.origin),url=new URL(String(file.content_url).replace(/^\/+/,""),root),contentRoot=new URL("content/",root);
  if(url.origin!==root.origin||!url.pathname.startsWith(contentRoot.pathname)||url.search||url.hash)return null;
  return url;
 }catch(_){return null;}
}
function contentUrl(file){
 const snapshot=snapshotUrl(file);
 if(snapshot)return snapshot;
 try{return new URL(rawFileUrl(file));}catch(_){return null;}
}
function sourceUrlForRedirect(target,file){
 const url=target instanceof URL?new URL(target.href):new URL(target);
 if(url.username||url.password||url.search)throw new Error("Redirect contains credentials or query parameters");
 const root=new URL(BASE,location.origin),contentRoot=new URL("content/",root);
 if(url.origin===root.origin&&url.pathname.startsWith(contentRoot.pathname)){
  const relative=url.pathname.slice(contentRoot.pathname.length);
  const parts=relative.split("/").map(part=>decodeURIComponent(part));
  if(parts.length<4||parts[0]!==String(file.owner)||parts[1]!==String(file.repo)||parts[2]!==String(file.source_commit))throw new Error("Redirect leaves the indexed source repository or commit");
  const sourcePath=parts.slice(3).join("/");
  if(!sourcePath||parts.slice(3).some(part=>!part||part==="."||part===".."))throw new Error("Redirect resolves to an invalid source path");
  const indexed=state.files.find(item=>item.owner===file.owner&&item.repo===file.repo&&item.path===sourcePath);
  const snapshot=indexed?snapshotUrl(indexed):null;
  const resolved=snapshot||new URL(rawFileUrl({...file,path:sourcePath}));
  resolved.hash=url.hash;
  return resolved;
 }
 const upstreamRoot=new URL("https://raw.githubusercontent.com/"+encodeURIComponent(file.owner)+"/"+encodeURIComponent(file.repo)+"/"+encodeURIComponent(file.source_commit)+"/");
 if(url.origin===upstreamRoot.origin&&url.pathname.startsWith(upstreamRoot.pathname))return url;
 throw new Error("Redirect is outside the same public repository and pinned commit");
}
function isActiveFile(file){return !!(state.activeDocument&&state.activeDocument.type==="file"&&state.activeDocument.item&&fileId(state.activeDocument.item)===fileId(file));}
function setFileStatus(file,message){if(isActiveFile(file))setStatus(message);}
function sourceLink(file){return '<a href="'+esc(rawFileUrl(file))+'" target="_blank" rel="noopener noreferrer">Open upstream source ↗</a>';}
function renderFile(f){
 const ext=String(f.extension||"").toLowerCase(),resolved=contentUrl(f),url=resolved?resolved.href:"";
 const isHtml=(ext==="html"||ext==="htm")&&!!url;
 const textExtensions=["md","mdx","markdown","txt","rst","adoc","csv","tsv","json","jsonl","yaml","yml","toml","xml","ini","conf","css","js","mjs","ts","tsx","jsx","py","c","h","cpp","hpp","rs","go","ino","sol","sh","bat","scad","obj","mtl"];
 const isImage=["png","jpg","jpeg","gif","webp","avif"].includes(ext);
 let body=!url?'<div class="empty-state">A pinned upstream source URL could not be constructed.</div>':
  isHtml?'<div class="html-preview-tools"><div class="html-mode-switch" role="group" aria-label="HTML view"><button class="html-mode active" type="button" data-html-mode="preview">Preview</button><button class="html-mode" type="button" data-html-mode="source">Source</button></div><span class="html-preview-state" id="html-preview-state">Loading page…</span></div><iframe id="html-preview-frame" class="viewer-frame html-preview-frame" sandbox="allow-scripts allow-forms allow-popups" title="Rendered page: '+esc(f.path)+'"></iframe><pre id="html-source-panel" class="html-source-panel" hidden><code id="html-source-code">Loading HTML source…</code></pre>':
  ext==="svg"?'<div class="svg-preview-stage"><img src="'+esc(url)+'" alt="'+esc(f.path)+'"></div><details class="source-details"><summary>SVG source</summary><pre><code id="source-file-content">Loading SVG source…</code></pre></details>':
  isImage?'<img src="'+esc(url)+'" alt="'+esc(f.path)+'">':
  ext==="pdf"?'<iframe class="viewer-frame" src="'+esc(url)+'" title="'+esc(f.path)+'"></iframe>':
  textExtensions.includes(ext)?'<pre id="source-file-content"><code>Loading source content…</code></pre>':
  '<div class="empty-state">Inline preview is not available for this file type. Use the authoritative repository source link below.</div>';
 return '<article class="document"><div class="doc-eyebrow"><span class="doc-kind">'+esc(f.category)+'</span><span>·</span><span>Commit-pinned source artifact</span></div><h1>'+esc(f.path.split("/").pop())+'</h1><p class="doc-description">'+esc(f.path)+'</p><div class="doc-meta"><span class="meta-chip">'+esc(f.owner+"/"+f.repo)+'</span><span class="meta-chip">'+esc(ext||"no extension")+'</span><span class="meta-chip">'+esc(bytes(f.size_bytes))+'</span><span class="meta-chip">'+(snapshotUrl(f)?"Published snapshot":"On-demand source")+'</span></div>'+body+'<div class="doc-footer">Read-only content · upstream Git repository remains authoritative. '+sourceLink(f)+'</div></article>';
}
function htmlRedirectTarget(source){
 const meta=source.match(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["'][^"']*?url\s*=\s*([^;"']+)/i);
 if(meta)return meta[1].trim();
 const script=source.match(/\blocation\.replace\(\s*["']([^"']+)["']\s*\)/i);
 return script?script[1].trim():null;
}
function normalizeHtmlPreviewSource(source){
 const html=source.match(/<html\b[^>]*>/i),lower=source.toLowerCase(),close=lower.indexOf("</style>");
 const style=lower.indexOf("<style");
 if(!html||close<=html.index||style>=0&&style<close)return {html:source,repaired:false};
 const start=html.index+html[0].length,prefix=source.slice(start,close);
 const meta=[...prefix.matchAll(/<meta\b[^>]*>/gi)].map(x=>x[0]).join("");
 const title=(prefix.match(/<title\b[^>]*>[\s\S]*?<\/title>/i)||[])[0]||"";
 const css=prefix.replace(/<meta\b[^>]*>/gi,"").replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi,"").trim();
 const head="<head>"+meta+title+"<style>"+css+"</style></head>";
 return {html:source.slice(0,start)+head+source.slice(close+8),repaired:true};
}
async function loadHtmlPreview(f){
 const frame=$("#html-preview-frame"),code=$("#html-source-code"),stateNode=$("#html-preview-state");
 if(!frame||!code)return;
 try{
  const resolved=contentUrl(f);
  if(!resolved)throw new Error("No valid source URL is available");
  if(Number(f.size_bytes||0)>MAX_SNAPSHOT_BYTES)throw new Error("HTML exceeds the 2 MB preview limit");
  const fetchHtml=async url=>{
   const response=await fetch(url,{mode:"cors",credentials:"omit",cache:"no-store"});
   if(!response.ok)throw new Error("HTTP "+response.status+" while loading "+new URL(url).pathname.split("/").pop());
   const text=await response.text();
   if(new Blob([text]).size>MAX_SNAPSHOT_BYTES)throw new Error("HTML exceeds the 2 MB preview limit");
   return text;
  };
  let previewUrl=resolved,previewSource=await fetchHtml(resolved.href),redirected=false;
  if(!frame.isConnected||!code.isConnected)return;
  code.textContent=previewSource;
  const visited=new Set([previewUrl.origin+previewUrl.pathname]);
  for(let depth=0;depth<5;depth++){
   const redirect=htmlRedirectTarget(previewSource);
   if(!redirect)break;
   if(depth===4)throw new Error("HTML redirect chain exceeds five documents");
   const next=sourceUrlForRedirect(new URL(redirect,previewUrl.href),f);
   const key=next.origin+next.pathname;
   if(visited.has(key))throw new Error("Circular HTML redirect detected");
   visited.add(key);
   previewUrl=next;
   previewSource=await fetchHtml(previewUrl.href);
   redirected=true;
   if(!frame.isConnected||!code.isConnected)return;
  }
  if(htmlRedirectTarget(previewSource))throw new Error("HTML redirect chain was not fully resolved");
  const normalized=normalizeHtmlPreviewSource(previewSource);
  previewSource=normalized.html;
  const baseTag='<base href="'+previewUrl.href.replace(/"/g,"%22").replace(/[^\x20-\x7E]/g,c=>encodeURIComponent(c))+'">';
  if(/<head(?:\s[^>]*)?>/i.test(previewSource))previewSource=previewSource.replace(/<head(?:\s[^>]*)?>/i,m=>m+baseTag);
  else previewSource=baseTag+previewSource;
  const resizeScript='<script>(()=>{const report=()=>{const h=Math.min(Math.max(document.documentElement.scrollHeight,document.body?document.body.scrollHeight:0),15000);parent.postMessage({type:"ekh-preview-height",height:h},"*");};const ro=new ResizeObserver(report);ro.observe(document.documentElement);if(document.body)ro.observe(document.body);const mo=new MutationObserver(()=>requestAnimationFrame(report));mo.observe(document.documentElement,{attributes:true,childList:true,subtree:true,characterData:true});window.addEventListener("load",report);window.addEventListener("resize",report);requestAnimationFrame(report);setTimeout(report,250);setTimeout(report,900);})();</scr'+'ipt>';
  const widgetName=String(f.path||"").split("/").pop();
  const initialModule=widgetName==="widget_ddf92369-f8a3-43c7-8e5b-8f9096c6ecb3.html"?"lighting":widgetName==="widget_f6456780-e6ab-4678-af2f-4ae0afdb8312.html"?"climate":null;
  const moduleScript=initialModule?'<script>window.addEventListener("load",()=>{const tab=document.querySelector(\'[data-open-module="'+initialModule+'"]\');if(tab)tab.click();});</scr'+'ipt>':"";
  const lower=previewSource.toLowerCase(),bodyEnd=lower.lastIndexOf("</body>");
  if(bodyEnd>=0)previewSource=previewSource.slice(0,bodyEnd)+resizeScript+moduleScript+previewSource.slice(bodyEnd);
  else previewSource+=resizeScript+moduleScript;
  if(frame._ekhResizeHandler)window.removeEventListener("message",frame._ekhResizeHandler);
  frame._ekhResizeHandler=e=>{
   if(e.source!==frame.contentWindow||!e.data||e.data.type!=="ekh-preview-height")return;
   const h=Number(e.data.height);
   if(Number.isFinite(h)&&h>0){
    frame.style.setProperty("height",Math.max(360,Math.min(h,15000))+"px","important");
    frame.style.setProperty("max-height","none","important");
    const active=byId(state.activeId),pane=$("#document-content");
    if(active&&pane&&active.type==="file"&&fileId(active.ref)===fileId(f)&&active.scrollTop>0){requestAnimationFrame(()=>{pane.scrollTop=active.scrollTop;});}
   }
  };
  window.addEventListener("message",frame._ekhResizeHandler);
  frame.srcdoc=previewSource;
  const notes=[redirected?"redirect chain resolved":null,normalized.repaired?"malformed head/style wrapper repaired for preview":null].filter(Boolean);
  if(stateNode)stateNode.textContent="Preview ready · isolated"+(notes.length?" · "+notes.join(" · "):"");
  setFileStatus(f,(snapshotUrl(f)?"Snapshot":"Upstream source")+" loaded · "+bytes(new Blob([previewSource]).size)+(redirected?" · redirect chain resolved":"")+(normalized.repaired?" · HTML wrapper repaired":""));
 }catch(e){
  if(frame.isConnected&&stateNode)stateNode.innerHTML='Preview unavailable: '+esc(e.message)+' · '+sourceLink(f);
  if(code.isConnected)code.textContent="Unable to load HTML source: "+e.message;
  setFileStatus(f,"HTML preview failed · "+e.message);
 }
}
async function loadFileBody(f){
 const ext=String(f.extension||"").toLowerCase();
 if(["png","jpg","jpeg","gif","webp","avif","pdf","html","htm"].includes(ext))return;
 const target=$("#source-file-content");
 if(!target||!target.isConnected)return;
 const textExtensions=["svg","md","mdx","markdown","txt","rst","adoc","csv","tsv","json","jsonl","yaml","yml","toml","xml","ini","conf","css","js","mjs","ts","tsx","jsx","py","c","h","cpp","hpp","rs","go","ino","sol","sh","bat","scad","obj","mtl"];
 if(!textExtensions.includes(ext))return;
 const resolved=contentUrl(f);
 if(!resolved){target.outerHTML='<div class="snapshot-error">No valid source URL is available. '+sourceLink(f)+'</div>';return;}
 if(Number(f.size_bytes||0)>MAX_SNAPSHOT_BYTES){target.outerHTML='<div class="snapshot-error">File exceeds the 2 MB inline-viewer limit. '+sourceLink(f)+'</div>';setFileStatus(f,"Inline view limit · open upstream source");return;}
 try{
  const r=await fetch(resolved.href,{mode:"cors",credentials:"omit",cache:"no-store"});
  if(!r.ok)throw new Error("HTTP "+r.status);
  const source=await r.text();
  if(new Blob([source]).size>MAX_SNAPSHOT_BYTES)throw new Error("Downloaded content exceeds the 2 MB inline-viewer limit");
  if(!target.isConnected)return;
  if(["md","mdx","markdown"].includes(ext)){
   target.parentElement.outerHTML='<div class="document markdown-source">'+renderMarkdown(source)+'</div>';
   if(isActiveFile(f))renderContext(state.activeDocument);
  }else target.textContent=source;
  setFileStatus(f,(snapshotUrl(f)?"Snapshot":"Upstream source")+" loaded · "+bytes(new Blob([source]).size)+" · source commit "+String(f.source_commit||"").slice(0,12));
 }catch(e){
  if(target.isConnected)target.outerHTML='<div class="snapshot-error">Source unavailable: '+esc(e.message)+' · '+sourceLink(f)+'</div>';
  setFileStatus(f,"Source load failed · "+e.message);
 }
}
function renderHome(){
 const cards=state.notes.map(n=>'<button class="home-card" type="button" data-open-note="'+esc(n.path)+'"><span class="card-kicker">WIKI NOTE</span><h3>'+esc(noteTitle(n))+'</h3><p>'+esc(n.path)+'</p></button>').join("");
 const repos=state.repositories.slice(0,6).map(r=>'<button class="repo-row" type="button" data-open-repo="'+esc(repoId(r))+'"><span class="repo-icon">◫</span><span class="repo-row-main"><strong>'+esc(r.owner+"/"+r.name)+'</strong><span>'+Number(r.files||0).toLocaleString()+' indexed paths · '+Number(r.directories||0).toLocaleString()+' directories</span></span><span class="repo-row-count">↗</span></button>').join("");
 return '<article class="document"><div class="doc-eyebrow"><span class="doc-kind">ENGINEERING WORKSPACE</span><span>·</span><span>Public knowledge index</span></div><h1>Engineering Knowledge Hub</h1><p class="doc-description">A connected engineering notebook for research, system architecture, code, documentation, models and validation evidence. Source repositories remain authoritative.</p><div class="overview-card"><div class="overview-stat"><strong>'+state.repositories.length+'</strong><span>Verified public repositories</span></div><div class="overview-stat"><strong>'+state.files.length.toLocaleString()+'</strong><span>Indexed file records</span></div><div class="overview-stat"><strong>'+state.files.filter(x=>x.content_available).length.toLocaleString()+'</strong><span>Readable snapshots</span></div><div class="overview-stat"><strong>'+state.notes.length+'</strong><span>Wiki notes</span></div></div><div class="callout"><div class="callout-title">Publication boundary</div><p>Only explicitly registered repositories verified as public during the build are included. Private sources are excluded. Source content is read-only and pinned to a Git commit.</p></div><section class="home-section"><div class="home-section-title"><h2>Knowledge notebook</h2><button type="button" data-view="notes">Browse notes →</button></div><div class="home-grid">'+cards+'</div></section><section class="home-section"><div class="home-section-title"><h2>Public repositories</h2><button type="button" data-view="repositories">View all →</button></div><div class="repo-list">'+repos+'</div></section><div class="doc-footer">Catalog generated from verified public GitHub sources. This Hub is an index and study interface, not a replacement for upstream repositories.</div></article>';
}
function renderNotes(){return '<article class="document"><div class="doc-eyebrow"><span class="doc-kind">KNOWLEDGE PAGES</span></div><h1>Wiki notes</h1><p class="doc-description">Curated engineering context, architecture decisions and research methodology maintained alongside the public index.</p><div class="home-grid">'+state.notes.map(n=>'<button class="home-card" type="button" data-open-note="'+esc(n.path)+'"><span class="card-kicker">WIKI NOTE</span><h3>'+esc(noteTitle(n))+'</h3><p>'+esc(n.path)+'</p></button>').join("")+'</div></article>';}
function renderRepositories(){return '<article class="document"><div class="doc-eyebrow"><span class="doc-kind">SOURCE REGISTRY</span></div><h1>Repositories</h1><p class="doc-description">Verified-public GitHub repositories registered in this deployment.</p><div class="repo-list">'+state.repositories.map(r=>'<button class="repo-row" type="button" data-open-repo="'+esc(repoId(r))+'"><span class="repo-icon">◫</span><span class="repo-row-main"><strong>'+esc(r.owner+"/"+r.name)+'</strong><span>'+Number(r.files||0).toLocaleString()+' files · '+Number(r.directories||0).toLocaleString()+' directories · '+esc(r.default_branch||"default branch")+'</span></span><span class="repo-row-count">Open →</span></button>').join("")+'</div></article>';}
function renderFiles(){return '<article class="document"><div class="doc-eyebrow"><span class="doc-kind">ARTIFACT INDEX</span></div><h1>Indexed files</h1><p class="doc-description">Commit-pinned files discovered in public repositories.</p><div class="repo-list">'+state.files.map((f,i)=>'<button class="repo-row" type="button" data-open-file-index="'+i+'"><span class="repo-icon">▧</span><span class="repo-row-main"><strong>'+esc(f.path)+'</strong><span>'+esc(f.owner+"/"+f.repo)+' · '+esc(f.category)+' · '+esc(bytes(f.size_bytes))+'</span></span><span class="repo-row-count">'+(f.content_available?"Snapshot":"Metadata")+'</span></button>').join("")+'</div></article>';}
function renderRepository(r){
 const files=state.files.filter(f=>f.owner===r.owner&&f.repo===r.name);
 const rows=files.slice(0,160).map(f=>'<button class="repo-row" type="button" data-open-file-index="'+state.files.indexOf(f)+'"><span class="repo-icon">▧</span><span class="repo-row-main"><strong>'+esc(f.path)+'</strong><span>'+esc(f.category)+' · '+esc(bytes(f.size_bytes))+'</span></span><span class="repo-row-count">'+(f.content_available?"Read":"Indexed")+'</span></button>').join("");
 return '<article class="document"><div class="doc-eyebrow"><span class="doc-kind">PUBLIC REPOSITORY</span><span>·</span><span>'+esc(r.default_branch||"default branch")+'</span></div><h1>'+esc(r.owner+"/"+r.name)+'</h1><p class="doc-description">Repository inventory at the indexed source revision. The upstream GitHub repository remains authoritative.</p><div class="doc-meta"><span class="meta-chip">'+Number(r.files||0).toLocaleString()+' files</span><span class="meta-chip">'+Number(r.directories||0).toLocaleString()+' directories</span><span class="meta-chip">Verified public</span></div><div class="callout"><div class="callout-title">Source identity</div><p>Tree SHA: <code>'+esc(r.tree_sha||"unavailable")+'</code></p><p>Commit SHA: <code>'+esc(r.commit_sha||"unavailable")+'</code></p><p><a href="https://github.com/'+encodeURIComponent(r.owner)+'/'+encodeURIComponent(r.name)+'" target="_blank" rel="noopener noreferrer">Open upstream repository ↗</a></p></div><h2>Indexed files ('+files.length+')</h2><div class="repo-list">'+(rows||'<div class="empty-state">No file records found.</div>')+'</div>'+(files.length>160?'<p class="muted-small">Showing first 160 entries. Use global search for other paths.</p>':"")+'</article>';
}
function findNote(target){
 const c=target.replace(/^wiki:/,"").replace(/^wiki\//,"").replace(/\.md$/i,"").toLowerCase();
 return state.notes.find(n=>n.path.replace(/^wiki\//,"").replace(/\.md$/i,"").toLowerCase()===c||noteTitle(n).toLowerCase()===c);
}
function openTarget(target){
 const v=target.trim();
 if(v.startsWith("wiki/")||v.startsWith("wiki:")){const n=findNote(v);if(n)openNote(n);else setStatus("Wiki target not found: "+v);return;}
 if(v.startsWith("repo:")){const k=v.slice(5),r=state.repositories.find(x=>x.owner+"/"+x.name===k);if(r)openRepository(r);else setStatus("Repository not in public index: "+k);return;}
 if(v.startsWith("file:")){const k=v.slice(5),f=state.files.find(x=>x.owner+"/"+x.repo+"/"+x.path===k);if(f)openFile(f);else setStatus("File not in public index: "+k);return;}
 const n=findNote(v);if(n)openNote(n);else setStatus("Unresolved wiki link: "+v);
}
function createTab(id,title,type,ref){const pane=$("#document-content"),current=byId(state.activeId);if(current&&pane)current.scrollTop=pane.scrollTop;let t=state.tabs.find(x=>x.id===id);if(!t){t={id,title,type,ref,scrollTop:0};state.tabs.push(t);}state.activeId=id;return t;}
function sourceField(label,value){return '<div class="source-field"><span>'+esc(label)+'</span><strong>'+esc(value||"Not recorded")+'</strong></div>';}
function backlinksFor(d){
 if(!d||d.type!=="note")return [];
 const path=d.note.path.replace(/^wiki\//,"").replace(/\.md$/i,"").toLowerCase(),title=noteTitle(d.note).toLowerCase();
 return state.notes.filter(n=>n.path!==d.note.path&&(n.content.match(/\[\[([^\]]+)\]\]/g)||[]).some(raw=>{const x=raw.slice(2,-2).trim().replace(/^wiki\//,"").replace(/\.md$/i,"").toLowerCase();return x===path||x===title;}));
}
function renderGraph(d,backlinks){
 if(!d||d.type!=="note"||!backlinks.length){$("#knowledge-map").innerHTML='<div class="graph-empty">No explicit incoming relationships. Links are not inferred.</div>';return;}
 const nodes=backlinks.slice(0,3),pos=[[22,18],[218,18],[22,104]],cx=120,cy=61;let s='<svg class="graph-svg" viewBox="0 0 240 125" role="img" aria-label="Backlink map">';
 nodes.forEach((n,i)=>s+='<line class="graph-edge" x1="'+cx+'" y1="'+cy+'" x2="'+pos[i][0]+'" y2="'+pos[i][1]+'"/>');
 s+='<rect class="graph-node" x="83" y="46" width="74" height="30" rx="6"/><text class="graph-text" x="120" y="64" text-anchor="middle">Current note</text>';
 nodes.forEach((n,i)=>{const p=pos[i];s+='<rect class="graph-node" x="'+(p[0]-19)+'" y="'+(p[1]-10)+'" width="78" height="24" rx="5"/><text class="graph-text" x="'+(p[0]+20)+'" y="'+(p[1]+5)+'" text-anchor="middle">'+esc(noteTitle(n).slice(0,13))+'</text>';});
 $("#knowledge-map").innerHTML=s+"</svg>";
}
function renderContext(d){
 const heads=[...$("#document-content").querySelectorAll("h1[id],h2[id],h3[id],h4[id]")];
 $("#document-outline").innerHTML=heads.length?heads.map(h=>'<button class="outline-link level-'+h.tagName.slice(1)+'" type="button" data-scroll-heading="'+esc(h.id)+'">'+esc(h.textContent)+'</button>').join(""):'<span class="muted-small">No headings in this view</span>';
 const backs=backlinksFor(d);$("#backlink-count").textContent=backs.length;
 $("#backlinks").innerHTML=backs.length?backs.map(n=>'<button class="related-link" type="button" data-open-note="'+esc(n.path)+'">↗ '+esc(noteTitle(n))+'</button>').join(""):'<span class="muted-small">No incoming links recorded</span>';
 if(d&&d.type==="file"){const f=d.item;$("#source-overview").innerHTML=sourceField("Repository",f.owner+"/"+f.repo)+sourceField("Path",f.path)+sourceField("Commit",f.source_commit)+sourceField("Tree SHA",f.source_tree)+sourceField("Blob SHA",f.blob_sha)+sourceField("Size",bytes(f.size_bytes))+sourceField("Snapshot",f.content_available?"Available in public artifact":"Not published")+'<a href="'+esc(f.source_url)+'" target="_blank" rel="noopener noreferrer">Open authoritative source ↗</a>';}
 else if(d&&d.type==="repository"){const r=d.repo;$("#source-overview").innerHTML=sourceField("Repository",r.owner+"/"+r.name)+sourceField("Visibility","Verified public")+sourceField("Default branch",r.default_branch)+sourceField("Commit",r.commit_sha)+sourceField("Tree SHA",r.tree_sha)+'<a href="https://github.com/'+encodeURIComponent(r.owner)+'/'+encodeURIComponent(r.name)+'" target="_blank" rel="noopener noreferrer">Open GitHub repository ↗</a>';}
 else if(d&&d.type==="note"){$("#source-overview").innerHTML=sourceField("Entity type","Wiki note")+sourceField("Storage","EKH repository")+sourceField("Path",d.note.path)+sourceField("Authority","Hub-managed Markdown")+'<a href="https://github.com/vitoldsvisvaldis-bit/engineering-knowledge-hub/blob/main/'+d.note.path+'" target="_blank" rel="noopener noreferrer">Open note source ↗</a>';}
 else $("#source-overview").innerHTML='<span class="muted-small">Select a source artifact to inspect its commit, tree and blob identity.</span>';
 renderGraph(d,backs);
}
function activateDocument(tab,html,d,status){
 state.activeId=tab.id;state.activeDocument=d;$("#document-content").innerHTML=html;
 if(tab.type==="file"){const f=tab.ref;$("#breadcrumbs").innerHTML="<span>Source</span><b>/</b><span>"+esc(f.owner+"/"+f.repo)+"</span><b>/</b><span>"+esc(f.path)+"</span>";}
 else if(tab.type==="repository"){const r=tab.ref;$("#breadcrumbs").innerHTML="<span>Repositories</span><b>/</b><span>"+esc(r.owner)+"</span><b>/</b><span>"+esc(r.name)+"</span>";}
 else $("#breadcrumbs").innerHTML="<span>Workspace</span><b>/</b><span>"+esc(tab.type==="note"?"Wiki":tab.type==="view"?"Workspace":"Source")+"</span><b>/</b><span>"+esc(tab.title)+"</span>";
 setStatus(status||"Ready");renderTabs();renderContext(d);$("#document-content").scrollTop=Number(tab.scrollTop||0);
}
function renderTabs(){
 const label=t=>{if(t.type==="file")return {icon:"▧",sub:t.ref.repo+" · "+t.ref.owner,full:t.ref.path};if(t.type==="repository")return {icon:"◫",sub:t.ref.owner,full:t.ref.owner+"/"+t.ref.name};if(t.type==="note")return {icon:"▤",sub:"WIKI",full:t.ref};return {icon:"⌂",sub:"WORKSPACE",full:t.title};};
 $("#tab-strip").innerHTML=state.tabs.map(t=>{const m=label(t);return '<div class="tab '+(t.id===state.activeId?"active":"")+'" role="presentation"><button class="tab-label" role="tab" aria-selected="'+(t.id===state.activeId)+'" type="button" data-activate-tab="'+esc(t.id)+'" title="'+esc(m.full)+'"><span class="tab-icon" aria-hidden="true">'+m.icon+'</span><span class="tab-copy"><span class="tab-title">'+esc(t.title)+'</span><span class="tab-subtitle">'+esc(m.sub)+'</span></span></button><button class="tab-close" type="button" data-close-tab="'+esc(t.id)+'" aria-label="Close '+esc(m.full)+'" title="Close tab">×</button></div>';}).join("");
}
function openNote(n){const t=createTab(noteId(n),noteTitle(n),"note",n.path);activateDocument(t,renderNote(n),{type:"note",note:n},"Wiki note · Hub-managed Markdown");try{history.replaceState(null,"",BASE+"#"+encodeURIComponent(n.path));}catch(_){}closeMobilePanels();}
function openFile(f){const t=createTab(fileId(f),f.path.split("/").pop(),"file",f);activateDocument(t,renderFile(f),{type:"file",item:f},"Read-only snapshot · source commit "+String(f.source_commit||"").slice(0,12));if(["html","htm"].includes(String(f.extension||"").toLowerCase()))loadHtmlPreview(f);else loadFileBody(f);closeMobilePanels();}
function openRepository(r){const t=createTab(repoId(r),r.name,"repository",r);activateDocument(t,renderRepository(r),{type:"repository",repo:r},"Verified-public repository · "+r.owner+"/"+r.name);closeMobilePanels();}
function renderPrivateVault(){
 return '<article class="document private-vault-page"><div class="doc-eyebrow"><span class="doc-kind">AUTHENTICATED WORKSPACE</span><span>·</span><span>Private sources</span></div><h1>Private Vault</h1><p class="doc-description">Изолированное пространство для приватных GitHub-репозиториев. Публичный каталог и Private Vault не должны смешивать индексы, метаданные или содержимое.</p><div class="vault-status-card"><div class="vault-status-icon">▣</div><div><strong>Подключение не настроено</strong><span>Текущая версия EKH работает как статический GitHub Pages site и не имеет серверного компонента авторизации.</span></div><span class="vault-state">LOCKED</span></div><div class="vault-actions"><a class="vault-action" href="https://github.com/settings/applications" target="_blank" rel="noopener noreferrer">GitHub OAuth applications ↗</a><a class="vault-action secondary" href="https://github.com/vitoldsvisvaldis-bit/engineering-knowledge-hub/blob/main/wiki/Private-vault.md" target="_blank" rel="noopener noreferrer">Vault architecture ↗</a></div><h2>Что требуется для подключения</h2><div class="vault-step-grid"><section class="vault-step"><b>01 · Identity</b><strong>GitHub App / OAuth</strong><p>Пользовательская авторизация с минимальными read-only permissions: Metadata и Contents.</p></section><section class="vault-step"><b>02 · Backend</b><strong>Credential boundary</strong><p>Секреты и access tokens хранятся только на сервере. Никаких токенов в HTML, JS или Pages artifacts.</p></section><section class="vault-step"><b>03 · Private index</b><strong>Isolated storage</strong><p>Отдельные private catalog, cache и search index с проверкой доступа на каждом запросе.</p></section><section class="vault-step"><b>04 · Audit</b><strong>Observable access</strong><p>Явные статусы подключения, срок действия сессии, ошибки доступа и журнал операций без утечки содержимого.</p></section></div><div class="callout"><div class="callout-title">Текущий статус</div><p>Private repository support — NOT IMPLEMENTED. Это не проблема прав доступа в текущем интерфейсе: публичный Pages deployment принципиально не может безопасно использовать токен, который хранится в браузере.</p></div><p>Следующий инженерный этап — отдельный backend для Private Vault. Его можно развернуть отдельно от публичного EKH, не меняя источник истины: GitHub.</p></article>';
}
function renderView(view){
 closeMobilePanels();
 const labels={home:"Overview",notes:"Wiki notes",repositories:"Repositories",files:"Indexed files",private:"Private Vault"};
 const t=createTab("view:"+view,labels[view]||"Overview","view",view);
 const html=view==="home"?renderHome():view==="repositories"?renderRepositories():view==="files"?renderFiles():view==="private"?renderPrivateVault():renderNotes();
 activateDocument(t,html,{type:"view",view},"Workspace view · "+(labels[view]||view));
 document.querySelectorAll(".nav-entry").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
}
function activateTab(id){const t=byId(id);if(!t)return;if(t.type==="note"){const n=state.notes.find(x=>x.path===t.ref);if(n)openNote(n);}else if(t.type==="file")openFile(t.ref);else if(t.type==="repository")openRepository(t.ref);else if(t.type==="view")renderView(t.ref);}
function closeTab(id){const i=state.tabs.findIndex(t=>t.id===id);if(i<0)return;state.tabs.splice(i,1);if(state.activeId===id){const next=state.tabs[Math.max(0,i-1)];if(next)activateTab(next.id);else renderView("home");}else renderTabs();}
function renderNoteTree(){$("#note-count").textContent=state.notes.length;$("#note-tree").innerHTML=state.notes.map(n=>'<button class="tree-item" type="button" data-open-note="'+esc(n.path)+'"><span class="tree-glyph">▤</span><span class="tree-name">'+esc(noteTitle(n))+'</span></button>').join("");}
function renderRepoTree(){
 $("#repo-count").textContent=state.repositories.length;
 $("#repository-tree").innerHTML=state.repositories.map(r=>{
  const key=r.owner+"/"+r.name,items=state.files.filter(f=>f.owner===r.owner&&f.repo===r.name);
  const children=items.slice(0,80).map(f=>'<button class="tree-item" type="button" data-open-file-index="'+state.files.indexOf(f)+'" title="'+esc(f.path)+'"><span class="tree-glyph">·</span><span class="tree-name">'+esc(f.path)+'</span></button>').join("");
  return '<div class="repo-tree-group"><button class="tree-item repo-tree-toggle" type="button" data-toggle-repo="'+esc(key)+'"><span class="tree-toggle">▸</span><span class="tree-glyph">◫</span><span class="tree-name">'+esc(r.name)+'</span><span class="nav-count">'+items.length+'</span></button><div class="tree-nested" data-repo-children="'+esc(key)+'"><button class="tree-item" type="button" data-open-repo="'+esc(repoId(r))+'"><span class="tree-glyph">↗</span><span class="tree-name">Repository overview</span></button>'+children+(items.length>80?'<span class="tree-loading">First 80 files · use search for more</span>':"")+'</div></div>';
 }).join("")||'<div class="tree-loading">No public repositories.</div>';
}
function buildSearchIndex(){
 state.searchItems=[];
 state.notes.forEach(n=>state.searchItems.push({id:noteId(n),title:noteTitle(n),detail:n.path,body:stripFrontMatter(n.content).toLowerCase(),type:"Wiki note",kind:"note",ref:n}));
 state.repositories.forEach(r=>state.searchItems.push({id:repoId(r),title:r.owner+"/"+r.name,detail:"Public repository · "+r.files+" files",type:"Repository",kind:"repository",ref:r}));
 state.files.forEach((f,i)=>state.searchItems.push({id:fileId(f),title:f.path,detail:f.owner+"/"+f.repo+" · "+f.category,type:"File",kind:"file",ref:f,index:i}));
}
function search(q){
 q=q.trim().toLowerCase();if(!q)return [];
 return state.searchItems.map(x=>{const a=x.title.toLowerCase(),b=x.detail.toLowerCase(),body=x.body||"";const score=a===q?100:a.startsWith(q)?60:a.includes(q)?35:b.includes(q)?10:body.includes(q)?15:0;return {x,score};}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.x.title.localeCompare(b.x.title)).slice(0,60).map(x=>x.x);
}
function renderSearchResults(q){
 const results=search(q);state.searchMatches=results;state.searchIndex=0;
 $("#search-results").innerHTML=results.length?results.map((x,i)=>'<button class="search-result '+(i===0?"selected":"")+'" type="button" data-search-index="'+i+'"><span class="search-result-icon">'+(x.kind==="note"?"▤":x.kind==="repository"?"◫":"▧")+'</span><span class="search-result-text"><strong>'+esc(x.title)+'</strong><span>'+esc(x.detail)+'</span></span><span class="search-result-type">'+esc(x.type)+'</span></button>').join(""):'<div class="search-hint">'+(q.trim()?"No matching notes, repositories or indexed file paths.":"Search notes, repository names and indexed file paths.")+'</div>';
}
function openSearch(){ $("#search-overlay").hidden=false;$("#overlay-search").value=$("#global-search").value;renderSearchResults($("#overlay-search").value);$("#overlay-search").focus();}
function closeSearch(){$("#search-overlay").hidden=true;$("#global-search").value=$("#overlay-search").value;}
function openSearchResult(i){const x=state.searchMatches[i];if(!x)return;closeSearch();if(x.kind==="note")openNote(x.ref);else if(x.kind==="repository")openRepository(x.ref);else openFile(x.ref);}
async function init(){
 try{
  const [repos,files,rels]=await Promise.all([loadJSON("catalog/repositories.json?v=20261221-14"),loadJSON("catalog/files.json?v=20261221-14"),loadJSON("catalog/relationships.json?v=20261221-14").catch(()=>({relationships:[]}))]);
  if(!Array.isArray(repos.repositories)||!Array.isArray(files.files))throw new Error("Unexpected catalog schema");
  if(files.status!=="public-content-snapshot"||Number(files.content_files||0)<1)throw new Error("Public catalog has no validated content snapshots");
  state.repositories=repos.repositories;state.files=files.files;state.relationships=Array.isArray(rels.relationships)?rels.relationships:[];
  const loaded=await Promise.all(NOTE_PATHS.map(async path=>{try{return {path,content:await loadText(path+"?v=20261221-14")};}catch(e){console.error("[EKH note]",path,e);return null;}}));
  state.notes=loaded.filter(Boolean);renderNoteTree();renderRepoTree();buildSearchIndex();$("#file-count").textContent=state.files.length.toLocaleString();let initial=findNote("wiki/Start-here")||state.notes[0];try{const hash=decodeURIComponent(location.hash.slice(1));if(hash){const requested=findNote(hash);if(requested)initial=requested;}}catch(_){}if(initial)openNote(initial);else renderView("home");setStatus("Ready · "+repos.inventory_date+" catalog · "+files.content_files+" public snapshots");
 }catch(e){console.error("[EKH startup]",e);$("#document-content").innerHTML='<div class="fatal-state">Workspace initialization failed: '+esc(e.message)+'</div>';setStatus("Startup error · "+e.message);}
}
document.addEventListener("click",event=>{
 const t=event.target;
 const n=t.closest("[data-open-note]");if(n){const x=state.notes.find(v=>v.path===n.dataset.openNote);if(x)openNote(x);return;}
 const r=t.closest("[data-open-repo]");if(r){const key=r.dataset.openRepo.replace(/^repo:/,""),x=state.repositories.find(v=>v.owner+"/"+v.name===key);if(x)openRepository(x);return;}
 const f=t.closest("[data-open-file-index]");if(f){const x=state.files[Number(f.dataset.openFileIndex)];if(x)openFile(x);return;}
 const w=t.closest("[data-target]");if(w){openTarget(w.dataset.target);return;}
 const v=t.closest("[data-view]");if(v){renderView(v.dataset.view);return;}
 const g=t.closest("[data-toggle-repo]");if(g){const key=g.dataset.toggleRepo,child=[...document.querySelectorAll("[data-repo-children]")].find(x=>x.dataset.repoChildren===key);if(child){const open=child.classList.toggle("expanded");g.querySelector(".tree-toggle").textContent=open?"▾":"▸";}return;}
 const pageScroll=t.closest("[data-scroll-page]");if(pageScroll){const pane=$("#document-content");pane.scrollTo({top:pageScroll.dataset.scrollPage==="top"?0:pane.scrollHeight,behavior:"smooth"});return;}
 const o=t.closest("[data-scroll-heading]");if(o){const h=document.getElementById(o.dataset.scrollHeading);if(h)h.scrollIntoView({behavior:"smooth",block:"start"});return;}
 const s=t.closest("[data-search-index]");if(s){openSearchResult(Number(s.dataset.searchIndex));return;}
 const htmlMode=t.closest("[data-html-mode]");if(htmlMode){const preview=htmlMode.dataset.htmlMode==="preview";const frame=$("#html-preview-frame"),panel=$("#html-source-panel");if(frame&&panel){frame.hidden=!preview;panel.hidden=preview;document.querySelectorAll("[data-html-mode]").forEach(b=>b.classList.toggle("active",b===htmlMode));}return;}
 const c=t.closest("[data-close-tab]");if(c){event.stopPropagation();closeTab(c.dataset.closeTab);return;}
 const tab=t.closest("[data-activate-tab]");if(tab){activateTab(tab.dataset.activateTab);return;}
});
$("#document-content").addEventListener("scroll",()=>{const active=byId(state.activeId);if(active)active.scrollTop=$("#document-content").scrollTop;},{passive:true});
$("#global-search").addEventListener("focus",openSearch);
$("#global-search").addEventListener("keydown",e=>{if(e.key==="Enter"){openSearch();openSearchResult(0);}});
$("#overlay-search").addEventListener("input",e=>renderSearchResults(e.target.value));
$("#overlay-search").addEventListener("keydown",e=>{
 if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();state.searchIndex=Math.max(0,Math.min(state.searchMatches.length-1,state.searchIndex+(e.key==="ArrowDown"?1:-1)));document.querySelectorAll(".search-result").forEach((n,i)=>n.classList.toggle("selected",i===state.searchIndex));const x=$(".search-result.selected");if(x)x.scrollIntoView({block:"nearest"});}
 else if(e.key==="Enter")openSearchResult(state.searchIndex);else if(e.key==="Escape")closeSearch();
});
$("#search-overlay").addEventListener("click",e=>{if(e.target===$("#search-overlay"))closeSearch();});
document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();openSearch();}if(e.key==="Escape"&&!$("#search-overlay").hidden)closeSearch();});
$("#reading-mode").addEventListener("click",()=>{state.readingMode=!state.readingMode;document.body.classList.toggle("reading-mode",state.readingMode);$("#reading-mode").classList.toggle("active",state.readingMode);});
$("#copy-link").addEventListener("click",async()=>{const t=byId(state.activeId),url=t&&t.type==="note"?location.origin+BASE+"#"+encodeURIComponent(t.ref):location.href;try{await navigator.clipboard.writeText(url);setStatus("Document link copied.");}catch(_){setStatus("Clipboard access unavailable in this browser context.");}});
$("#collapse-left").addEventListener("click",()=>document.body.classList.toggle("sidebar-collapsed-left"));
$("#collapse-right").addEventListener("click",()=>document.body.classList.toggle("sidebar-collapsed-right"));
$("#mobile-nav-toggle").addEventListener("click",()=>{$(".workspace").classList.toggle("mobile-nav-open");$(".workspace").classList.remove("mobile-overview-open");});
$("#mobile-overview-toggle").addEventListener("click",()=>{$(".workspace").classList.toggle("mobile-overview-open");$(".workspace").classList.remove("mobile-nav-open");});
$("#notes-refresh").addEventListener("click",()=>setStatus("Wiki notes are loaded from the deployed version. Reload the page to fetch updates."));
 // Touch navigation: swipe across the document to move between open tabs.
 const workspace=$(".workspace");
 const notebook=$(".notebook");
 function closeMobilePanels(){workspace.classList.remove("mobile-nav-open","mobile-overview-open");}
 notebook.addEventListener("click",()=>{
  if(workspace.classList.contains("mobile-nav-open")||workspace.classList.contains("mobile-overview-open"))closeMobilePanels();
 },true);
 workspace.addEventListener("click",e=>{if(e.target===workspace&&(workspace.classList.contains("mobile-nav-open")||workspace.classList.contains("mobile-overview-open")))closeMobilePanels();},true);
 let swipeStart=null,lastSwipeAt=0;
 const docPane=$("#document-content");
 docPane.addEventListener("pointerdown",e=>{
  if(e.pointerType!=="touch"||!window.matchMedia("(max-width: 620px)").matches)return;
  if(e.target.closest("a,button,input,textarea,select,pre,code,table,iframe,svg,[contenteditable='true']"))return;
  swipeStart={x:e.clientX,y:e.clientY};
 },{passive:true});
 docPane.addEventListener("pointerup",e=>{
  if(!swipeStart)return;
  const dx=e.clientX-swipeStart.x,dy=e.clientY-swipeStart.y;swipeStart=null;
  if(Math.abs(dx)<64||Math.abs(dx)<Math.abs(dy)*1.35)return;
  const current=state.tabs.findIndex(t=>t.id===state.activeId),next=current+(dx<0?1:-1);
  if(current<0||next<0||next>=state.tabs.length)return;
  lastSwipeAt=Date.now();activateTab(state.tabs[next].id);
 },{passive:true});
 docPane.addEventListener("pointercancel",()=>{swipeStart=null;},{passive:true});
 docPane.addEventListener("click",e=>{
  if(Date.now()-lastSwipeAt<450){e.preventDefault();e.stopPropagation();lastSwipeAt=0;}
 },true);
 const tabStrip=$("#tab-strip");
 const tabObserver=new MutationObserver(()=>{
  const active=tabStrip.querySelector(".tab.active");
  if(active)active.scrollIntoView({block:"nearest",inline:"nearest",behavior:"smooth"});
 });
 tabObserver.observe(tabStrip,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});

init();
