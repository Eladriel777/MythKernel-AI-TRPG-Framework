# Case studies: why the architecture evolved

These cases are anonymized accounts of failures, corrective decisions and evidence from the predecessor project. They are retained because a decision without its triggering failure can be difficult to apply correctly in a new situation. They are not a fictional campaign, a collection of player preferences, a new empirical study, or a list of bugs all still present in MythKernel.

**Evidence labels:** observed operation = an actual runtime, maintenance or recovery incident; reproduced defect = an actual isolated execution accepting a counterexample; human observation = recorded feedback or a review of real play, not a statistically representative result; design risk = an identified concern, not necessarily an observed failure. Historical verification below describes the predecessor's records. Public test links identify related generalized regressions, not a rerun of the original private fixtures. Private source text, identities, commit IDs, timestamps, scene details and private links are deliberately omitted. Exact aggregate measurements are retained only where they aid technical interpretation. Public readers cannot independently verify the private evidence; they can run the public tests and inspect the current implementation. Do not infer a historical defect rate or present effectiveness from this selected set.

## CS-01 — A complete reading report concealed incomplete delivery

**Evidence:** observed recovery failure, followed by a documented correction and isolated regression tests.

- **Before:** the recovery procedure treated the requested range of a large history read as if the complete returned text had reached the model.
- **Failure:** a tool response covering a large requested range was truncated. Part of a substantive comparison was missing, but the recovery report claimed full coverage. A second review found the omission, reread it, and withdrew the claim. A separate gap in the archived conversation excluded later decisions that superseded earlier instructions.
- **Diagnosis:** requesting text, receiving it, delivering it to the model, understanding it and being able to retrieve it later are separate conditions. A coverage count based on requested ranges measures the wrong thing.
- **Evolution:** preserve the old original archive; append the missing original tail rather than replacing the common history. Separate logical ranges from actual delivery units. Split long text without loss, check order, exact boundaries and content identities, and preserve resumable progress. Require independent semantic review and explicit permission separately from structural recovery. Repeated source bytes may be explicitly reused within one recovery.
- **Historical evidence:** a normal synthetic complete receipt and explicit byte reuse passed; fifteen targeted negative receipt cases were rejected, including truncation, missing units, wrong boundaries, stale versions and inconsistent ledger anchors. A real archive splitting plan was checked for lossless reassembly. Actual complete independent semantic recovery was still outstanding at that stage.
- **Public mapping:** [continuity](continuity.md), [maintenance](maintenance.md), [continuity tests](../test/continuity.cjs), [engineering tests](../test/engineering.cjs).
- **Remaining boundary:** exact delivery is not comprehension. A synthetic receipt is not evidence that the actual platform showed a particular source to a model.

## CS-02 — Maintaining the maintenance system

**Evidence:** observed repository drift and actual targeted mutation testing.

- **Before:** a machine inventory and manually maintained human navigation duplicated related metadata. Old runbook procedures remained beside the current ones.
- **Failure:** file counts agreed, yet the rendered navigation table was interrupted and fourteen descriptions differed between the two inventories. A legacy entry point could be mistaken for the current game entry. A single large audit hit tool limits. The first negative test for a broken navigation table accidentally mutated a different table.
- **Diagnosis:** a matching count cannot detect semantic drift; redundant sources and untested test preconditions undermine maintenance. Adding another manual checklist would create another surface to maintain.
- **Evolution:** generate navigation from a single inventory, route old utilities to the canonical implementation where appropriate, split one audit into independently runnable stages, and preserve the historical evidence. Correct the test to target the actual table. Require evidence that maintenance itself was reviewed without creating a parallel oversight system.
- **Historical evidence:** the record reports 110 assertions and a 100-turn isolated transaction run; three deliberate source mutations (removing navigation validation, removing maintenance review, and relaxing the recovery-version gate) each made the relevant test fail. The historical tests and live state were unchanged.
- **Public mapping:** [maintenance](maintenance.md), [engineering planner](../src/engineering.cjs), [publication audit](../scripts/audit.cjs), [frozen regression runner](../scripts/frozen-regression.cjs).
- **Remaining boundary:** the public repository has a simpler navigation structure, not an exact port of the old inventory renderer. File-level checks do not establish coherent instructions or prove every mutation is detected.

