# MythKernel · AI TRPG Framework

**An open architecture for persistent AI game mastering.**

MythKernel separates the creative craft of tabletop role-playing from mechanical validation and durable state. It is a model-agnostic, dependency-free CommonJS framework with an optional local reference host. Campaigns, rulebooks, model providers and player preferences are supplied by integrators.

[中文介绍](docs/README.zh-CN.md) · [Architecture](docs/architecture.md) · [Integration](docs/host-integration.md) · [GM practice](docs/game-mastering.md) · [Scope](docs/portability.md)

## Quick start

Requires Node.js 20+ and Git. From a local checkout:

```sh
npm test
npm run demo
npm run cold-start
npm run audit
```

The demo uses original fictional data and synthetic acceptance. No paid API, credentials or external model are required for the deterministic core. For real play, supply authenticated host policies, legally usable source material and a model or human GM.

## Architecture

| Layer | Implemented capabilities |
| --- | --- |
| Canonical state | Typed events, replay, candidate isolation, exact-reply acceptance and historical views |
| Trusted host | Revision CAS, atomic local persistence, authorization, recovery, source registry and runtime delivery contract |
| Rules | Partial d20 rule adapter, health, saves, action economy, movement, spell payments, rest continuity and hit dice, stability, linked effects, registered forms, extra actions, roster changes, locked and conditional dice |
| World | Clock and scheduled processes, local spatial graph, optional adventure opportunity/phase tracking |
| Characters | Derived sheets, inventory, scoped notes, evidence-bound beliefs and disclosure |
| Context | Perspective and temporal provenance, BM25, graph expansion, transitive mandatory dependencies, RRF, vector ranking, exact serialized budgets |
| Evaluation | Retrieval and semantic metrics, repeated trials, artifact checks and decimal cost arithmetic |
| Maintenance | Fixed-head read-only cold start, dependency closure, source anchors, scoped change audit |

## Documentation

- [Runtime assembly](docs/runtime.md), [reference host](docs/reference-host.md), [continuity](docs/continuity.md)
- [Rules and evaluation components](docs/reference-components.md), [dice](docs/dice.md), [entities](docs/entities.md)
- [World and characters](docs/world-and-characters.md), [adventure adapter](docs/adventure-adapter.md)
- [Research and limitations](docs/research.md), [research transfer](docs/research-transfer.md), [maintenance](docs/maintenance.md), [design decisions](docs/decisions.md), [agent entry](AGENTS.md)

## Status: 0.2.1 experimental

A functional generalized architecture, not a finished game application or a complete ruleset implementation. Local persistence and runtime contracts are implemented; independently authenticated production deployment, actual provider adapters, full rules coverage and real model/human campaign evaluation remain open. See [portability and acceptance scope](docs/portability.md). Passing structural tests does not demonstrate excellent GM behavior.

## License

Apache-2.0. No private campaign state, personal transcripts, commercial adventure text or third-party game assets are included. Bring your own legally usable sources. Contributions should use synthetic regressions and disclose evidence limits. See [CONTRIBUTING](CONTRIBUTING.md).
