# Engineering Knowledge Hub

A static, traceable discovery layer for engineering knowledge distributed across GitHub repositories.

## Principles

- Source repositories remain authoritative; this Hub is an index, not a replacement.
- Only repositories verified as public are listed in this public Hub.
- Private repositories and their identifiers are excluded from the public registry.
- The file catalog stores paths, sizes, hashes and source commit references. Only explicitly allowlisted file formats from verified-public repositories are snapshotted for same-origin in-page viewing; private repositories are excluded.
- Every indexed artifact retains its source repository, path, branch/ref and commit SHA.
- Generated catalogs are reproducible build artifacts.
- HTML previews must be sandboxed; Markdown and SVG must be rendered with a safe policy.
- Secrets, credentials, personal data and private-source content must never enter the public catalog.

## Current status

**Public catalog + allowlisted content snapshots.** The build inventories verified-public repositories and publishes same-origin snapshots for allowlisted formats within the configured size limit. Repository tree counts and file records are point-in-time snapshots. Private sources are deliberately excluded.

## GitHub Pages

The site is deployed by GitHub Actions from the repository root. The workflow attempts to enable Pages automatically using its scoped `pages: write` permission. If GitHub account or repository policy prevents this, enable it manually in repository Settings → Pages → Build and deployment → Source: **GitHub Actions**.

## Structure

- `config/repositories.json` — public source registry and publication policy.
- `catalog/repositories.json` — inspected repository inventory.
- `catalog/files.json` — path-level file catalog with provenance and snapshot availability metadata.
- `content/` — build-generated, commit-pinned snapshots of allowlisted public files; generated at deployment time.
- `catalog/relationships.json` — evidence-backed relationships (currently empty).
- `assets/` — site styles and application code.
- `scripts/build_catalog.py` — reproducible public-source path inventory builder.
- `scripts/validate_catalog.py` — validation and publication guardrails.
- `.github/workflows/pages.yml` — validation and Pages deployment.

## Local validation

Requires Python 3.11+.

```bash
python3 scripts/validate_catalog.py
```

## Publication policy

All public sources currently use metadata-only publication mode: paths and provenance are indexed, but file contents are not copied into the Hub. Content extraction, previews, semantic indexing and cross-repository relationships require separate review and explicit path allowlists. Private repositories require a separate non-public workflow and must never be published through a broad token.
