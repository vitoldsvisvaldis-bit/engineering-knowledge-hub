#!/usr/bin/env python3
"""Static integrity checks for the Engineering Knowledge Hub workspace."""
from html.parser import HTMLParser
from pathlib import Path
import json
ROOT = Path(__file__).resolve().parents[1]

class Markup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.assets = []
    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if "id" in values:
            self.ids.append(values["id"])
        if tag == "script" and values.get("src"):
            self.assets.append(values["src"])
        if tag == "link" and values.get("rel") == "stylesheet":
            self.assets.append(values.get("href", ""))

def main():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    parser = Markup()
    parser.feed(html)
    assert len(parser.ids) == len(set(parser.ids)), "Duplicate HTML id attributes"
    required = {
        "global-search", "search-overlay", "overlay-search", "search-results",
        "note-tree", "repository-tree", "document-content", "document-status",
        "document-outline", "backlinks", "source-overview", "knowledge-map",
        "mobile-nav-toggle", "mobile-overview-toggle"
    }
    missing = required - set(parser.ids)
    assert not missing, f"Missing required workspace elements: {sorted(missing)}"
    assert any("assets/js/app.js?v=" in asset for asset in parser.assets), "Notebook JavaScript asset is not referenced"
    assert any("assets/css/site.css?v=" in asset for asset in parser.assets), "Notebook stylesheet is not referenced"
    js = (ROOT / "assets/js/app.js").read_text(encoding="utf-8")
    css = (ROOT / "assets/css/site.css").read_text(encoding="utf-8")
    assert 'document.documentElement.dataset.ekhAppLoaded = "true"' in js
    assert "mobile-nav-open" in js and "mobile-overview-open" in css
    note_paths = [
        "wiki/Start-here.md", "wiki/Architecture.md",
        "wiki/Research-workflow.md", "wiki/Private-vault.md"
    ]
    notes = {}
    for rel in note_paths:
        path = ROOT / rel
        assert path.is_file() and path.stat().st_size > 0, f"Missing wiki note: {rel}"
        content = path.read_text(encoding="utf-8")
        assert any(line.startswith("title:") and line.partition(":")[2].strip() for line in content.splitlines()), f"Missing title front matter: {rel}"
        notes[rel] = content
    for rel, content in notes.items():
        cursor = 0
        while True:
            start = content.find("[[wiki/", cursor)
            if start < 0:
                break
            end = content.find("]]", start + 2)
            if end < 0:
                break
            target = content[start + 2:end].strip()
            target = target if target.endswith(".md") else target + ".md"
            assert (ROOT / target).is_file(), f"Broken wiki link in {rel}: [[{target}]]"
            cursor = end + 2
    private_note = notes["wiki/Private-vault.md"]
    assert "PROPOSED" in private_note and "NOT IMPLEMENTED" in private_note
    registry = json.loads((ROOT / "config/repositories.json").read_text(encoding="utf-8"))
    for source in registry.get("sources", []):
        assert source.get("visibility") == "public" and source.get("verified_visibility") is True
    assert (ROOT / ".nojekyll").is_file(), "Missing .nojekyll marker"
    print(f"OK: workspace markup, assets, {len(notes)} wiki notes, internal links and public-source boundary.")
if __name__ == "__main__":
    main()
