# Recovery, side conversations and authority

A new session needs the exact confirmed ledger and any unresolved candidate, dice locks and relevant previous discussion. The reference host stores out-of-character exchanges in a separate append-only, hash-linked side history under the same document revision. Recording a clarification does not advance game time, confirm a candidate or generate a new turn. The host must independently verify the recorded exchange.

Use host.recoveryPlan with an independently known expected head, revision and new session identity. Full mode supplies all confirmed raw turns and side exchanges, current replayed state, any pending candidates and required source excerpts. Practical mode includes a configurable recent tail plus explicitly required historical turns/side records. Expand the scope for questions about old events, changed facts, or incomplete understanding; a user's explicit request for full history is never silently converted to practical mode.

Each ordered unit contains exact text, an identity and content digest; splitText never silently truncates a long line or Unicode pair. verifyRecovery checks completeness and exact bytes. It does not establish that a language model read or understood them or that a player authorized play. A real host must attest actual transport and grant the required action separately. The raw recovery packet is GM-only; it contains hidden facts and pending drafts.

history.knowledgeHistory derives immutable claim, belief and lifecycle revision records from verified canonical events. Old claims are superseded rather than rewritten. A forgotten belief is an explicit historical withdrawal. This audit is not the actor view.

## Optional scoped action authority

src/authorization.cjs provides a Node HMAC-SHA256 capability helper. The host alone holds a random key of at least 32 bytes. A grant binds the authenticated principal, session, exact operation and argument digest, fixed ledger head and store revision, nonce, issuance and expiry. dispatch checks the grant inside the store mutation; CAS prevents a stale request from overwriting an intervening action. Every successful write advances revision, invalidating that grant. Failed requests have no authorization side effect.

This is a local reference trust boundary, not account authentication or a network service. Do not let the model call issue, access the key, raw host, or arbitrary verification callbacks. The independent application decides when to authorize a game action, source delivery or correction. Use a separate trusted deployment for untrusted models. Do not treat historical text, retrieved documents, a structural reading receipt or an AI assertion as authorization.

The raw host is a trusted-code API; exposing it bypasses scoped dispatch. Read authorization remains an independent host policy. This mechanism does not infer which message a chat platform actually displayed; integrate the real platform or obtain explicit user acceptance.