## CS-03 — A valid-looking transaction violated fundamental invariants

**Evidence:** reproduced defect using cloned real state and synthetic candidate operations; historical CI subsequently verified.

- **Before:** specialized validation existed, but candidate application and replay did not enforce identical invariants.
- **Failure:** an old implementation accepted schema downgrade, malformed or missing dice evidence, a missing narrative record, and changed pending-check identity/parameters. Numeric strings were accepted where numeric dice arithmetic was expected. These counterexamples were actually exercised through the old candidate or replay paths, not merely hypothesized.
- **Diagnosis:** validation of one path does not protect another. Model-controlled objects cannot be trusted as canonical parameters, and a migration compatibility path is unsafe as a normal turn path.
- **Evolution:** require the current schema for new operations, monotonic time, stable pending-check identity, validated dice arithmetic and cross-checks between accepted raw turns and event history. Reapply the same checks on replay. Preserve old legitimately migrated data and unknown historical dice; never invent missing faces.
- **Historical evidence:** 21 added turn-regression assertions brought the tested group to 63; the isolated 100-turn pipeline passed. The recorded fixed-candidate independent CI was successful (status rechecked during anonymization). The invalid operations did not enter the live campaign.
- **Public mapping:** [dice](dice.md), [architecture](architecture.md), [core tests](../test/run.cjs), [batch tests](../test/dice-batches.cjs).
- **Remaining boundary:** supported typed invariants and replay do not establish actual random issuance, actual user permission, or the legality of a model's narrative.

## CS-04 — Source coverage and role-action checks could be bypassed

**Evidence:** reproduced five isolated negative cases; historical CI subsequently verified.

- **Before:** the adventure and role-play validation relied on a versioned runtime gate, source coverage fields and self-checks.
- **Failure:** lowering the gate version removed a required self-check; a wrong adventure source could stand in for a required page; an actor's recorded action contradicted a declaration that the actor was absent; a conditional opportunity could be closed without its original source; a string-valued blocking flag evaded its intended meaning.
- **Diagnosis:** checking the presence of a field is weaker than checking the source identity, state transition and cross-field consistency it represents.
- **Evolution:** enforce the current contract version and boolean types, actual source identity/ranges, state-change evidence and consistency with recorded actions. Preserve conditional opportunities and player choice rather than adding a linear plot. Record a genuinely omitted opportunity as a repair obligation instead of retroactively asserting that the player declined it.
- **Historical evidence:** 15 additional turn-regression assertions brought the group to 79; two independent candidate CI runs succeeded (statuses rechecked during anonymization). Real history remained untouched. Selected source pages were checked; this was not a complete new reading of the adventure.
- **Public mapping:** [adventure adapter](adventure-adapter.md), [adventure tests](../test/adventure.cjs), [world and characters](world-and-characters.md).
- **Remaining boundary:** source references and coverage cannot prove that a human-readable source supports an invented interpretation. The public module-neutral manifest is a generalized contract; no commercial adventure is published.

## CS-05 — Knowledge and identity could be rewritten without acquisition

**Evidence:** reproduced defect in actual application code using a cloned knowledge table.

- **Before:** character-specific knowledge was stored, but ordinary updates could still change the underlying record without a defensible acquisition route.
- **Failure:** five old-program counterexamples passed: silent replacement of a prior claim, replacement of registered identity, creation of a claim without source, knowledge attributed to a check that never occurred, and recollection of knowledge never previously acquired.
- **Diagnosis:** objective facts, identity, actor beliefs and evidence of acquisition are distinct. A memory field alone cannot distinguish observing, being told, inferring, remembering or inventing a fact.
- **Evolution:** preserve versions and stable identity; record new facts with sources and explicit revision links. Bind check acquisition to the actor's actual issued roll, reports to an actual accessible disclosure by a speaker who knows the information, and memory to a pre-existing belief. Allow genuine uncertainty after failure. Build an actor-specific view from confirmed state, not from the GM's complete context.
- **Historical evidence:** 21 additional assertions brought the turn-regression group to 100. Counterfactual hidden-fact edits were tested for unchanged actor projection; candidate beliefs were excluded before confirmation and reflected only after confirmation for the relevant actor. These are program-level observations, not independent actor-generation results.
- **Public mapping:** [world and characters](world-and-characters.md), [knowledge tests](../test/world-knowledge.cjs), [history projection](../src/history.cjs).
- **Remaining boundary:** the model may omit a dependency or produce an implicit hint. True actor isolation requires appropriate actual model inputs; structured knowledge acquisition does not prove natural-language faithfulness.

