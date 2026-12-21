#!/usr/bin/env python3
"""Validate Hub catalogs, provenance and public-source publication guardrails."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHA40 = re.compile(r"^[0-9a-f]{40}$")
ALLOWED_CATEGORIES = {
    "documentation", "source-code", "structured-data",
    "visual-asset", "cad-model", "web-asset", "other",
}

def read_json(path):
    with path.open(encoding="utf-8") as f:
        return json.load(f)

def main():
    registry = read_json(ROOT / "config/repositories.json")
    repos = read_json(ROOT / "catalog/repositories.json")
    files = read_json(ROOT / "catalog/files.json")
    assert registry["schema_version"] == repos["schema_version"] == files["schema_version"] == "1.0.0"

    sources = {(x["owner"], x["repo"]) for x in registry["sources"]}
    catalog_sources = {(x["owner"], x["name"]) for x in repos["repositories"]}
    assert sources == catalog_sources, f"Registry/catalog mismatch: {sources ^ catalog_sources}"
    assert len(sources) == len(registry["sources"]), "Duplicate registry source"
    assert repos["totals"]["repositories"] == len(repos["repositories"])
    assert sum(x["files"] for x in repos["repositories"]) == repos["totals"]["blobs"]
    assert sum(x["directories"] for x in repos["repositories"]) == repos["totals"]["trees"]

    for source in registry["sources"]:
        assert source.get("visibility") == "public" and source.get("verified_visibility") is True, (
            f"Non-public or unverified source in public registry: {source.get('owner')}/{source.get('repo')}"
        )
        assert source["mode"] == "metadata-only", "Public registry must not publish source file contents"

    file_records = files.get("files", [])
    assert files.get("total_files") == len(file_records), "File catalog count mismatch"
    indexed_sources = {(x["owner"], x["repo"]): x for x in files.get("sources", [])}
    assert set(indexed_sources) == sources, "File catalog source set mismatch"
    seen = set()
    for item in file_records:
        key = (item.get("owner"), item.get("repo"))
        assert key in sources, f"File record references unregistered source: {key}"
        assert item.get("path") and item.get("source_url")
        assert item.get("category") in ALLOWED_CATEGORIES
        assert SHA40.fullmatch(item.get("blob_sha", "")), f"Invalid blob SHA: {item}"
        assert SHA40.fullmatch(item.get("source_commit", "")), f"Invalid commit SHA: {item}"
        assert item["source_commit"] == indexed_sources[key]["commit_sha"], f"Commit mismatch: {item}"
        assert item["source_url"].startswith("https://github.com/"), f"Unexpected source URL: {item}"
        unique = (key[0], key[1], item["path"])
        assert unique not in seen, f"Duplicate file path: {unique}"
        seen.add(unique)

    for source in files.get("sources", []):
        key = (source["owner"], source["repo"])
        actual = sum(1 for x in file_records if (x["owner"], x["repo"]) == key)
        assert actual == source["file_count"], f"Source file count mismatch: {key}"
    print(f"OK: {len(sources)} verified public sources; {len(file_records)} file records; provenance and policy checks passed")

if __name__ == "__main__":
    main()
