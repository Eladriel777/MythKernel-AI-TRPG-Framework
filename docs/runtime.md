# Model-neutral runtime assembly

The reference runtime connects the private store, source registry, authorized retrieval and candidate transaction. It does not require a paid model provider. An integrator supplies an actual transport (local model, remote model, or a human-operated chat bridge) and independent delivery/review policies.

1. Obtain the authenticated player's actual input; route clarification, calibration and discussion to side history without advancing the game.
2. Open the pending turn and issue only authorized necessary dice through the host; use batch dependencies for conditional rolls. Persist the exact result.
3. Fix the head and document revision. Use runtime.prepareTurn with the session, relevant actor IDs, required source references, adventure target when relevant and context limits. The GM packet includes the last confirmed raw turn, current scene/encounter/pending check, due world processes, relevant actors, adventure coverage, actual rule excerpts, locked rolls and recent side context. Add critical historical sources explicitly when needed.
4. A required record or source cannot disappear to meet a budget. The complete serialized runtime packet, including actual source text, is counted. Token counts require the caller's real tokenizer. Unknown critical dependencies or conflicts block generation.
5. Supply the exact packet to the actual model through a trusted transport. In runtime.generate, transport returns the actual input bytes, exact response text and transport identity. A separate reviewer examines the result against the source and player agency, and returns actual evidence. The host verifies both independently; do not let a model invent its own transport or review receipt.
6. stageResponse rebuilds the packet from the current store, checks the exact response and source set, binds delivery metadata into the candidate digest and atomically stages the draft using the fixed revision. It does not confirm. Deliver the candidate's player-visible reply and obtain real acceptance, then call host.confirm.

The model draft is JSON with reply, proposals, rollIds and sources. Each proposal is a typed event (type, payload, audience, sources and reason). Source references identify externally registered excerpts; event sources identify earlier canonical events. The host should provide relevant event schemas and examples to the model; the packet is data, not the only prompt or rules authority.

The reviewer should check player intent/agency, actor knowledge, world continuity, dynamic character causality, repetitive/overagreeable expression and open consequences. Check detailed history, resources, module opportunities, relations, language and retrieval at scene boundaries and after significant corrections. Record unresolved issues only when they matter; don't turn every short response into a visible audit or force identical checklists.

A valid receipt proves only the declared external observation and bytes. It does not establish actual narrative quality, model comprehension, or identity unless the deployment supplies a trusted authority. A callback that always returns true is suitable only for clearly labeled synthetic tests.

## Semantic retrieval

views.prepareSemantic derives an exact content-bound request from the permitted view and temporal window. Supply embeddings for the query and all included records, with the exact request digest, record text digests and model/version. views.rankSemantic checks coverage, dimension and nonzero finite vectors, normalizes safely, computes cosine similarity and fuses lexical/dense ranks. An external service may receive only explicitly authorized data; the engine itself does not contact one. Use the resulting rank as semanticRanking in contextFor. Retrieval quality still requires an independent benchmark.
