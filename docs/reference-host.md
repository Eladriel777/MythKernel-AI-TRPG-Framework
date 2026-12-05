# Reference host and durable local state

This supplement supersedes the initial host-integration and research statements that local persistence and raw dialogue indexing are absent. It does not claim distributed durability or production authentication.

The reference host in src/host.cjs wraps the kernel with application-supplied policies for randomness, source verification, acceptance and perspective authorization. The caller must authenticate a principal before passing it to the trusted host. Do not expose the complete store or the low-level kernel to a model. The host persists confirmed and pending documents under a shared monotonic revision; a stale writer cannot overwrite a more recent roll or staged draft even if the confirmed ledger head has not changed.

Use host.memoryStore() for tests, or require("../src/file-store.cjs").fileStore(filename) in Node. The file store uses an exclusive lock, fsynced temporary file and atomic rename. It is intended for a trusted local machine, not a network filesystem or distributed service. A crash may leave a lock; verify that its writer is gone before removing it. After an uncertain I/O error, reread the document before deciding whether to retry. Keep the directory private and outside any public Git tree.

## Example

```js
const { host, sources } = require("./index.cjs");
const { fileStore } = require("./src/file-store.cjs");
const { randomInt } = require("node:crypto");
const registry = sources.createSourceRegistry();
// Supply your own versioned, legally usable source documents.
const engine = host.createHost(fileStore("./campaigns/demo.json"), {
  randomInt,
  verifySource: registry.verify,
  // Replace these with real authenticated application policies:
  verifyReceipt: () => false,
  authorizeView: () => false
});
console.log(engine.status());
```

A real host verifies the exact accepted candidate against its independent delivery channel. The default example refuses all acceptance and view authorization until the integrator provides a policy. Synthetic acceptance exists only in the test/demo harness.

The source registry requires immutable source version IDs and explicit line ranges. It returns exact excerpt bytes and a content digest. It does not establish legal rights, remote-source authority, or model comprehension.

Each confirmed turn has a GM-only anchor for the exact input and reply, including dialogue-only turns. GM retrieval can now search raw conversation records. Actor views still require explicit disclosures. Historical views replay the appropriate prefix with kernel.historicalPrefix(log, turns), rather than applying a temporal filter to current state.

## 中文说明

参考宿主将已确认账本、待确认候选和锁定骰点持久化到同一个版本控制文档；支持本地文件原子替换、版本冲突拒绝、来源片段哈希校验与完整历史前缀恢复。它不代替真实的用户身份验证、模型交付证明或多人分布式数据库。
