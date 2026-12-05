# Architectural decisions and review triggers

This record captures the reasoning needed to maintain the system across sessions. It is not a log of a particular campaign.

| Decision | Rationale and tradeoff | Revisit when |
|---|---|---|
| Canonical append-only confirmed events | Enables replay, correction by additional events, and source traceability. More storage and replay cost than overwriting a snapshot. | Measured replay cost requires verified incremental checkpoints. |
| Isolate candidates; confirm exact accepted reply | Regeneration, rejection and ambiguous continuation must not alter history. Requires actual delivery evidence. | Host has a stronger independently observed delivery contract. |
| Stable, host-issued roll locks | Repeated generation must not change the outcome of the same check. Stable check identity and legitimate new checks remain adjudication concerns. | Rules adapter needs dependency-bound multi-batch dice or explicit reroll resources. |
| Typed state operations | Limits arbitrary model writes and keeps HP, resources, combat and time consistent with one authority. Does not prove the action was justified. | Repeated legitimate cases cannot be expressed without unsafe generic patches. |
| Separate facts from character beliefs | Avoids omniscience and retroactive knowledge updates. Requires explicit disclosure and context separation. | A measured leak or false refusal identifies a missing knowledge route. |
| Partial world specification | Preserve causal commitments and relevant processes without simulating everything at all times. Unknown is a valid state. | Actual causality or scene detail consistently fails. |
| History, retrieval and answer quality are distinct | Retrieval success does not imply good narrative or correct judgment. Keep source evidence and semantic evaluation separately observable. | A controlled comparison demonstrates a better integration. |
| Exact source and time filtering | Full provenance must fit a requested temporal window; a single matching source is insufficient. Can reduce recall. | A carefully defined query policy warrants a different temporal interpretation. |
| Honest budget and cost accounting | Count actual serialized text; only use provider token telemetry for token and billing claims. | Host supplies better observed usage and pricing information. |
| Independent verification | Model assertions, self-reported reading and generated tests are not an authority. Require external facts and executable checks. | Stronger trusted execution or observable human acceptance is available. |
| Recovery separated from release | Completing a read plan does not grant authority to play, write code or publish. | Actual platform grants narrowly scoped authorization. |
| Professional GM craft as a first-class goal | Strong mechanics cannot replace natural conversation, literary quality, pacing or player agency. | Human feedback and blinded comparisons identify a concrete improvement. |
| No mandatory external model or vector database | Keep local and low-cost integrations possible. Optional tools should earn their complexity through measured gains. | Controlled results justify the expense and additional dependencies. |
| Minimal maintenance surface | Agent-facing guidance should stay coherent and navigable; preserve design reasons without making every turn an engineering audit. | Observed omissions, duplication or drift warrant a specific change. |

Historical decisions are superseded explicitly, never silently reinterpreted. A test count is not a quality metric. The reference host and current tests are development evidence, not proof of production trust boundaries.

For the concrete incidents behind these decisions, including earlier failed approaches and the limits of their remedies, see [anonymized case studies](case-studies.md). Use relevant cases to recover rationale before changing a guard or simplifying a workflow; the case collection is historical evidence, not an additional mandatory per-turn checklist.