## CS-06 — Full state-difference coverage still failed at meaning

**Evidence:** two rounds of actually reproduced isolated counterexamples.

- **Before:** domain validators protected selected resource and rule changes; a generic patch route could alter other state.
- **Failure, first round:** candidate generation and confirmation accepted unadjudicated money, experience, inventory, attributes, armor class, spell-resource maxima and a year of elapsed time.
- **Evolution, first round:** derive the complete set of actual before/after differences; assign responsibility to existing domain operations; require evidence for the exact uncovered scope; disallow a parent object from disguising changes to its children. Protect metadata and stable identity separately. Bind player actions to actual input.
- **Failure, second round:** after that improvement, the actual candidate and confirmation functions still accepted four semantic negatives under synthetic authorization: negation treated as consent, implicit knowledge leakage, a fabricated observation, and an irrelevant source used to justify abnormal experience. A normal purchase passed as a positive control.
- **Diagnosis:** state-difference coverage limits and explains writes, but it cannot infer whether natural language expresses authorization, whether evidence really supports a claim, or whether a reward is justified.
- **Decision:** retain deterministic checks for what they can establish; do not proliferate generic mandatory prose fields, keyword filters or action taxonomies in the hope of guaranteeing semantics. Bind actual inputs, outputs and sources for separate, competent review. Preserve the failed trials.
- **Public mapping:** [runtime](runtime.md), [runtime tests](../test/runtime.cjs), [research transfer](research-transfer.md).
- **Remaining boundary:** these were actual isolated semantic failures, not evidence that the published implementation accepts exactly the same fixture today. The public kernel uses narrower typed operations and independent review callbacks rather than the original catch-all patch contract. No claim of general semantic safety follows.

## CS-07 — CI and signatures did not create an independent trust boundary

**Evidence:** actual permission inspection, independent CI, and actual isolated runtime experiments.

- **Before:** the project had signed-request experiments, CI, protected-by-convention state and documented instructions to call the validator.
- **Failure/risk:** actual repository metadata showed that the model's connection could administer and push to the same unprotected authoritative branch. Thus a passing CI run or a model promise could not prevent a direct write outside the intended execution path. An administrative API request was also refused; its unavailable details could not be inferred. This was a demonstrated capability gap, not evidence that a malicious production write occurred.
- **Evolution:** use one canonical core behind a separately controlled executor, externally held credentials, exact request binding, atomic compare-and-swap, idempotence and readback. Separate recovery, game authorization and engineering publication. Keep independent source capture and delivery observations distinct from semantic understanding.
- **Historical evidence:** actual independent Node/Git CI exercised temporary bare repositories, simultaneous writers and repeated dice requests. Actual source transport probes established receipt of source bytes, not their interpretation. A later isolated native-chat experiment exercised the existing pure-JS core, persisted locked dice and regenerated candidates, selected a non-latest draft, verified writes, and reread the branch. A persistent service was not necessary for those demonstrated mechanical operations.
- **Decision tradeoff:** don't introduce a server or platform-specific dependency solely to reproduce an already demonstrated operation. Deploy an independent host for the genuinely missing trust properties; if unavailable, state the limitation rather than claiming equivalent protection.
- **Public mapping:** [reference host](reference-host.md), [continuity](continuity.md), [authorization tests](../test/authorization.cjs), [file-store tests](../test/file-store.cjs).
- **Remaining boundary:** the predecessor's signed executor and the public HMAC reference helper differ. Neither a local test nor possession of the library establishes production credential isolation or independent user acceptance.

## CS-08 — Retrieval admitted future information, undercounted budgets and rewarded evasive uncertainty

**Evidence:** documented source defects, candidate fixes and evaluation changes; pre-change benchmark CI rechecked.

