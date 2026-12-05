# Reference rules and experiment components

The portable components in this document supplement the original generic kernel. They preserve useful rule and evaluation arithmetic without embedding any specific campaign, player, adventure, class profile or proprietary source text.

## D20 reference rules

src/d20-reference.cjs is an optional set of pure deterministic functions. It is not a complete D&D rules engine. The optional canonical d20 event adapter in src/d20-adapter.cjs now integrates the reference arithmetic into the event reducer and validates it again on replay.

- typedDamage: applies explicitly registered unconditional immunities, resistances and vulnerabilities to disjoint damage components.
- healthTransition: temporary HP, HP bounds, damage, healing, zero-HP transitions, massive damage, concentration check arithmetic and explicit temporary HP replacement.
- deathSave: natural 1 and 20, success/failure counters, stable/dead states and duplicate-turn rejection.
- restResources: explicit per-resource recovery policy; missing policies stay unknown.
- spellPayment: verified grant and registered payment source, slot level, remaining resources and one-slot-per-turn flag.
- beginEncounter/combatTransition: initiative order, current turn, actions, bonus actions, reactions, shared movement, dash and round-time accounting.

The adapter binds declared source references and issued concentration/death-save dice, uses canonical HP and spell resources, and records encounter turns and rest timing. Governed resources cannot be altered through generic resource changes. Geometry, special rule exceptions, spell effects, interruption eligibility and full character-creation rules still require adjudication. A source registry verifies bytes; a source reference alone is not evidence of semantic rule fidelity. Do not update a second independent HP or combat state alongside the canonical ledger. The functions are tested with original synthetic data; those tests are not a claim of full official-rules coverage.

## Experiment infrastructure

src/benchmark.cjs generalizes the previous semantic and experimental audit methods. Evaluate fact assertions and uncertainty explicitly; forbidden knowledge still counts when phrased as uncertainty. Check evidence completeness, permitted evidence, knowledge routes, time scope, abstention consistency and grounded precision/recall. Evaluate judgment, execution and naturalness separately. Missing reviews and missing trials remain visible.

planIndependentTrials freezes model, version, prompt, scenario variant and repetition. The packet excludes case rubrics. Contract v2 distinguishes scenario-only, fixed-context and interactive-native delivery. The artifact auditor verifies exact request text, input digest, raw output hash, trace hash, execution identity, failure state, measured latency and optional observed token cost. The review auditor binds reviews to exact completed outputs and checks expected reviewer coverage. Neither proves independent execution or reviewer identity; the external host must provide that evidence.

planPaidTrialBudget uses exact decimal rates and conservative input-rate bounds, with a declared currency and maximum request/token budgets. It provides an arithmetic preflight result only. It does not authorize paid calls or enforce provider usage. No model is invoked by these components. Unknown charges and timeouts require conservative accounting at the host.

Test corpus: use synthetic cases that include negated actions, rejected drafts, false observations, unsupported inference, out-of-window sources, stale beliefs, repeated patterns, resource overspend, rules-source mismatches, hidden-knowledge leakage and unjustified state changes. Freeze holdout cases, separate the evaluator from the generator, preserve failures, randomize presentation order and report missing data. Do not assert production reliability based on smoke tests.

### Canonical adapter contract

Use actor.create with an hp resource, then d20.profile with explicit health metadata, unconditional traits, movement speeds, grants, resource recovery policy and concentration modifier. All d20 events carry a reference present in the current draft's sources. They are GM-only; describe player-visible consequences through separately authorized observations. No duplicated HP total is stored in the profile. The adapter uses lazy state fields so campaigns that never opt in retain their original state representation. See test/integrated-rules.cjs for executable examples.

Current limitations: concentration is tracked as a flag and pending DC, not a complete effect graph; damage rolls and initiative are adjudicated inputs (only the specified saving throws are bound to locked dice); combat joining/leaving and stable natural recovery are implemented through the extended adapter. The adapter is a partial, original generic profile system, not a complete official rulebook.

## Extended canonical operations

`src/d20-extended.cjs` implements medicine stabilization with an actor-bound check, one locked d4 recovery timer, due recovery, registered hit dice and Constitution modifiers, explicit interruption/resumption and short-rest benefits, registered movement-only forms outside combat, bounded nonmagic extra actions, roster joining/exiting and concentration-effect linking. HP and resource changes are canonical. Expiry, loss of concentration and rest interruption from actual damage/encounter entry are derived from state. Long rests support an explicit sleep/light-activity evidence path and a compatibility adjudication path; the latter does not independently verify those conditions. The implementation still needs host adjudication of eligibility, spell effects, movement modifiers, special exceptions and profile authority. See `test/extended-rules.cjs`.
