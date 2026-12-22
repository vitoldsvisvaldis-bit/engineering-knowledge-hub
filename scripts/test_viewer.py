#!/usr/bin/env python3
"""Regression checks for the public catalog, source fallback and formula HTML redirects."""
import json
import re
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
BASE_PATH = "/engineering-knowledge-hub/"
MAX_BYTES = 2_000_000
FORMULA_OWNER = "vitoldsvisvaldis-bit"
FORMULA_REPO = "formulas"
WORKBENCH = "widget_a8a8f5d5-061c-49e1-bf9c-cbf293dd2514.html"
ALIASES = {
    "widget_a63e13ba-70f2-4ea4-ac39-c0a265777e1e.html": "nutrients",
    "widget_ddf92369-f8a3-43c7-8e5b-8f9096c6ecb3.html": "lighting",
    "widget_f6456780-e6ab-4678-af2f-4ae0afdb8312.html": "climate",
}
INTERMEDIATE = "CEA/CEA-CPS/06-TOOLS/CEA-INTELLIGENCE-DASHBOARD/index.html"


def snapshot_path(item):
    rel = unquote(item.get("content_url") or "")
    assert rel.startswith("content/") and ".." not in Path(rel).parts, (item.get("path"), rel)
    target = (ROOT / rel).resolve()
    target.relative_to((ROOT / "content").resolve())
    assert target.is_file(), f"Missing generated snapshot: {rel}"
    assert target.stat().st_size <= MAX_BYTES, f"Snapshot exceeds publication limit: {rel}"
    return target


def read_snapshot(item):
    return snapshot_path(item).read_text(encoding="utf-8")


def redirect_target(source):
    meta = re.search(
        r'<meta\b[^>]*http-equiv\s*=\s*["\']?refresh["\']?[^>]*content\s*=\s*["\'][^"\']*?url\s*=\s*([^;"\']+)',
        source,
        re.I,
    )
    if meta:
        return meta.group(1).strip()
    script = re.search(r'\blocation\.replace\(\s*["\']([^"\']+)["\']\s*\)', source, re.I)
    return script.group(1).strip() if script else None


def resolve_alias(start_path, records):
    current = start_path
    visited = set()
    for _ in range(5):
        assert current not in visited, f"Circular redirect: {current}"
        visited.add(current)
        item = records.get((FORMULA_OWNER, FORMULA_REPO, current))
        assert item and item.get("content_available") is True, f"Redirect target is not snapshotted: {current}"
        source = read_snapshot(item)
        target = redirect_target(source)
        if not target:
            return current, source
        resolved = urljoin("https://formula.invalid/" + current, target)
        parsed = urlsplit(resolved)
        assert parsed.scheme == "https" and parsed.netloc == "formula.invalid", f"Redirect escaped the source repository: {target}"
        current = unquote(parsed.path).lstrip("/")
    raise AssertionError(f"Redirect chain exceeds five documents: {start_path}")


def main():
    app = (ROOT / "assets/js/app.js").read_text(encoding="utf-8")
    index = (ROOT / "index.html").read_text(encoding="utf-8")
    config = json.loads((ROOT / "config/repositories.json").read_text(encoding="utf-8"))
    catalog = json.loads((ROOT / "catalog/files.json").read_text(encoding="utf-8"))
    pages_workflow = (ROOT / ".github/workflows/pages.yml").read_text(encoding="utf-8")

    assert 'const BASE="' + BASE_PATH + '";' in app
    assert "const MAX_SNAPSHOT_BYTES=2_000_000;" in app
    assert "function snapshotUrl(file)" in app
    assert "function contentUrl(file)" in app
    assert "function sourceUrlForRedirect(target,file)" in app
    assert 'fetch(url,{mode:"cors",credentials:"omit",cache:"no-store"})' in app
    assert "HTML redirect chain exceeds five documents" in app
    assert "Circular HTML redirect detected" in app
    assert "function normalizeHtmlPreviewSource(source)" in app
    assert "ekh-preview-height" in app
    assert 'frame.style.setProperty("max-height","none","important")' in app
    assert "function createTab(id,title,type,ref)" in app and "current.scrollTop=pane.scrollTop" in app
    assert 'active.scrollTop=$("#document-content").scrollTop' in app
    assert '$("#document-content").scrollTop=Number(tab.scrollTop||0)' in app
    assert 'window.open(rawFileUrl(f)' not in app, "Metadata-only files must not silently bypass Notebook"
    tree_renderer = app.split("function renderRepoTree(){", 1)[1].split("function buildSearchIndex()", 1)[0]
    repository_renderer = app.split("function renderRepository(r){", 1)[1].split("function findNote(", 1)[0]
    assert "items.map(f=>" in tree_renderer and "items.slice(" not in tree_renderer, "Explorer must render every indexed file"
    assert "files.map(f=>" in repository_renderer and "files.slice(" not in repository_renderer, "Repository overview must render every indexed file"
    assert "First 80 files" not in app
    assert "Showing first 160 entries" not in app
    assert 'app.js?v=20261222-04' in index
    assert "python scripts/test_viewer.py" in pages_workflow

    formula = next(
        source for source in config["sources"]
        if source["owner"] == FORMULA_OWNER and source["repo"] == FORMULA_REPO
    )
    exact = set(formula.get("snapshot_exact_paths", []))
    required_paths = set(ALIASES) | {WORKBENCH, INTERMEDIATE}
    assert required_paths <= exact, f"Snapshot policy omits required widget paths: {required_paths - exact}"

    files = catalog.get("files", [])
    assert len(files) == catalog.get("total_files")
    assert catalog.get("status") == "public-content-snapshot"
    assert catalog.get("content_files", 0) > 0
    records = {(item.get("owner"), item.get("repo"), item.get("path")): item for item in files}
    assert len(records) == len(files), "Duplicate catalog source paths"
    for item in files:
        assert item.get("source_url", "").startswith("https://github.com/")
        if item.get("content_available"):
            snapshot_path(item)
        else:
            assert item.get("content_url") is None

    for path in required_paths:
        item = records.get((FORMULA_OWNER, FORMULA_REPO, path))
        assert item and item.get("content_available") is True, f"Required formula snapshot missing: {path}"

    for alias, module in ALIASES.items():
        final_path, final_source = resolve_alias(alias, records)
        assert final_path == WORKBENCH, f"{alias} resolves to {final_path}, not the unified workbench"
        assert '<html' in final_source.lower() and "data-open-module" in final_source, f"Workbench module navigation missing for {module}"
        assert 'data-open-module="' + module + '"' in final_source, f"Workbench does not expose module {module}"

    fallback = next(
        (
            item for item in files
            if item.get("owner") == FORMULA_OWNER
            and item.get("repo") == FORMULA_REPO
            and item.get("content_available") is False
            and item.get("extension") in {"md", "txt", "json", "yaml", "yml"}
            and (item.get("size_bytes") or 0) <= MAX_BYTES
        ),
        None,
    )
    assert fallback, "Fixture missing: formulas needs a metadata-only text file to verify on-demand source loading"

    print(
        "OK: "
        + str(len(files))
        + " file records; "
        + str(catalog["content_files"])
        + " snapshots; three chained/aliased CEA widget routes; "
        + "metadata-only source fallback fixture."
    )


if __name__ == "__main__":
    main()