- **Before:** a record could pass a temporal window when any one of its sources matched; unparseable or undated sources could pass. The budget counted record body text only. Evaluation counted explicit assertions but not claims phrased as uncertain.
- **Failure:** a record with both old and newer provenance could bring the newer version into an older window; identifiers and serialization separators consumed unaccounted context; uncertainty could evade evidence/leakage evaluation. A case-level abstention also lacked a strict contract. These are demonstrated implementation defects; actual production leakage frequency was not measured.
- **Evolution:** require known valid window boundaries and every relevant provenance event within the window; reconstruct historical state from an event prefix. Count the serialized packet, including identifiers and separators. Derive immutable knowledge revisions with evidence. Evaluate uncertain claims for evidence and leakage; explicitly validate abstention, incomplete coverage and temporal scope. Separate fact accuracy from evidence and acquisition-route accuracy.
- **Historical evidence:** the preceding fixed benchmark passed 76 current and 66 frozen tests. The record then described the new fixes as candidate changes awaiting their own CI; those prior results must not be attributed to the new candidate.
- **Public mapping:** [retrieval](../src/retrieval.cjs), [dependency tests](../test/dependency-context.cjs), [evaluation](../src/evaluation.cjs), [benchmark tests](../test/experiment.cjs).
- **Remaining boundary:** conservative full-provenance filtering can reduce recall; it does not by itself reconstruct the historical truth of a current record. Character counts are not provider tokens, and a retrieval metric is not answer quality.

## CS-09 — An independent review exposed a self-reported context gate

**Evidence:** five external-to-the-current-run agent reports, followed by actual source inspection; not a strictly blind trial.

- **Before:** selected record identifiers, declared sources, scope and budget metadata were accepted as sufficient evidence of a constructed context.
- **Failure:** reviewers identified that the gate trusted these declarations without rebuilding the actual content. Source inspection confirmed this gap. A test intended to exercise multiple anchored slices also failed because its fixture did not produce multiple slices. The previous CI failed.
- **Evolution:** reconstruct expected records and validate content, provenance, perspective, mandatory set and actual budget accounting. Correct the slicing test to force multiple slices and separately test full reassembly. Keep lifecycle proposals distinct from canonical mutations and require evidence-bound scoring. Later bind the fixed reconstructed packet, observed model request, exact draft and source evidence.
- **Historical evidence:** reviewer suggestions were checked against code rather than accepted as proof; some reviewers had project background. A later signed-delivery path was tested using synthetic signatures and temporary Git fixtures, not production transport observations.
- **Public mapping:** [runtime](runtime.md), [runtime tests](../test/runtime.cjs), [dependency-context tests](../test/dependency-context.cjs).
- **Remaining boundary:** actual independently controlled transport and semantic use of the packet still need deployment-specific evidence.

## CS-10 — Recovery machinery consumed the work it was meant to enable

**Evidence:** observed engineering continuation failures and a measured fixed-source planning exercise.

- **Before:** large history reads and detailed recovery reports were used even for narrowly scoped engineering work. A native read-only dependency planner already existed, but was not consistently used.
- **Failure:** a continuation spent substantial context on recovery while deferring the requested work. A later restart repeated the pattern and considered returning to whole-history reading. The connector could retrieve the planner's statistics but initially lacked an equally usable complete locator plan.
- **Evolution:** execute the existing planner first at a fixed commit; retrieve mandatory shared judgment sources and dependency closure, then follow real function/heading anchors and expand where needed. Expose the same plan through the available read-only CI path. Do not create another status database or substitute a long prompt for execution. Separate engineering cold start from full game recovery.
- **Historical evidence:** an actual fixed-version exercise located 41 segments across 18 dependencies. The total dependency text was 521,499 characters; the initial located segments were 61,435 characters. The recorded values matched the independent planner log, and the corresponding historical CI status was rechecked as successful. This was a comparison of selected text sizes, not full-context consumption, latency, model understanding or proof of a blind continuation.
- **Public mapping:** [maintenance](maintenance.md), [cold-start CLI](../scripts/cold-start.cjs), [engineering tests](../test/engineering.cjs).
- **Remaining boundary:** targeted recovery can omit an unforeseen dependency; escalate scope where warranted. Explicit full-history requirements are not silently replaced by targeted plans.

