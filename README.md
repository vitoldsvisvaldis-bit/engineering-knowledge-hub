# Engineering Knowledge Hub

A static, traceable index of engineering knowledge distributed across GitHub repositories.

## Principles

- Source repositories remain authoritative; this Hub is an index, not a replacement.
- No source file is republished automatically.
- Repository visibility and publication scope must be verified before file-level indexing.
- Every indexed artifact should retain its source repository, path, branch/ref and commit SHA.
- Generated catalogs are reproducible build artifacts.
- HTML previews must be sandboxed; Markdown and SVG must be rendered with a safe policy.
- Secrets, credentials, personal data and private-source content must never enter the public catalog.

## Current status

**Foundation / inventory baseline.** The initial repository registry records 14 repositories previously inspected through the connected GitHub accounts. Counts and tree SHAs are an inventory snapshot, not a claim that every repository is public or that every file is approved for publication.

## GitHub Pages

The site is deployed by GitHub Actions from the repository root. In repository Settings → Pages, select **GitHub Actions** as the build and deployment source if Pages is not already enabled.

## Structure

- `config/repositories.json` — source registry and publication policy.
- `catalog/repositories.json` — inspected repository inventory.
- `catalog/files.json` — initial empty file-level catalog.
- `assets/` — site styles and application code.
- `scripts/` — validation and public-source inventory tooling.
- `.github/workflows/pages.yml` — validation and Pages deployment.

## Local validation

Requires Python 3.11+.

```bash
python3 scripts/validate_catalog.py
```

## Publication policy

The registry starts in metadata-only mode. Do not change a source to file-level indexing until its visibility, intended branch, and allowed paths have been reviewed. The workflow must never use a broad private-repository token to publish arbitrary repository contents.
