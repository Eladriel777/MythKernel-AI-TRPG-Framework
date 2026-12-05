# MythKernel 0.2.1 — first public experimental release

An open architecture for persistent AI game mastering, designed for developers and researchers rather than as a finished chat application.

## Highlights

- Event-sourced campaign state, candidate isolation, exact-reply confirmation and replay.
- Character-scoped knowledge, causal world processes, derived sheets and inventory.
- Partial d20 rule transactions, locked and conditional dice, encounter/rest operations.
- Source-bound adventure manifests, scoped retrieval, BM25/graph/dense ranking and exact context budgets.
- Local reference host with revision CAS, atomic persistence, recovery and scoped authorization contracts.
- Evaluation utilities, frozen regression baseline and read-only engineering cold start.

## Try it

Download the source or clone the repository using Node.js 20+ and Git. Run `npm run demo` and `npm test`. No paid model API or runtime dependency installation is required for the deterministic demo.

## Status

Experimental architecture. The examples use original synthetic data and acceptance receipts. Actual model integration, authentication, complete rules coverage, and long-running human/model campaign evaluation remain open. See the repository documentation for limitations.

Apache-2.0.
