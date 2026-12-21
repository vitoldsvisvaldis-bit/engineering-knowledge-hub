---
title: Research Workflow
type: method
status: maintained
---

# Research Workflow

## 1. Discover

Start from a project or engineering concept. Search the Hub by repository, path or document content. Use the Explorer to inspect the repository structure.

## 2. Inspect

Open the source artifact in the Notebook. Check its commit identity, path, blob SHA and size before relying on its contents.

## 3. Connect

Create or update a Wiki note when a source artifact needs engineering context. Link related notes with wiki links such as [[wiki/Architecture]]. Keep source references explicit.

## 4. Evaluate

Separate observed facts from interpretation:

- **FACT** — directly supported by inspected source or reproducible measurement.
- **INFERENCE** — reasoned conclusion from available facts.
- **HYPOTHESIS** — testable proposition not yet verified.
- **UNVERIFIED** — information whose source or current validity is unknown.

## 5. Validate

Record the test method, environment, expected result, observed result and relevant commit. Do not convert an unexecuted proposal into a verified result.

## 6. Preserve

Keep authoritative changes in the original repository. The Hub should point to the source commit and expose drift when the indexed source is refreshed.
