# MythKernel：AI 桌面角色扮演基础架构

本项目面向 AI 主持人、长期战役、独立角色、部分可观测世界与上下文工程。采用 Apache-2.0 许可证。核心模块不依赖付费模型 API。

运行：Node.js 20+，在仓库目录执行 npm test 和 npm run demo。

当前为 0.1 实验性架构：已经实现确定性事件账本、候选隔离、投骰锁定、角色认知隔离、带来源的时间窗口检索、预算与实验评价等通用机制。尚未实现完整通用规则适配、可信部署和真实模型主持质量验收。示例数据为原创合成内容，不附带商业模组或私人战役。

架构文档见 architecture.md，主持实践见 game-mastering.md，接入契约见 host-integration.md，研究与限制见 research.md。
