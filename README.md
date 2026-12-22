# Engineering Knowledge Hub

An Obsidian-inspired engineering wiki and digital notebook over GitHub repositories. The Hub is a discovery, reading and relationship layer; source repositories remain authoritative.

## Current capabilities

- Three-pane workspace: Explorer, Notebook and Overview, with larger controls and readable typography.
- Wiki notes stored as Markdown under `wiki/`, versioned in this repository.
- Multi-tab document workspace and reading mode.
- Repository explorer for registered public repositories.
- Indexed file viewer for commit-pinned public snapshots.
- Global search across wiki note content, repository names and indexed file paths.
- Document outline, backlinks from explicit wiki links, and a lightweight backlink map.
- Provenance panel with repository, path, source commit, tree SHA, blob SHA and snapshot status.
- Responsive mobile explorer and overview drawers.

## Source-of-truth and provenance

- Git repositories remain authoritative for source code, models and engineering artifacts.
- Wiki notes are curated context and must not silently replace upstream source files.
- Public artifact records retain source repository, path, commit SHA, tree SHA, blob SHA and size where available.
- Snapshots are read-only study copies pinned to source commits.
- Hidden paths (for example `.github/` and dotfiles) remain metadata-only because GitHub Pages excludes hidden paths from upload artifacts by default.
- The public catalog includes only sources explicitly registered and verified public during the build.

## Security boundary

- Private repositories and their identifiers are excluded from the public registry and Pages artifacts.
- Never put a GitHub token or other credential in browser JavaScript, HTML, public JSON or Pages artifacts.
- Private-repository support is not implemented. The UI exposes an explicit locked Private Vault status; access requires a separate authenticated backend, isolated storage and explicit access policy. No GitHub token is accepted or stored by the static client.
- HTML previews and unsafe embedded content must remain isolated; Markdown is rendered with HTML escaping.

## Workspace navigation

- `wiki/Start-here.md` — workspace landing page.
- `wiki/Architecture.md` — knowledge entities, provenance and system boundaries.
- `wiki/Research-workflow.md` — inspection and evidence workflow.
- `wiki/Private-vault.md` — proposed design only; not an active private access feature.

## Repository structure

- `config/repositories.json` — explicitly registered public sources and publication policy.
- `catalog/repositories.json` — generated public repository inventory.
- `catalog/files.json` — generated file index and provenance.
- `catalog/relationships.json` — explicitly reviewed relationship records; currently empty.
- `content/` — generated, commit-pinned snapshots of allowlisted public files.
- `wiki/` — Hub-managed Markdown notes.
- `assets/css/site.css` — workspace styling.
- `assets/js/app.js` — notebook runtime.
- `scripts/build_catalog.py` — public catalog and snapshot builder.
- `scripts/validate_catalog.py` — catalog and snapshot validation.
- `.github/workflows/pages.yml` — validation and GitHub Pages deployment.

## Known scope limits

- Private Vault is currently an architecture/status view only; there is no OAuth flow, backend API, private repository index or private content reader.

- Search covers wiki note text, repository names and indexed file paths. It does not yet perform full-text indexing across every source snapshot.
- Relationship graph is intentionally limited to explicit links; no semantic relationships are invented.
- Wiki notes are edited through Git in this release; there is no in-browser write/sync editor.
- Tabs are session-local and are not yet persisted as a personal workspace.
- No authenticated private vault or private-repository index exists.

## Local validation

Requires Python 3.11+ and Node.js for JavaScript syntax validation.

```bash
node --check assets/js/app.js
python3 scripts/validate_catalog.py
python3 scripts/validate_workspace.py
```
