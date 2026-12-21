#!/usr/bin/env python3
"""Build a provenance-pinned public catalog and same-origin content snapshot."""
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
import json, os, re, shutil, sys

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.github.com"
SHA40 = re.compile(r"^[0-9a-f]{40}$")
MAX_CONTENT_BYTES = 2_000_000
DENIED_PARTS = {".env", ".git", "secrets", "secret", "credentials", "credential", "private", "tokens"}
CONTENT_ROOT = ROOT / "content"

def read_json(path):
    with path.open(encoding="utf-8") as f: return json.load(f)

def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

def api_get(path):
    req = Request(API + path, headers={"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"engineering-knowledge-hub-catalog-builder",**({"Authorization":"Bearer "+os.environ["GITHUB_TOKEN"]} if os.environ.get("GITHUB_TOKEN") else {})})
    try:
        with urlopen(req, timeout=30) as response: return json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError) as exc: raise RuntimeError(f"GitHub API request failed for {path}: {exc}") from exc

def category(path):
    ext = Path(path).suffix.lower().lstrip(".")
    if ext in {"md","mdx","txt","rst","adoc"}: return "documentation"
    if ext in {"py","js","mjs","ts","tsx","jsx","c","h","cpp","hpp","rs","go","ino","sol","sh","bat"}: return "source-code"
    if ext in {"json","jsonl","yaml","yml","toml","xml","csv","tsv","ini","conf"}: return "structured-data"
    if ext in {"svg","png","jpg","jpeg","webp","gif","avif"}: return "visual-asset"
    if ext in {"scad","obj","mtl","step","stl","fcstd","fcmacro"}: return "cad-model"
    if ext in {"css","html","htm"}: return "web-asset"
    return "other"

def safe_snapshot(owner, repo, commit_sha, path, allowed_extensions):
    parts = path.split("/")
    lowered = [part.lower() for part in parts]
    ext = Path(path).suffix.lower().lstrip(".")
    # GitHub Pages excludes hidden paths from upload-pages-artifact by default. Keep them metadata-only.
    if any(part.startswith(".") or part in DENIED_PARTS for part in lowered): return None
    if ext not in allowed_extensions: return None
    target = CONTENT_ROOT / owner / repo / commit_sha / Path(*parts)
    try: target.resolve().relative_to(CONTENT_ROOT.resolve())
    except ValueError: raise RuntimeError(f"Unsafe content path: {path}")
    raw_url = f"https://raw.githubusercontent.com/{quote(owner,safe='')}/{quote(repo,safe='')}/{commit_sha}/" + "/".join(quote(p,safe="") for p in parts)
    req = Request(raw_url, headers={"User-Agent":"engineering-knowledge-hub-content-snapshot"})
    try:
        with urlopen(req, timeout=45) as response:
            payload = response.read(MAX_CONTENT_BYTES + 1)
    except (HTTPError, URLError, TimeoutError) as exc:
        raise RuntimeError(f"Content snapshot failed for {owner}/{repo}/{path}: {exc}") from exc
    if len(payload) > MAX_CONTENT_BYTES: return None
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(payload)
    rel = "/".join(quote(part, safe="") for part in target.relative_to(ROOT).parts)
    return rel

def main():
    registry = read_json(ROOT / "config/repositories.json")
    now = datetime.now(timezone.utc).date().isoformat()
    repositories, files, category_counts = [], [], {}
    policy = registry.get("policy", {})
    allowed_extensions = {str(x).lower().lstrip(".") for x in policy.get("content_allowlisted_extensions", [])}
    if not allowed_extensions: raise RuntimeError("Publication policy has no content_allowlisted_extensions; refusing empty content build.")
    if CONTENT_ROOT.exists(): shutil.rmtree(CONTENT_ROOT)
    CONTENT_ROOT.mkdir(parents=True, exist_ok=True)
    for source in sorted(registry["sources"], key=lambda x:(x["owner"].lower(),x["repo"].lower())):
        owner, name = source["owner"], source["repo"]
        if source.get("visibility") != "public" or source.get("verified_visibility") is not True: raise RuntimeError(f"Refusing unverified/non-public source: {owner}/{name}")
        if source.get("mode") != "content-snapshot": raise RuntimeError(f"Unsupported publication mode for {owner}/{name}")
        repo_api=f"/repos/{quote(owner,safe='')}/{quote(name,safe='')}"
        metadata=api_get(repo_api)
        if metadata.get("private") is not False: raise RuntimeError(f"Source is no longer public: {owner}/{name}")
        branch=metadata.get("default_branch") or source.get("default_branch")
        if not branch: raise RuntimeError(f"Default branch not found: {owner}/{name}")
        commit=api_get(repo_api+"/commits/"+quote(branch,safe=""))
        commit_sha=commit.get("sha"); tree_sha=(commit.get("commit") or {}).get("tree",{}).get("sha")
        if not SHA40.fullmatch(commit_sha or "") or not SHA40.fullmatch(tree_sha or ""): raise RuntimeError(f"Invalid commit/tree SHA: {owner}/{name}")
        tree=api_get(repo_api+"/git/trees/"+tree_sha+"?recursive=1")
        if tree.get("truncated"): raise RuntimeError(f"Recursive tree truncated; refusing incomplete index: {owner}/{name}")
        entries=tree.get("tree",[])
        blobs=sorted((x for x in entries if x.get("type")=="blob"),key=lambda x:x["path"])
        directories=sum(1 for x in entries if x.get("type")=="tree")
        repositories.append({"owner":owner,"name":name,"files":len(blobs),"directories":directories,"tree_sha":tree_sha,"visibility":"public","default_branch":branch,"commit_sha":commit_sha})
        for blob in blobs:
            path=blob["path"]; ext=Path(path).suffix.lower().lstrip("."); kind=category(path)
            category_counts[kind]=category_counts.get(kind,0)+1
            encoded_path="/".join(quote(part,safe="") for part in path.split("/"))
            prefixes = source.get("snapshot_path_prefixes")
            exact_paths = set(source.get("snapshot_exact_paths", []))
            in_snapshot_scope = prefixes is None or path in exact_paths or any(path.startswith(prefix) for prefix in prefixes)
            content_path = safe_snapshot(owner,name,commit_sha,path,allowed_extensions) if in_snapshot_scope else None
            item={"owner":owner,"repo":name,"path":path,"size_bytes":blob.get("size"),"extension":ext or None,"category":kind,"blob_sha":blob["sha"],"source_commit":commit_sha,"source_tree":tree_sha,"source_url":f"https://github.com/{owner}/{quote(name,safe='')}/blob/{commit_sha}/{encoded_path}","content_url":content_path if content_path else None,"content_available":bool(content_path)}
            files.append(item)
    content_count=sum(1 for x in files if x["content_available"])
    if not content_count: raise RuntimeError("No content snapshots were generated; refusing to publish a metadata-only catalog.")
    total_blobs=sum(x["files"] for x in repositories); total_trees=sum(x["directories"] for x in repositories)
    write_json(ROOT/"catalog/repositories.json",{"schema_version":"1.0.0","inventory_date":now,"source":"GitHub REST API; public repository metadata and recursive Git trees","caveat":"Only explicitly registered sources verified public at build time are included. Allowlisted file formats are snapshotted at pinned source commits and served from this site; private repositories are excluded.","totals":{"repositories":len(repositories),"blobs":total_blobs,"trees":total_trees,"entries":total_blobs+total_trees},"repositories":repositories})
    write_json(ROOT/"catalog/files.json",{"schema_version":"1.0.0","generated_at":now,"status":"public-content-snapshot","source_policy":"verified-public-repositories-and-allowlisted-formats","total_files":len(files),"content_files":content_count,"category_counts":category_counts,"sources":[{"owner":x["owner"],"repo":x["name"],"commit_sha":x["commit_sha"],"tree_sha":x["tree_sha"],"file_count":x["files"]} for x in repositories],"files":files})
    print(f"Built {len(repositories)} public sources, {len(files)} file records, {content_count} same-origin content snapshots.")

if __name__=="__main__":
    try: main()
    except Exception as exc:
        print(f"ERROR: {exc}",file=sys.stderr); raise
