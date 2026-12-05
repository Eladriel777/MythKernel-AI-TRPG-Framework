# Adventure and module adapter

The framework can run original freeform adventures without a module, or opt in to a source-bound adventure coverage contract. No proprietary adventure text is included.

The integrator creates a manifest with an ID and version, phase names, starting phase, exact rule source references, and adventure items. Each item has an ID, phase (or global), kind (required, conditional, reference), actual trigger condition, source locator and initial status. Store canonical JSON in the private source registry. adventure.install binds its content digest to a source reference and records it in the canonical ledger.

adventure.plan returns the relevant current, target, global, repair and explicitly requested items and exact source references. Read the actual text of those excerpts; an index or page number alone does not establish comprehension. Use the registry or an authorized source adapter to verify exact bytes. Never infer that a commercial source is redistributable merely because it can be accessed.

Each active-adventure turn ends with one adventure.review event, just before the raw-turn anchor. Review unchanged items compactly; provide explicit updates only for real changes. Source coverage is verified against the fixed manifest. New offered/resolved/bypassed states require actual current-turn event evidence. Bypassing an opportunity must cite the player's actual input; known omissions cannot vanish as not applicable. Required opportunities must be accounted for before advancing phase, and unresolved branches remain visible at ending. Explicit adaptation records distinguish rules-version compatibility, party conditions, established history and player authorization.

A required opportunity is not a mandatory player choice. Do not force the player to take an offered path, move clues arbitrarily, accelerate a scene to clear a checklist, or turn coverage repair into a fictional player action. The source may define fixed facts and constraints while leaving genuine room for improvisation. Structural coverage checks do not prove source interpretation or actual player intention; the host and GM remain responsible for that.

See test/adventure.cjs for a complete synthetic example. The current contract is deliberately module-neutral, using a versioned manifest supplied by the integrator rather than shipping a specific adventure.
