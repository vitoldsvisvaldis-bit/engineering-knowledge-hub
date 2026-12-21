document.documentElement.dataset.ekhAppLoaded = "true";
window.addEventListener("error", event => console.error("[EKH runtime]", event.message, event.filename, event.lineno));
window.addEventListener("unhandledrejection", event => console.error("[EKH async]", event.reason));

async function loadJSON(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[char]);
}
function fmtBytes(bytes) {
  if (bytes == null) return "size n/a";
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}
function showError(selector, label, error) {
  const root=document.querySelector(selector);
  if(root) root.innerHTML=`<div class="empty">${esc(label)} failed to load: ${esc(error?.message||error)}. Check the page URL and reload.</div>`;
  console.error("[Engineering Knowledge Hub] "+label+" load failed",error);
}
function renderRepos(items) {
  const query=document.querySelector("#search").value.trim().toLowerCase();
  const owner=document.querySelector("#owner").value;
  const filtered=items.filter(item=>(!owner||item.owner===owner)&&(!query||(item.name+" "+item.owner).toLowerCase().includes(query)));
  const root=document.querySelector("#repositories");
  root.innerHTML=filtered.length?filtered.map(item=>{
    const url="https://github.com/"+encodeURIComponent(item.owner)+"/"+encodeURIComponent(item.name);
    return '<article class="repo"><span class="tag">verified public</span><h3><a href="'+url+'" target="_blank" rel="noopener noreferrer">'+esc(item.owner)+"/"+esc(item.name)+'</a></h3><div class="counts"><span>'+Number(item.files).toLocaleString()+" files</span><span>"+Number(item.directories).toLocaleString()+" directories</span></div><p>Tree SHA: <code>'+esc(item.tree_sha)+'</code></p><button class="browse-files" type="button" data-owner="'+esc(item.owner)+'" data-repo="'+esc(item.name)+'">Browse indexed files →</button></article>';
  }).join(""):'<div class="empty">No repositories match this filter.</div>';
  document.querySelector("#result-count").textContent=filtered.length+" / "+items.length+" repositories";
}
let indexedFiles=[];
function renderFiles(items) {
  const query=document.querySelector("#file-search").value.trim().toLowerCase();
  const repo=document.querySelector("#file-repo").value;
  const category=document.querySelector("#file-category").value;
  const filtered=items.map((item,index)=>({item,index})).filter(({item})=>
    (!repo||item.owner+"/"+item.repo===repo)&&(!category||item.category===category)&&
    (!query||(item.path+" "+item.repo+" "+item.owner).toLowerCase().includes(query))
  );
  const root=document.querySelector("#files");
  root.innerHTML=filtered.length?filtered.map(({item,index})=>
    '<article class="file"><div class="file-head"><button type="button" class="file-open" data-file-index="'+index+'">'+esc(item.path)+'</button><span class="tag">'+esc(item.category)+'</span></div><div class="meta">'+esc(item.owner)+"/"+esc(item.repo)+" · "+fmtBytes(item.size_bytes)+" · commit "+esc(String(item.source_commit||"").slice(0,8))+'</div></article>'
  ).join(""):'<div class="empty">No indexed files match this filter.</div>';
  document.querySelector("#file-result-count").textContent=filtered.length+" files";
}
function rawFileURL(item) {
  if (!item.content_available || !item.content_url) throw new Error("No same-origin content snapshot is available for this file.");
  return new URL(item.content_url, document.baseURI).toString();
}
function renderMarkdown(source) {
  const normalized = source.replace(/\r\n?/g, "\n");
  const blocks = normalized.split(/\n{2,}/);
  return blocks.map(block => {
    const trimmed = block.trim();
    if (!trimmed) return "";
    const fence = trimmed.match(/^\x60{3}([\w+-]*)\n([\s\S]*?)\x60{3}$/);
    if (fence) return '<pre class="md-code"><code>' + esc(fence[2]) + '</code></pre>';
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) return "<h" + heading[1].length + ">" + esc(heading[2]) + "</h" + heading[1].length + ">";
    if (/^[-*+]\s/m.test(trimmed)) {
      const lines = trimmed.split("\n");
      return "<ul>" + lines.map(line => line.match(/^[-*+]\s+(.+)$/)).filter(Boolean).map(match => "<li>" + esc(match[1]) + "</li>").join("") + "</ul>";
    }
    if (/^>\s?/m.test(trimmed)) return "<blockquote>" + esc(trimmed.replace(/^>\s?/gm, "")) + "</blockquote>";
    return "<p>" + esc(trimmed).replace(/\n/g, "<br>") + "</p>";
  }).join("\n");
}
function setViewerStatus(message) {
  document.querySelector("#viewer-status").textContent=message;
}
async function openFileViewer(item) {
  const panel=document.querySelector("#content-viewer");
  const content=document.querySelector("#viewer-content");
  const title=document.querySelector("#viewer-title");
  const meta=document.querySelector("#viewer-meta");
  panel.hidden=false;
  title.textContent=item.path;
  meta.textContent=item.owner+"/"+item.repo+" · "+item.category+" · "+fmtBytes(item.size_bytes)+" · source commit "+String(item.source_commit||"").slice(0,12);
  content.replaceChildren();
  setViewerStatus("Loading source content…");
  panel.scrollIntoView({behavior:"smooth",block:"start"});
  const fileName=String(item.path).split("/").pop();
  const ext=String(item.extension || (fileName.includes(".") ? fileName.split(".").pop() : "") || "").toLowerCase();
  let url;
  try { url=rawFileURL(item); } catch(error) { setViewerStatus(error.message+" This format may be excluded by the publication allowlist or exceed the size limit."); return; }
  const imageTypes=["png","jpg","jpeg","gif","webp","avif"];
  if(imageTypes.includes(ext)){
    const img=document.createElement("img");img.className="viewer-image";img.alt=item.path;img.src=url;
    img.onload=()=>setViewerStatus("Image loaded from the indexed source commit.");
    img.onerror=()=>setViewerStatus("Image could not be loaded. The source may be unavailable.");
    content.append(img);return;
  }
  if(ext==="pdf"){
    const frame=document.createElement("iframe");frame.className="viewer-frame";frame.src=url;frame.title=item.path;
    content.append(frame);setViewerStatus("PDF preview · source commit pinned.");return;
  }
  if(item.size_bytes>1500000){setViewerStatus("Preview limited: file exceeds the 1.5 MB in-page loading limit. Open the source file to inspect it.");return;}
  try{
    const response=await fetch(url,{cache:"force-cache"});
    if(!response.ok) throw new Error("HTTP "+response.status);
    const source=await response.text();
    if(ext==="html"||ext==="htm"){
      const frame=document.createElement("iframe");frame.className="viewer-frame html-preview";frame.setAttribute("sandbox","allow-scripts");frame.title="Isolated HTML preview";
      frame.srcdoc=source;content.append(frame);
      setViewerStatus("HTML preview runs in a sandboxed, isolated frame. Scripts cannot access the EKH page or its origin.");return;
    }
    if(ext==="svg"){
      const frame=document.createElement("iframe");frame.className="viewer-frame";frame.setAttribute("sandbox","");frame.title=item.path;
      frame.srcdoc=source;content.append(frame);setViewerStatus("SVG rendered in an isolated frame.");return;
    }
    if(ext==="md"||ext==="mdx"||ext==="markdown"){
      content.innerHTML='<article class="markdown-body">'+renderMarkdown(source)+'</article>';
      setViewerStatus("Markdown rendered locally. Raw HTML is escaped; source commit is pinned.");return;
    }
    let display=source;
    if(ext==="json"||ext==="jsonl"){
      try{display=ext==="json"?JSON.stringify(JSON.parse(source),null,2):source;}catch(_){}
    }
    const pre=document.createElement("pre");pre.className="viewer-code";pre.textContent=display;content.append(pre);
    setViewerStatus("Text content loaded from the indexed source commit.");
  }catch(error){setViewerStatus("Content load failed: "+error.message+". Check source visibility or CORS availability.");}
}
async function loadRepositories(){
  try{
    const data=await loadJSON(new URL("catalog/repositories.json?v=20261221-8", document.baseURI).toString());
    if(!Array.isArray(data.repositories)||!data.totals)throw new Error("Unexpected repositories catalog schema");
    document.querySelector("#repo-total").textContent=Number(data.totals.repositories).toLocaleString();
    document.querySelector("#tree-total").textContent=Number(data.totals.trees).toLocaleString();
    document.querySelector("#inventory-date").textContent=data.inventory_date||"unknown";
    document.querySelector("#inventory-note").textContent=data.caveat||"";
    const owners=[...new Set(data.repositories.map(item=>item.owner))].sort();
    document.querySelector("#owner").innerHTML='<option value="">All owners</option>'+owners.map(owner=>'<option value="'+esc(owner)+'">'+esc(owner)+"</option>").join("");
    const update=()=>renderRepos(data.repositories);
    document.querySelector("#search").addEventListener("input",update);
    document.querySelector("#owner").addEventListener("change",update);update();
  }catch(error){showError("#repositories","Repository inventory",error);}
}
async function loadFiles(){
  try{
    const data=await loadJSON(new URL("catalog/files.json?v=20261221-8", document.baseURI).toString());
    if(!Array.isArray(data.files)||typeof data.total_files!=="number")throw new Error("Unexpected file catalog schema");
    indexedFiles=data.files;
    if (Number(data.content_files || 0) < 1 || data.status !== "public-content-snapshot") throw new Error("Published catalog contains no verified in-page content snapshots (status: " + String(data.status || "missing") + ").");
    document.querySelector("#file-total").textContent=Number(data.total_files).toLocaleString()+" · "+Number(data.content_files||0).toLocaleString()+" with in-page content";
    const repositories=[...new Set(data.files.map(item=>item.owner+"/"+item.repo))].sort();
    document.querySelector("#file-repo").innerHTML='<option value="">All repositories</option>'+repositories.map(repo=>'<option value="'+esc(repo)+'">'+esc(repo)+"</option>").join("");
    const categories=Object.keys(data.category_counts||{}).sort();
    document.querySelector("#file-category").innerHTML='<option value="">All file types</option>'+categories.map(category=>'<option value="'+esc(category)+'">'+esc(category)+"</option>").join("");
    const update=()=>renderFiles(data.files);
    document.querySelector("#file-search").addEventListener("input",update);
    document.querySelector("#file-repo").addEventListener("change",update);
    document.querySelector("#file-category").addEventListener("change",update);update();
  }catch(error){showError("#files","File catalog",error);}
}
async function main(){
  document.addEventListener("click",event=>{
    const browse=event.target.closest("[data-owner][data-repo]");
    if(browse){
      const select=document.querySelector("#file-repo");
      select.value=browse.dataset.owner+"/"+browse.dataset.repo;
      select.dispatchEvent(new Event("change"));
      document.querySelector("#files-section").scrollIntoView({behavior:"smooth",block:"start"});
      document.querySelector("#file-search").focus({preventScroll:true});return;
    }
    const open=event.target.closest("[data-file-index]");
    if(open){const item=indexedFiles[Number(open.dataset.fileIndex)];if(item)openFileViewer(item);}
  });
  document.querySelector("#viewer-close").addEventListener("click",()=>{
    document.querySelector("#content-viewer").hidden=true;
    document.querySelector("#viewer-content").replaceChildren();
  });
  await Promise.allSettled([loadRepositories(),loadFiles()]);
}
main();
