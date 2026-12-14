# RoadBook 开发约定

[README](README.md) 介绍功能和运行方式。[组件设计指引](docs/DESIGN.md) 说明桌面和移动端体验。地图与路线表示访问顺序和球面距离，不能当作道路导航。

- 行程、导入导出和存储改动关注已有数据兼容性，可用 `docs/` 中的示例行程验证 Markdown 往返。输入限制与校验见 `src/core/securityConfig.ts` 和 `src/core/inputGuard.ts`。
- 保留无密钥时的离线体验，保护用户行程和 API 密钥。用模拟数据验证外部服务交互，未经授权不外发真实行程或使用真实密钥。公共代理配置见 [workers/README.md](workers/README.md)。
- 按改动范围选用 `npm test`、`npm run build`（类型检查和生产构建）、`npm run test:browser`（Node.js 20+ 和本机 Chrome，含构建）。浏览器测试模拟高德与 AI，不能证明真实服务可用。

<!-- AI-WORKFLOW:START -->
> **编程开发**　按 `.ai-workflow/constitution.md` 交付。以用户目标、授权和项目要求为边界，当前 Agent 对结果负责，自主选择方案、工具、协作与验证方法。可质疑前提、做可逆试验、据证据改道。
> **决策与交付**　已授权的工作直接推进。改变已确认的目标、承担未授权的代价或执行未获授权的外部操作前先确认。按实际风险验证，高风险在产生影响前独立核查。报告结果、证据与缺口，未验证的部分不得声称通过。
> **按需参考**　`.ai-workflow/workflow.md` 提供开发策略与可选任务记录方式，`.ai-workflow/review-protocol.md` 用于独立核查。项目规定的检查与审批仍然有效。
<!-- AI-WORKFLOW:END -->
