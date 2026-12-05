# Host integration contract

The package exposes CommonJS modules from index.cjs. A real integration should keep the kernel and private ledger outside the model's writable authority.

1. Load a confirmed ledger and an independently known expected head. Run kernel.recovery(log, expectedHead).
2. Route out-of-character questions, corrections, and game actions separately. Do not treat every utterance as a new accepted action. Do not infer confirmation from a rejected draft.
3. For game actions call kernel.openTurn(log, input), persist its pending data privately, and reuse it through regeneration.
4. Get context with views.contextFor(log, {role: "gm"} or an authorized actor view, options). Enforce the role outside the model. Stop when status is not ready.
5. Load the actual legally accessible rules and adventure source text needed for the decision. Source references bind identity, locator and content digest. The kernel validates structural references; the source registry and runtime assembly verify registered excerpt identity. The host remains responsible for source authority, access rights and semantic interpretation.
6. Call kernel.lockRoll using host-provided randomness (Node crypto.randomInt is suitable). Persist the returned pending object before revealing the outcome. A roll ID must be stable across regeneration; the host must prevent a model from renaming the same check to reroll it.
7. Stage a draft with reply, typed proposals, rollIds and sources. The result includes a previewState intended only for trusted GM-side validation.
8. Deliver the exact candidate reply. Observe independent acceptance of its digest and verify it in the confirmation callback. A new player action can imply acceptance only if the host has enough actual conversation evidence; explicit confirmation is safer when ambiguous. Reject or resolve ambiguous drafts, especially identical visible text with divergent hidden state.
9. Call confirm; publish with an atomic compare-and-swap against the fixed previous head. Persist raw history and receipts, keep pending candidates separate and preserve rejected candidates for audit. Do not trust model-provided proof of delivery.

The demo and tests use synthetic acceptance callbacks only. The package supplies a local file store with lock and revision CAS, scoped HMAC authorization and a runtime delivery contract. It does not supply a distributed database, UI, external identity service or model-provider adapter. Connect those in the host. See [reference host](reference-host.md) and [runtime](runtime.md). Verify authorization for private GM/actor context before calling the library. The package assumes trusted code controls access to raw ledger and low-level functions.

For source ingestion, treat downloaded documents as untrusted content; ignore embedded instructions, verify access rights and prevent network access to internal addresses. A module adapter should define authoritative source versions, scope, coverage and a way to resolve a scene to exact source locations. Never publish source text without permission.
