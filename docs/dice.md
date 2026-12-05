# Dice, pending checks and regeneration

The basic single-roll API persists a stable roll specification and result. For conditional multi-step adjudication use lockBatch or host.rollBatch. Each batch has a unique request ID, session, exact specs, visibility, reasons and optional dependencies on an earlier batch. A repeat of an identical request returns locked results rather than rerolling. Different parameters under the same ID fail. A dependency can require success, failure, critical or ordinary hit, and a private dependency cannot produce a public dependent result.

Additional dice support bounded counts, sides and modifiers. Each result is mechanically recomputed. The pool is limited to 32 result IDs and 100 individual faces per turn, with up to 1000 sides. A candidate must include the complete issued pool in order; new batches cannot be issued after a candidate is generated. These are reference safety limits, not tabletop rules. The host supplies trusted randomness and stable IDs; no model-supplied randomness is trusted.

Announce a public pending check with dice.request-check, including actor-bound spec. The following turn must resolve the actual issued check or explicitly cancel it using the player's actual input. A batch must bind the pending check first. This gives the player a genuine decision/roll boundary rather than jumping through a significant action unasked.

host.handoffBatch preserves the old batch results and their original issuing session; a new session must supply an externally verified recovery handoff. The chain is recorded in the confirmation receipt. The host callback must verify actual authorization and recovery evidence. It is not automatically established by possessing the JSON.

Private rolls are GM-only. dice.publicRows provides a filtered result view; never expose the raw ledger or full roll pool to a player. Batch provenance and content digests are structural, not a signature or proof of a physical dice roll. Use the separate trusted authorization and delivery boundary for untrusted models.
