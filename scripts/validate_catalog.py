#!/usr/bin/env python3
"""Validate public catalog, source provenance and same-origin content snapshots."""
import json, re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SHA40=re.compile(r"^[0-9a-f]{40}$")
ALLOWED_CATEGORIES={"documentation","source-code","structured-data","visual-asset","cad-model","web-asset","other"}
def read_json(path):
    with path.open(encoding="utf-8") as f:return json.load(f)
def main():
    registry=read_json(ROOT/"config/repositories.json")
    repos=read_json(ROOT/"catalog/repositories.json")
    files=read_json(ROOT/"catalog/files.json")
    assert registry["schema_version"]==repos["schema_version"]==files["schema_version"]=="1.0.0"
    sources={(x["owner"],x["repo"]) for x in registry["sources"]}
    catalog_sources={(x["owner"],x["name"]) for x in repos["repositories"]}
    assert sources==catalog_sources and len(sources)==len(registry["sources"])
    assert repos["totals"]["repositories"]==len(repos["repositories"])
    assert sum(x["files"] for x in repos["repositories"])==repos["totals"]["blobs"]
    assert sum(x["directories"] for x in repos["repositories"])==repos["totals"]["trees"]
    for source in registry["sources"]:
        assert source.get("visibility")=="public" and source.get("verified_visibility") is True
        assert source.get("mode")=="content-snapshot"
    records=files.get("files",[])
    assert files.get("total_files")==len(records)
    indexed={(x["owner"],x["repo"]):x for x in files.get("sources",[])}
    assert set(indexed)==sources
    seen=set(); content_count=0
    allowed_extensions={str(x).lower().lstrip(".") for x in registry["policy"].get("content_allowlisted_extensions",[])}
    assert allowed_extensions, "Publication policy has no content extension allowlist"
    max_content_bytes=registry["policy"].get("content_max_file_bytes",2_000_000)
    source_config={(x["owner"],x["repo"]):x for x in registry["sources"]}
    denied_parts={".env",".git","secrets","secret","credentials","credential","private","tokens"}
    for item in records:
        key=(item.get("owner"),item.get("repo"))
        assert key in sources and item.get("path") and item.get("source_url")
        assert item.get("category") in ALLOWED_CATEGORIES
        assert SHA40.fullmatch(item.get("blob_sha","")) and SHA40.fullmatch(item.get("source_commit",""))
        assert item["source_commit"]==indexed[key]["commit_sha"]
        assert item["source_url"].startswith("https://github.com/")
        unique=(key[0],key[1],item["path"]); assert unique not in seen; seen.add(unique)
        path_parts=item["path"].split("/")
        ext=str(item.get("extension") or "").lower()
        source=source_config[key]
        prefixes=source.get("snapshot_path_prefixes")
        exact_paths=set(source.get("snapshot_exact_paths",[]))
        in_snapshot_scope=prefixes is None or item["path"] in exact_paths or any(item["path"].startswith(prefix) for prefix in prefixes)
        safe_path=not any(part.startswith(".") or part.lower() in denied_parts for part in path_parts)
        within_size=item.get("size_bytes") is not None and item["size_bytes"] <= max_content_bytes
        snapshot_expected=in_snapshot_scope and safe_path and ext in allowed_extensions and within_size
        if snapshot_expected:
            assert item.get("content_available") is True, f"Expected content snapshot is missing: {item['owner']}/{item['repo']}/{item['path']}"
        else:
            assert item.get("content_available") is False and item.get("content_url") is None, f"Out-of-policy file must remain metadata-only: {item['owner']}/{item['repo']}/{item['path']}"
        if item.get("content_available"):
            rel=item.get("content_url","").lstrip("/")
            assert rel.startswith("content/") and ".." not in Path(rel).parts
            target=(ROOT/rel).resolve(); target.relative_to((ROOT/"content").resolve())
            assert target.is_file(),f"Missing content snapshot: {rel}"
            assert target.stat().st_size<=registry["policy"]["content_max_file_bytes"]
            content_count+=1
        else: assert item.get("content_url") is None
    assert content_count > 0, "No content snapshots found; metadata-only deployment is forbidden"
    assert files.get("status")=="public-content-snapshot", "Unexpected metadata-only catalog status"
    assert content_count==files.get("content_files")
    for source in files.get("sources",[]):
        key=(source["owner"],source["repo"])
        assert sum(1 for x in records if (x["owner"],x["repo"])==key)==source["file_count"]
    print(f"OK: {len(sources)} public sources; {len(records)} catalog records; {content_count} verified same-origin snapshots.")
if __name__=="__main__":main()
