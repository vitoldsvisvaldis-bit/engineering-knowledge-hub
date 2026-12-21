#!/usr/bin/env python3
"""Regression checks for GitHub Pages snapshot routing and viewer limits."""
import json
from pathlib import Path, PurePosixPath
from urllib.parse import urljoin, urlsplit, unquote

ROOT = Path(__file__).resolve().parents[1]
BASE_PATH = "/engineering-knowledge-hub/"
MAX_SNAPSHOT_BYTES = 2_000_000


def main():
    app = (ROOT / "assets/js/app.js").read_text(encoding="utf-8")
    index = (ROOT / "index.html").read_text(encoding="utf-8")
    policy = json.loads((ROOT / "config/repositories.json").read_text(encoding="utf-8"))["policy"]
    catalog = json.loads((ROOT / "catalog/files.json").read_text(encoding="utf-8"))

    assert f'const BASE="{BASE_PATH}";' in app
    assert "function siteUrl(path)" in app and "function snapshotUrl(file)" in app
    assert "new URL(f.content_url,document.baseURI)" not in app
    assert "MAX_SNAPSHOT_BYTES=2_000_000" in app
    assert "size_bytes>1500000" not in app
    assert "function fileOpenUrl(f)" in app and "function fileLinkAttrs(f,index)" in app
    assert "openFile(x);event.preventDefault()" in app, "Internal viewer must intercept native file links after successful open"
    assert "catch(error)" in app, "Viewer exceptions must preserve native source navigation"
    assert "rawFileUrl(f)" in app, "Every indexed file must have an upstream raw-content fallback"
    assert 'if(!snapshotUrl(x))return;' in app, "Metadata-only file links must retain native source navigation"
    assert 'window.open(rawFileUrl(f),"_blank","noopener,noreferrer")' in app, "Metadata-only files opened from search/wiki links must open upstream source"
    assert '<a class="repo-row"' in app and '<a class="tree-item"' in app
    assert ' href="' in app and 'target="_blank"' in app
    assert 'document.documentElement.dataset.ekhAppLoaded = "true";' in app
    assert f'href="{BASE_PATH}assets/css/site.css' in index
    assert f'src="{BASE_PATH}assets/js/app.js' in index
    assert int(policy["content_max_file_bytes"]) == MAX_SNAPSHOT_BYTES

    records = catalog.get("files", [])
    assert len(records) == catalog.get("total_files")
    checked = 0
    for item in records:
        if not item.get("content_available"):
            assert item.get("content_url") is None
            continue
        rel = item.get("content_url") or ""
        parsed = urlsplit(rel)
        decoded = unquote(rel)
        parts = PurePosixPath(decoded).parts
        assert not parsed.scheme and not parsed.netloc and not parsed.query and not parsed.fragment, rel
        assert rel.startswith("content/") and ".." not in parts, rel
        target = (ROOT / Path(*parts)).resolve()
        target.relative_to((ROOT / "content").resolve())
        assert target.is_file(), f"Missing snapshot: {rel}"
        assert target.stat().st_size <= MAX_SNAPSHOT_BYTES, rel
        public = urlsplit(urljoin("https://example.github.io/engineering-knowledge-hub/", rel))
        assert public.path.startswith(BASE_PATH + "content/"), public.geturl()
        assert unquote(public.path).endswith(item["path"]), item["path"]
        checked += 1
    assert checked == catalog.get("content_files")
    print(f"OK: {checked} snapshot URLs resolve within the Pages project path; viewer and publication limits agree.")


if __name__ == "__main__":
    main()
