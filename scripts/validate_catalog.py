#!/usr/bin/env python3
"""Validate the static Hub catalog and enforce publication guardrails."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def read_json(path):
    with path.open(encoding="utf-8") as f:
        return json.load(f)

def main():
    registry = read_json(ROOT / "config/repositories.json")
    catalog = read_json(ROOT / "catalog/repositories.json")
    files = read_json(ROOT / "catalog/files.json")
    assert registry["schema_version"] == "1.0.0"
    assert catalog["schema_version"] == "1.0.0"
    assert files["schema_version"] == "1.0.0"
    sources = {(x["owner"], x["repo"]) for x in registry["sources"]}
    repos = {(x["owner"], x["name"]) for x in catalog["repositories"]}
    assert sources == repos, f"Registry/catalog mismatch: {sources ^ repos}"
    assert len(sources) == len(registry["sources"]), "Duplicate source registry entry"
    assert catalog["totals"]["repositories"] == len(catalog["repositories"])
    assert sum(x["files"] for x in catalog["repositories"]) == catalog["totals"]["blobs"]
    assert sum(x["directories"] for x in catalog["repositories"]) == catalog["totals"]["trees"]
    for source in registry["sources"]:
        if source["mode"] == "file-index":
            assert source.get("verified_visibility") is True, f"Unverified source enabled: {source}"
            assert source.get("allowlist"), f"Missing path allowlist: {source}"
    for item in files.get("files", []):
        assert item.get("owner") and item.get("repo") and item.get("path")
        assert item.get("source_commit"), f"Missing provenance: {item}"
    print(f"OK: {len(sources)} sources; {catalog['totals']['blobs']} blobs; {len(files.get('files', []))} file records")

if __name__ == "__main__":
    main()
