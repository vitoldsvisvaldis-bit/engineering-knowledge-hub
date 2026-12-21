document.documentElement.dataset.ekhAppLoaded = "true";

async function loadJSON(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function fmtBytes(bytes) {
  if (bytes == null) return "size n/a";
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function showError(selector, label, error) {
  const root = document.querySelector(selector);
  if (root) root.innerHTML = `<div class="empty">${esc(label)} failed to load: ${esc(error?.message || error)}. Check the page URL and reload.</div>`;
  console.error(`[Engineering Knowledge Hub] ${label} load failed`, error);
}

function renderRepos(items) {
  const query = document.querySelector("#search").value.trim().toLowerCase();
  const owner = document.querySelector("#owner").value;
  const filtered = items.filter(item =>
    (!owner || item.owner === owner) &&
    (!query || (item.name + " " + item.owner).toLowerCase().includes(query))
  );
  const root = document.querySelector("#repositories");
  root.innerHTML = filtered.length ? filtered.map(item => {
    const url = "https://github.com/" + encodeURIComponent(item.owner) + "/" + encodeURIComponent(item.name);
    return '<article class="repo"><span class="tag">verified public</span><h3><a href="' + url + '" target="_blank" rel="noopener noreferrer"> ' +
      esc(item.owner) + "/" + esc(item.name) + '</a></h3><div class="counts"><span>' +
      Number(item.files).toLocaleString() + " files</span><span>" +
      Number(item.directories).toLocaleString() + " directories</span></div><p>Tree SHA: <code>" +
      esc(item.tree_sha) + "</code></p><button class=\"browse-files\" type=\"button\" data-owner=\"" + esc(item.owner) + "\" data-repo=\"" + esc(item.name) + "\">Browse indexed files →</button></article>";
  }).join("") : '<div class="empty">No repositories match this filter.</div>';
  document.querySelector("#result-count").textContent = filtered.length + " / " + items.length + " repositories";
}

function renderFiles(items) {
  const query = document.querySelector("#file-search").value.trim().toLowerCase();
  const repo = document.querySelector("#file-repo").value;
  const category = document.querySelector("#file-category").value;
  const filtered = items.filter(item =>
    (!repo || item.owner + "/" + item.repo === repo) &&
    (!category || item.category === category) &&
    (!query || (item.path + " " + item.repo + " " + item.owner).toLowerCase().includes(query))
  );
  const root = document.querySelector("#files");
  root.innerHTML = filtered.length ? filtered.map(item =>
    '<article class="file"><div class="file-head"><a href="' + esc(item.source_url) +
    '" target="_blank" rel="noopener noreferrer">' + esc(item.path) +
    '</a><span class="tag">' + esc(item.category) + '</span></div><div class="meta">' +
    esc(item.owner) + "/" + esc(item.repo) + " · " + fmtBytes(item.size_bytes) +
    " · commit " + esc(String(item.source_commit || "").slice(0, 8)) +
    "</div></article>"
  ).join("") : '<div class="empty">No indexed files match this filter.</div>';
  document.querySelector("#file-result-count").textContent = filtered.length + " files";
}

async function loadRepositories() {
  try {
    const data = await loadJSON("/engineering-knowledge-hub/catalog/repositories.json?v=20261221-2");
    if (!Array.isArray(data.repositories) || !data.totals) throw new Error("Unexpected repositories catalog schema");
    document.querySelector("#repo-total").textContent = Number(data.totals.repositories).toLocaleString();
    document.querySelector("#tree-total").textContent = Number(data.totals.trees).toLocaleString();
    document.querySelector("#inventory-date").textContent = data.inventory_date || "unknown";
    document.querySelector("#inventory-note").textContent = data.caveat || "";
    const owners = [...new Set(data.repositories.map(item => item.owner))].sort();
    document.querySelector("#owner").innerHTML = '<option value="">All owners</option>' +
      owners.map(owner => '<option value="' + esc(owner) + '">' + esc(owner) + "</option>").join("");
    const update = () => renderRepos(data.repositories);
    document.querySelector("#search").addEventListener("input", update);
    document.querySelector("#owner").addEventListener("change", update);
    update();
  } catch (error) {
    showError("#repositories", "Repository inventory", error);
  }
}

async function loadFiles() {
  try {
    const data = await loadJSON("/engineering-knowledge-hub/catalog/files.json?v=20261221-2");
    if (!Array.isArray(data.files) || typeof data.total_files !== "number") throw new Error("Unexpected file catalog schema");
    document.querySelector("#file-total").textContent = Number(data.total_files).toLocaleString();
    const repositories = [...new Set(data.files.map(item => item.owner + "/" + item.repo))].sort();
    document.querySelector("#file-repo").innerHTML = '<option value="">All repositories</option>' +
      repositories.map(repo => '<option value="' + esc(repo) + '">' + esc(repo) + "</option>").join("");
    const categories = Object.keys(data.category_counts || {}).sort();
    document.querySelector("#file-category").innerHTML = '<option value="">All file types</option>' +
      categories.map(category => '<option value="' + esc(category) + '">' + esc(category) + "</option>").join("");
    const update = () => renderFiles(data.files);
    document.querySelector("#file-search").addEventListener("input", update);
    document.querySelector("#file-repo").addEventListener("change", update);
    document.querySelector("#file-category").addEventListener("change", update);
    update();
  } catch (error) {
    showError("#files", "File catalog", error);
  }
}

async function main() {
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-owner][data-repo]");
    if (!button) return;
    const select = document.querySelector("#file-repo");
    select.value = button.dataset.owner + "/" + button.dataset.repo;
    select.dispatchEvent(new Event("change"));
    document.querySelector("#files-section").scrollIntoView({ behavior: "smooth", block: "start" });
    document.querySelector("#file-search").focus({ preventScroll: true });
  });
  await Promise.allSettled([loadRepositories(), loadFiles()]);
}

main();
