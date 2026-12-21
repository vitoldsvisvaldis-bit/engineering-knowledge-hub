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
    assert "function contentUrl(file)" in app, "Every file must resolve to a snapshot or its pinned upstream source"
    assert "const source=contentUrl(f)" in app, "File links must resolve through the shared content URL policy"
    assert "openFile(x);event.preventDefault()" in app, "File links must open in the internal viewer"
    assert "catch(error)" in app, "Viewer exceptions must remain observable"
    assert "rawFileUrl(f)" in app, "Every indexed file must retain an authoritative upstream source link"
    assert 'if(!snapshotUrl(x))return;' not in app, "Metadata-only files must not bypass the internal viewer"
    assert 'window.open(rawFileUrl(f),"_blank","noopener,noreferrer")' not in app, "File navigation must not silently open a raw-only tab"
    assert 'fetch(resolved.href,{mode:"cors",credentials:"omit",cache:"no-store"})' in app, "On-demand upstream reads must use anonymous CORS"
    assert "const resolved=contentUrl(f)" in app, "HTML and text viewers must support on-demand upstream content"
    assert "function htmlRedirectTarget(source)" in app, "HTML redirect stubs must resolve to their actual published target"
    assert 'widget_ddf92369-f8a3-43c7-8e5b-8f9096c6ecb3.html"?"lighting"' in app and 'widget_f6456780-e6ab-4678-af2f-4ae0afdb8312.html"?"climate"' in app, "Lighting and climate aliases must select their matching unified module"
    assert "function normalizeHtmlPreviewSource(source)" in app, "Malformed HTML head/style wrappers must be repaired in preview"
    assert 'if(Number.isFinite(h)&&h>0){frame.style.setProperty("height",Math.max(360,Math.min(h,15000))+"px","important");frame.style.setProperty("max-height","none","important");}' in app, "HTML preview height must override legacy CSS limits for outer-page scrolling"
    assert '<a class="repo-row"' in app and '<a class="tree-item"' in app
    assert ' href="' in app and 'target="_blank"' in app
    assert 'document.documentElement.dataset.ekhAppLoaded = "true";' in app
    assert f'href="{BASE_PATH}assets/css/site.css' in index
    assert f'src="{BASE_PATH}assets/js/app.js' in index
    assert "app.js?v=20261222-15" in index, "HTML viewer fix must not be hidden by a stale cached app.js"
    assert int(policy["content_max_file_bytes"]) == MAX_SNAPSHOT_BYTES

    records = catalog.get("files", [])
    assert len(records) == catalog.get("total_files")
    checked = 0
    for item in records:
        assert item.get("source_url", "").startswith("https://github.com/"), item.get("path")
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

    # Regression fixtures: the three formula widgets discussed in the viewer recovery.
    widget_names = {
        "widget_a8a8f5d5-061c-49e1-bf9c-cbf293dd2514.html",
        "widget_ddf92369-f8a3-43c7-8e5b-8f9096c6ecb3.html",
        "widget_f6456780-e6ab-4678-af2f-4ae0afdb8312.html",
    }
    widgets = {item["path"]: item for item in records if item.get("repo") == "formulas" and item.get("path") in widget_names}
    assert set(widgets) == widget_names, "All three formula widget records must remain indexed"
    for name, item in widgets.items():
        assert item.get("content_available") is True, f"Formula widget must have a published snapshot: {name}"
        payload = (ROOT / unquote(item["content_url"])).read_text(encoding="utf-8")
        assert payload.strip().lower().startswith("<!doctype html>"), f"Formula widget must be a complete HTML document: {name}"
    unified = (ROOT / unquote(widgets["widget_a8a8f5d5-061c-49e1-bf9c-cbf293dd2514.html"]["content_url"])).read_text(encoding="utf-8")
    close_style = unified.lower().find("</style>")
    style_open = unified.lower().find("<style")
    assert close_style > 0 and (style_open < 0 or style_open < close_style), "Unified widget must either have a valid style wrapper or remain eligible for preview repair"
    for alias in ("widget_ddf92369-f8a3-43c7-8e5b-8f9096c6ecb3.html", "widget_f6456780-e6ab-4678-af2f-4ae0afdb8312.html"):
        alias_source = (ROOT / unquote(widgets[alias]["content_url"])).read_text(encoding="utf-8")
        assert "widget_a8a8f5d5-061c-49e1-bf9c-cbf293dd2514.html" in alias_source, f"Formula alias target changed: {alias}"
    print(f"OK: {checked} snapshot URLs resolve within the Pages project path; viewer and publication limits agree.")


if __name__ == "__main__":
    main()