## CS-11 — A price calculation and a direction checklist looked exact but were not

**Evidence:** source-confirmed defects and candidate regression changes.

- **Before:** the cost evaluator used binary floating point, and a task dependency planner checked paths and cycles without requiring all global work directions or shared judgment sources.
- **Failure:** decimal costs could accumulate representation error. A structurally complete local task plan could omit whole research directions and shared sources. Missing usage could not be treated as free.
- **Evolution:** use decimal price representations and integer usage counts with exact per-currency aggregation; retain failed paid attempts, distinguish observed and unknown usage, and keep numeric compatibility output secondary. Map task scope to all work directions from one maintained source and include shared judgment dependencies even for local tasks.
- **Historical evidence:** candidate positive/negative cases were added for exact amounts, invalid rates, currency aggregation, missing direction and missing source; the historical record explicitly separated the preceding successful CI from the then-unverified candidate. No provider billing experiment was conducted in that change.
- **Public mapping:** [evaluation](../src/evaluation.cjs), [engineering](../src/engineering.cjs), [reference tests](../test/reference.cjs), [engineering tests](../test/engineering.cjs).
- **Remaining boundary:** arithmetic accuracy is not real billing accuracy if the usage or price snapshot is wrong or absent.

## CS-12 — A local narrative preference became a global generation pattern

**Evidence:** concrete recorded human feedback, one positive correction, and a separately labeled earlier-use observation.

- **Before:** the model reused established motifs and conversational tendencies as a way of maintaining continuity.
- **Failure:** a local design motif was repeatedly applied to unrelated design choices; a specific incidental object was repeatedly surfaced. The player corrected both. Another recorded observation described a risk from earlier AI play: a short, unusual scene could shift the tone of the entire world. That earlier-use observation was not established as a separate incident in this campaign.
- **Evolution:** preserve world facts and actual agreed constraints while separating them from repetition induced by recent context. Scope mood to its scene unless a durable causal or relationship change occurs. Keep concrete negative examples available to targeted review rather than reciting them in each creative prompt. Do not delete valid facts or impose opposite stereotypes to demonstrate compliance.
- **Historical evidence:** a design revision was accepted; the next response after the incidental-object correction omitted it but still repeated an unnecessary out-of-character explanation of the restriction. That was not evidence of reliable long-term adherence.
- **Public mapping:** [GM practice](game-mastering.md), [research transfer](research-transfer.md).
- **Remaining boundary:** this is a generalizable overgeneralization failure, not a rule about any particular motif, object or style. No private preference or original line is included.

## CS-13 — Independent characters became functions, and pacing became a task queue

**Evidence:** review of actual recorded play and human correction; diagnostic interpretation separated from direct feedback.

- **Before:** the architecture emphasized independent companions, consistent knowledge and progress through the adventure.
- **Failure:** the review found a documented instance of insufficient companion independence followed by direct correction; later there were successful independent judgments and collaboration as well as recurring functional helper behavior. Some character interactions repeatedly relied on a single recognizable trait. Numerous scenes quickly returned to next-action planning. The same review found effective quiet conversation, differentiated character backgrounds and concrete spatial/sensory descriptions. Some planning responses were appropriate because the player explicitly requested guidance.
- **Diagnosis:** function, agency, personality and literary expression are distinct. A character's independent activity can be meaningful without demanding a speech or disagreement every turn. A reasonable short reply or moment of silence is not automatically a failure.
- **Evolution:** preserve character history, circumstances and relationships; evaluate actual causal reasons for behavior instead of counting autonomy signals. Provide help when needed without making optimal task order the default. Retain descriptive and interpersonal space even when it doesn't advance the adventure. Do not transform source-coverage repair into player work.
- **Historical evidence:** the review compared actual earlier and later game exchanges and documented both effective and weak passages; it did not measure a representative defect rate or claim universal world-centric bias. Specific subsequent hosting guidance was amended. Its long-run effect remained unverified.
- **Public mapping:** [GM practice](game-mastering.md), [world and characters](world-and-characters.md).
- **Remaining boundary:** the public system needs real comparative play tests and literary judgment. No artificial quotas for actions, dialogue, sensory detail or conflicts can guarantee this quality.

