---
title: Private Knowledge Vault
type: architecture-proposal
status: proposed
---

# Private Knowledge Vault

<badge>PROPOSED — NOT IMPLEMENTED</badge>

## Objective

Provide authenticated, read-only discovery and study of private GitHub repositories without exposing their contents through the public GitHub Pages deployment.

## Required separation

- Public Hub: static Pages artifact containing only verified-public data.
- Private service: authenticated API and isolated private index/content store.
- Identity: GitHub App or equivalent short-lived, least-privilege authorization.
- Client: receives only data authorized for the current session.

## Security invariants

1. No GitHub token in browser JavaScript, HTML, public JSON or Pages artifacts.
2. No private repository names, paths, metadata or content in public catalog files.
3. Private cache and search index are isolated from public build outputs.
4. Access is read-only by default and scoped to explicitly selected repositories.
5. Logs exclude credentials and private file contents.
6. Private access failures fail closed.

## Implementation gate

Before enabling this feature, define the backend deployment target, authentication/session model, storage encryption, retention policy, audit events, backup and recovery process, and threat model.

This page describes a target architecture, not an existing capability.
