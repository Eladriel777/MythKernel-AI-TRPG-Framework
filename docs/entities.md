# Canonical entities and source ingestion

The canonical actor already owns resource counts and the optional rule profile; the entity profile adds recorded class/level, abilities, proficiency, skill/save ranks, armor class and hit-die references. A character sheet is derived from that state. Missing fields remain null and are reported as gaps. It does not invent an unrecorded ability or proficiency or assume a default class. Original rules profiles may provide their own supported values. Entity changes are typed, source-bound events; a profile revision has a recorded reason.

Inventory is a canonical collection of owned stacks with stable IDs, quantities, weight when known, and equipment state. Quantity changes must remain nonnegative; transfer conserves counts and partial transfer creates a distinct stack. Equipped items cannot be silently transferred. Unknown weight prevents an exact total. Equipment does not automatically grant rule effects; those require explicit rule events and verified source data.

entities.project is a trusted GM-side derived view. The host's characterSheet operation requires a separate authorization policy. Do not expose the full internal actor sheet merely because the caller knows an actor ID. For player-facing sheets, the integrator must decide exactly which recorded fields are observable or owned. No second mutable numerical character sheet should be maintained.

## Optional source capture

src/source-capture.cjs retrieves actual bytes through an explicitly allowed HTTPS host and a bounded streaming transport. Redirects are revalidated, size and timeout limits are enforced, and raw content receives SHA-256 identity. The supplied extractor selects a real locator from those bytes. The implementation does not bundle a PDF parser or copyrighted source; use an authorized extraction tool appropriate to the document and verify the result before registering it as a versioned source.

The allowlist is not a complete network sandbox. Use independently controlled egress and DNS policies; never let the model choose arbitrary hosts, credentials or extraction code. Do not send private campaign text to external embedding or model services without permission. The test uses a synthetic transport and original text, not a real network request. A successful capture or text digest does not establish legal redistribution rights or correct interpretation.
