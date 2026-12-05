# MythKernel · AI TRPG Framework

[![CI](https://github.com/Eladriel777/MythKernel-AI-TRPG-Framework/actions/workflows/test.yml/badge.svg)](https://github.com/Eladriel777/MythKernel-AI-TRPG-Framework/actions/workflows/test.yml) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE) ![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-43853d) ![Experimental](https://img.shields.io/badge/status-experimental-d4a45a)

**Give an AI Game Master a world it can remember — and a campaign state it can verify.**

MythKernel is an open-source, model-agnostic framework for AI Dungeon Masters (DMs), Game Masters (GMs), and long-running tabletop role-playing games (TTRPGs / TRPGs). It combines an event-sourced campaign engine, long-term agent memory, character-scoped knowledge, rule-grounded state transitions, and context engineering. Its deterministic core has no third-party runtime dependencies.

**Who it's for:** developers building AI-powered tabletop RPG tools, researchers studying long-context agents and persistent worlds, and integrators experimenting with reliable AI-assisted campaigns. It is infrastructure, not a ready-to-play chatbot or a full D&D rules engine.

[中文介绍](docs/README.zh-CN.md) · [Architecture](docs/architecture.md) · [Integration](docs/host-integration.md) · [GM practice](docs/game-mastering.md) · [Case studies](docs/case-studies.md) · [Scope](docs/portability.md)

## MythKernel and MythKernel Lite

MythKernel has a companion project, [**MythKernel Lite**](https://github.com/Eladriel777/MythKernel-Lite-AI-TRPG-Framework), designed for practical long-running AI-hosted campaigns with less routine orchestration and verification work. Both share the same research background but make different architectural tradeoffs.

| Project | Focus |
| --- | --- |
| **MythKernel** (this repository) | Event-sourced state, structured validation, scoped memory, hybrid retrieval and reproducible evaluation. |
| [**MythKernel Lite**](https://github.com/Eladriel777/MythKernel-Lite-AI-TRPG-Framework) | Accepted dialogue archives, persistent campaign state, deep session recovery and lightweight turn transactions, with greater reliance on GM judgment. |

Choose MythKernel for reliability-oriented infrastructure and integration research; choose Lite when reducing routine gameplay overhead is the priority. Both are experimental, and comparative real-play performance has not yet been established.

## Why MythKernel?

Long-running AI campaigns face several recurring problems: forgotten facts, inconsistent resources, characters knowing things they never learned, and regenerated replies accidentally changing history.

| Problem | Architectural response |
| --- | --- |
| A regeneration changes the outcome | Lock dice, isolate draft turns, confirm the exact accepted reply |
| Long sessions lose earlier decisions | Replay canonical events, recover raw history, retrieve scoped evidence |
| NPCs become omniscient | Separate objective world facts from each character's acquired beliefs |
| A model invents mechanical changes | Validate typed state transitions against resources and declared sources |
| Context grows without bounds | Mandatory dependency closure, hybrid retrieval, exact serialized budgets |
| Reliability claims are hard to evaluate | Synthetic regressions, frozen baselines and repeatable evaluation contracts |

The architecture is informed by actual recovery failures, isolated invariant and semantic counterexamples, and observations from real play. Read [15 anonymized case studies](docs/case-studies.md) for the failure mechanisms, design evolution, historical evidence and remaining limitations.

## Quick start

Requires Node.js 20+ and Git. No API key or dependency installation is needed.

```sh
git clone https://github.com/Eladriel777/MythKernel-AI-TRPG-Framework.git
cd MythKernel-AI-TRPG-Framework
npm run demo
npm test
```

The demo issues a locked check, stages an outcome, confirms it with a synthetic acceptance receipt, retrieves character-visible context, and replays the confirmed ledger. The result varies with the dice; the same issued roll remains locked. For contributors, `npm run test:frozen`, `npm run cold-start` and `npm run audit` provide additional checks.

The demo uses original fictional data and synthetic acceptance. No paid API, credentials or external model are required for the deterministic core. For real play, supply authenticated host policies, legally usable source material and a model or human GM.

## Architecture

```mermaid
flowchart TD
    A[Player input] --> H[Trusted host]
    L[(Confirmed event ledger)] --> C[Scoped context and source retrieval]
    H --> C
    C --> M[Model or human GM]
    H --> R[Locked dice]
    R --> M
    M --> D[Proposed narrative and typed events]
    D --> K[Deterministic validation]
    K --> P[Isolated candidate]
    P --> V[Delivery and acceptance]
    V --> L
```

The host supplies independent authorization and acceptance evidence. The model proposes narration and operations; the kernel enforces the supported structural invariants.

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

## Contribute

Useful contributions include synthetic failure cases, independent model evaluations, source adapters, rules adapters, documentation and integration examples. [Open an issue](https://github.com/Eladriel777/MythKernel-AI-TRPG-Framework/issues/new) with a concrete scenario or read [the contribution guide](CONTRIBUTING.md). If the architecture is useful to your research or development, a star helps others discover it.

## License

Apache-2.0. No private campaign state, personal transcripts, commercial adventure text or third-party game assets are included. Bring your own legally usable sources. Contributions should use synthetic regressions and disclose evidence limits. See [CONTRIBUTING](CONTRIBUTING.md).
