---
title: EKH Architecture
type: architecture
status: maintained
---

# EKH Architecture

## Design objective

Provide an Obsidian-inspired engineering notebook over GitHub-hosted source material without making the Hub a competing source of truth.

## Knowledge entities

- **Wiki note** — curated explanation, synthesis or research record maintained in the Hub.
- **Repository** — upstream Git repository and its default branch.
- **Artifact** — file or directory at a specific source commit.
- **Relationship** — an explicitly recorded link between knowledge entities.
- **Evidence** — source material supporting a claim, test result or design decision.

## Provenance requirements

Every indexed artifact should retain:

- Repository owner and name.
- Original path.
- Source commit SHA and tree SHA.
- Blob SHA and byte size where available.
- Source URL and snapshot availability.
- Index generation date.

A snapshot is a read-only study copy. It must not be presented as the editable or authoritative source.

## Security boundaries

Public Pages artifacts may contain only verified-public content. A future private vault must use a separate authenticated service and isolated storage. Browser JavaScript must never contain a GitHub token or other long-lived credential.

## Runtime architecture

The current public deployment is static GitHub Pages. It can render committed wiki notes and build-generated public snapshots. It does not provide authenticated private-repository access, server-side search or private persistence.

## Navigation model

The workspace uses three areas:

1. **Explorer** — notes, repository tree, indexed files and saved navigation.
2. **Notebook** — active document tabs and content viewer.
3. **Overview** — document outline, backlinks and provenance.

The graph and relationship layer should be populated only from explicit, reviewable relationship records. Empty data must be shown as empty, not inferred as fact.
