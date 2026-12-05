# Portability and acceptance scope

The public project generalizes methods and executable architecture developed for persistent tabletop role-playing. It has its own repository history and synthetic tests.

| Capability | Public implementation |
| --- | --- |
| State and turn authority | Kernel, typed events, replay, raw conversation anchors, isolated candidates, confirmation receipts |
| Host and recovery | Local atomic store, revision CAS, scoped HMAC authorization, fixed-head source delivery, pending-state continuity |
| Rules and random results | Partial d20 adapter, action economy, HP, damage, saves, spell resource payments, rests, dependent dice batches, session handoffs |
| Entities and independent characters | Derived character sheets, inventory ownership, explicit belief acquisition and disclosure, scoped notes |
| World and adventures | Scheduled processes, bounded clock, local spatial graph, optional source-bound opportunity and phase tracking |
| Context | Perspective and provenance filtering, historical prefixes, BM25, graph expansion, RRF, exact vector request and ranking, packet budgets |
| Source delivery | Versioned source registry, bounded capture, caller-supplied extraction, runtime packet identity and verified receipt policy |
| Evaluation | Retrieval and semantic metrics, trial preregistration, artifact checks, repeated-run statistics, exact decimal cost |
| Maintenance | Read-only fixed-head cold start, dependency plans, source anchors, design rationale, scoped writes and CI |

## Intentional exclusions

Private campaign history and configuration, personal player or character profiles, original dialogue archives and campaign-specific test fixtures, private identifiers, proprietary source text and original Git history are excluded. A user supplies their own legally usable sources and preferences.

## Remaining differences and validation

This is a functional general architecture, not an exact file-for-file port of a private implementation. The public d20 adapter does not implement every ruleset or all specialized cases, including many specialized class and spell effects. Stable natural recovery, linked concentration effects, mid-encounter roster changes, registered movement-only forms, nonmagic extra actions, and short-rest hit dice now have typed implementations. The generic profiles intentionally omit specific character, monster, class and spell data; source verification and special-case eligibility are supplied by the host. Full provider/platform adapters, independently enforced deployment permissions, incremental replay at large scale and real multi-model or human table evaluation remain open. Synthetic tests do not establish semantic reliability. Historical private regression results cannot be represented as public tests; public regression cases are independent synthetic cases.

The [research transfer](research-transfer.md) records generalized research methods, failure patterns, and implementation mapping. It is a synthesis of source material, not a claim to reproduce every prior private test or independently revalidate every publication.

The public regression baseline now has a separate frozen test runner. The original private regression suite depends on private state schemas, fixtures and historical transcripts; it is not published verbatim. The frozen public suite provides forward compatibility evidence for the generalized implementation, not historical equivalence to all private fixtures.