## CS-14 — A correction about restraint risked suppressing literary richness

**Evidence:** actual successive corrections during professional-hosting research.

- **Before:** efforts to show independent characters and an active world encouraged explicit signs of everyday life; the corrective guidance was tightened to reduce gratuitous reactions and detail.
- **Failure/risk:** the revised wording could also suppress meaningful literary description and natural interaction. A subsequent correction explicitly separated restrained *display of system behavior* from the artistic quality of scene writing.
- **Evolution:** make restraint apply to deliberate demonstrations, mechanical narration, irrelevant incidents and repetitive performance. Evaluate literary detail independently for artistic and experiential value. Leave established causal interaction and natural expressive language intact. Put concise positive hosting principles on the normal reading path; reserve detailed counterexamples for review.
- **Historical evidence:** the wording was revised before publication of the candidate guidance. Prior structural CI did not validate the new literary behavior. This is evidence of a design correction, not a demonstrated quantitative improvement.
- **Public mapping:** [GM practice](game-mastering.md), [research transfer](research-transfer.md).
- **Remaining boundary:** never interpret the case as a universal preference for short responses or a ban on everyday life. The remedy requires professional judgment rather than another lexical restriction.

## CS-15 — Mechanically successful play could be practically unusable

**Evidence:** actual play transcript review, measured end-to-end timings and a later isolated optimization.

- **Before:** frequent source, state, archive and transaction checks were exposed through progress messages. The ordinary interaction path repeated large mechanical assembly inputs and outputs.
- **Failure:** routine file/segment operations intruded into play; one genuine implementation error stopped an adjudication, which appropriately required a short truthful explanation. A transcript review of 12 actual action-to-final-reply intervals recorded a median of 164.7 seconds (range 117.8–310.4). That interval included generation, tools and correction. It was not pure model inference time. Later feedback identified rapidly exhausted conversation context as another practical cost.
- **Evolution:** distinguish routine hidden maintenance from material blockers; reuse the canonical executor, retain compact mechanical results and avoid repeated remote intermediates. Do not compress away essential adventure/rule text, relevant dialogue, character experience, decisions or necessary narration to meet a budget. Compare ordinary and complex actions separately; fall back to the canonical path when unsupported.
- **Historical evidence:** an isolated native-adapter trial compared a 1,096-character synthetic compact operation specification with a 3,020-character native representation, a reduction of about 63.7% for those serialized specifications only. The recorded native continuation results were structurally identical and five adverse inputs were rejected. A second consecutive isolated turn and side-conversation append were checked; the live state was not changed by those experiments. Subsequent CI found a missing maintenance-index entry and an old archive-test assumption invalidated by existing runtime archives. Both findings were recorded; the latter fixture was corrected using the actual old archive state instead of weakening its append/continuity assertions.
- **Public mapping:** [runtime](runtime.md), [continuity](continuity.md), [maintenance](maintenance.md), [runtime tests](../test/runtime.cjs).
- **Remaining boundary:** this comparison did not measure actual provider tokens, whole-turn latency or improved human play. The public runtime is a model-neutral generalization, not the predecessor's compact platform-specific adapter. Measure real operational cost before claiming improvement.

## Using the cases

Start from the concrete failure mechanism, identify the affected layer, and check whether the current situation shares its causal conditions. Read [architectural decisions](decisions.md) for current tradeoffs, [research transfer](research-transfer.md) for methods and bibliography, and [portability](portability.md) for differences in the public implementation. Treat a case as an aid to reasoning, not an instruction to reproduce its visible behavior or impose a new routine gate.

When adding a case, document: the evidence type and actual observation, the previous implementation, reproduction or relevant original evidence, the diagnosis and alternative approaches actually considered, the selected change, what was tested, what did not pass, and what remains unknown. Link to the public reproduction where possible. Do not fabricate a missing history or attribute a candidate's predecessor's test results to it. Preserve counterexamples and positive controls, distinguish human experience from engineering attribution, and redact private or third-party source content. Load these cases when relevant to an investigation or design review; do not inject the entire collection into every game turn.
