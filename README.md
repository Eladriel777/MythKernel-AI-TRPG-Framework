# MythKernel · AI TRPG Framework

**An open architecture for persistent AI game mastering.**

MythKernel is an experimental, model-agnostic tabletop role-playing infrastructure: event-sourced campaign state, isolated candidate turns, character-specific memory, hybrid retrieval, world-process lifecycles and reproducible evaluation. It separates mechanical validation from the creative and social craft of game mastering.

[Architecture](docs/architecture.md) · [GM practice](docs/game-mastering.md) · [Host integration](docs/host-integration.md) · [Research and limitations](docs/research.md) · [Continuity](docs/continuity.md) · [Maintenance](docs/maintenance.md) · [Design decisions](docs/decisions.md) · [中文介绍](docs/README.zh-CN.md)

## Quick start

Requires Node.js 20+; no runtime dependencies or paid model API are required for the deterministic core.

```sh
npm test
npm run demo
```

The demo uses entirely original fictional data. It is a local example of the kernel contract, not a complete conversational AI product.

## Implemented

- Canonical append-only turn ledger, event validation, replay and fixed-head recovery.
- Isolated candidate drafts, persisted dice locks, exact-candidate confirmation and rejection.
- Scoped actor beliefs distinct from objective facts; time and provenance-aware context filtering.
- BM25, exact-text lexical cache, graph expansion, reciprocal rank fusion and an optional externally supplied semantic ranking.
- Exact serialized context budgeting, lifecycle transitions, bounded resources, d20 arithmetic and expiring effects.
- Exact decimal token pricing, retrieval metrics, repeated-trial evaluation and risk-scenario tools.
- [Reference host](docs/reference-host.md) with revision CAS, local file persistence, source registry and raw dialogue retrieval.
- [Reference rule arithmetic and experiment audit](docs/reference-components.md): typed damage, health and death transitions, turn economy, movement, rest/payment arithmetic, semantic error scoring, preregistered trials, source-artifact and reviewer coverage checks.

- Fixed-head recovery, exact source-unit delivery, side-conversation history, derived knowledge revisions and optional scoped host authorization.
- Read-only engineering cold start, dependency closure, design rationale and candidate write-set checks.

## Status: 0.1 experimental architecture

This is a first general-purpose extraction and reimplementation, not a full port or a production-ready AI dungeon master. The core does not call an LLM, fetch rulebooks, authenticate host receipts, or automatically validate narrative meaning. The optional reference host provides local file persistence; actual authentication and model delivery integration remain external. Full ruleset adapters, trusted host integration, multi-model experiments and end-to-end campaign acceptance remain work in progress. See [limitations](docs/research.md).

## License

Apache-2.0. No commercial adventure text, third-party game assets, private campaign state or personal transcripts are included. Bring your own legally usable rules and adventures.

Contributions should include synthetic regressions and disclose the limits of their evidence. See [CONTRIBUTING.md](CONTRIBUTING.md).
