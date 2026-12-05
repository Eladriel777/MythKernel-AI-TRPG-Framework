# Architecture

## Principles

The event log is the authority; the current state, character sheets and memory indexes are derived views. Candidate replies must remain isolated until a trusted host observes acceptance. Store relevant world changes, causal commitments and player-visible history, not model chain-of-thought. A tabletop world can remain partially specified; introduce new facts when relevant and consistent.

```mermaid
flowchart TD
  U[Player input] --> H[Host: route and fix ledger head]
  L[Confirmed ledger] --> R[Replay]
  R --> V[Scoped views and context]
  H --> V
  V --> M[Model or human GM]
  M --> D[Draft proposals]
  H --> Q[Locked dice]
  Q --> D
  D --> K[Deterministic kernel]
  K --> C[Isolated candidate]
  C --> A[Host observes acceptance]
  A --> L
```

## Data model

- Turn: input, exact delivered reply, typed events, dice results, source references, previous head, acceptance receipt.
- Event: sequence ID, previous hash, before/after state digest, explicit type, bounded payload, audience, earlier source IDs and audit reason.
- State: actors and bounded resources, monotonic clock, expiring effects, objective claims, per-actor beliefs, lifecycle items.
- Beliefs carry their own text and confidence status. Objective revisions do not silently rewrite what a character believes.
- Empty audience is GM-only; public audience is explicit; named actor audiences scope disclosure. Do not give the model raw internal state in actor mode.
- Lifecycle transitions require recorded trigger, completion, replacement or authorization evidence, depending on transition. A boolean or string is a structural prerequisite, not proof that its meaning is true.

## Retrieval

Filter the permitted view before retrieval. Resolve every event in the transitive source chain; missing, inaccessible and out-of-window sources fail closed. Rank with BM25 and bounded graph expansion or reciprocal rank fusion. External semantic ranking must operate on permitted candidates only. The low-level ranking functions assume a trusted, prefiltered input; use contextFor at the host boundary.

Mandatory context must never silently disappear. Budget the actual serialized text, including IDs and source references. Without a provider tokenizer the token count is unknown. Character counts are not tokens. Mandatory overflow is a stop signal, not permission to cut essential sources.

## Recovery

Fix the expected ledger head, replay the complete canonical history and compare the digest before using derived state. A host should load relevant rules, GM guidance and actual source documents, then reconstruct the selected scene. Reading receipts and hashes cannot establish that an LLM understood the material. Keep raw source records accessible and avoid requiring full history on every short turn.

## Design tradeoffs

Typed operations deliberately replace unrestricted model-written JSON patches. Hashes detect drift relative to a trusted anchor; they do not stop a malicious writer from recomputing history. Retaining an independent authority, host access control and a compare-and-swap publication step is essential for multi-writer deployments. The portable Git blob hash is for content identity, not authentication or cryptographic signatures.

The core deliberately avoids a mandatory vector database, external model or always-running world simulator. Those should be added only when measured needs justify them.

## Integrated domain adapters

[Entities](entities.md) derive character sheets from canonical profiles and resources. [Rules](reference-components.md) apply typed mechanical operations to those same resources. [World and character state](world-and-characters.md) binds beliefs to evidence, movement to spatial routes and clock changes to scheduled processes. The optional [adventure adapter](adventure-adapter.md) tracks source-bound opportunities and phase conditions without prescribing player choices.

[Runtime assembly](runtime.md) binds the exact context and declared sources to a fixed revision and candidate. [Dice batches](dice.md) preserve request identity, outcome dependencies, visibility and verified session handoff. The [reference host](reference-host.md) persists pending and confirmed state with one revision boundary. Deployment policies must control the actual authorization and acceptance channel.
