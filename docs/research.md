# Research and limitations

## Transferred methods

The project preserves and generalizes practical mechanisms developed in a long-running AI tabletop architecture: deterministic event replay and candidate isolation, dice locking, context provenance, perspective separation, explicit lifecycle transitions, lexical cache equivalence, exact serialized budget and exact decimal price arithmetic. The lexical retrieval and quantitative evaluation algorithms are carried over; the state schema and transaction interfaces are newly generalized. No private campaign fixture or raw development transcript is part of the public tree.

## Evidence and boundaries

- Deterministic tests establish specified invariants on synthetic cases. They do not measure actual GM quality, human satisfaction or production reliability.
- Source locators, delivery callbacks, trigger evidence and claim descriptions require independent semantic and host verification. A malicious caller or wrong model can supply internally consistent false content.
- Actor views separate information structurally, but an incorrect model-authored belief or public observation may still leak secrets. The host must review high-impact changes and enforce authorization; historical hashes do not provide confidentiality.
- A strict temporal query requires all transitive source events to satisfy the window. Belief statements retain their own observation history. A historical as-of view requires replaying the appropriate historical prefix; filtering a current projection is not a substitute.
- Lexical indexing handles Latin tokens and CJK bigrams. The semantic interface supports an externally generated ranking or verified-shape vectors and deterministic cosine/RRF ranking. It has no built-in embedding service. Benchmark retrieval against labeled relevant records and separately score answer quality.
- The token cost calculator is exact for the given decimal price snapshot and counts. Provider telemetry and current prices must be supplied. Bootstrap intervals and binomial bounds require suitable sampling assumptions; a smoke test cannot justify population failure-rate claims.
- The integrated d20 adapter covers selected combat, rest, concentration checks and spell resource transactions. Entity projections derive sheets and inventory from canonical state. Complete rule coverage and specialized rule cases remain open; see [scope](portability.md).
- The reference host provides revision CAS and local atomic file replacement, scoped authorization and a source registry. Source capture is bounded and extraction is caller-supplied; runtime delivery requires independent host verification. Distributed persistence, real platform authentication, actual provider integration, incremental checkpoints and large-history performance benchmarks remain open.

## Further research

Read and evaluate the relevant literature rather than treating a citation as proof of success:
- Lost in the Middle: https://arxiv.org/abs/2307.03172
- MemGPT: https://arxiv.org/abs/2310.08560
- Generative Agents: https://arxiv.org/abs/2304.03442
- LongMemEval: https://arxiv.org/abs/2410.10813
- Retrieval-Augmented Generation: https://arxiv.org/abs/2005.11401

Suggested experiment: preregister a synthetic campaign corpus and holdout cases; compare full-context, lexical and hybrid retrieval with identical model and output budget. Measure source coverage, actor knowledge leakage, wrong state transitions, response latency, actual token cost and human-rated hosting quality. Repeat cases across independent sessions. Disclose unavailable telemetry, failures and sampling limits. Do not tune on the holdout.
