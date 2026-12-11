# WAYPOINT · Apple 液态玻璃 × GTA 战术旅游路线规划（Vue 3 工程）

纯前端、无账号、无自建后端的轻量化旅游路线规划网站。采用 **Vue 3 + TypeScript + Vite** 搭建，严格遵循 **Headless 核心逻辑层 + 桌面端 / 移动端双套独立视图层** 架构。

## 核心特性

1. **Apple Liquid Glass 交互层 × GTA 战术雷达画布**
   - 自适应深/浅双套液态玻璃材质（毛玻璃折射 + 顶部高光描边）。
   - 支持 **零 Key 离线战术雷达视图** 与 **高德地图极简无标签底图** 一键切换。
   - 地点逐个点亮动画、经典紫色 GTA GPS 导航线、打卡后自动记录时间并驱动 **GTA 定位箭头** 沿路线旋转移动。
2. **完整 20 枚 GTA 战术雷达图标库 (`src/assets/gta-icons/`)**
   - 覆盖住宿、交通、景点、餐饮、夜游、休闲 6 大类，统一 `44×44` viewBox 与 `#0A0C0F` 粗黑描边规范。
   - 内置可视化图标库展柜，支持复制独立 SVG 与导出 JSON 图标包。
3. **时空平衡最优路径引擎 (`src/core/routeOptimizer.ts`)**
   - 自由锚定任意地点为当天 **起点 / 终点**（例如今天出发的酒店 → 明天换住的新酒店）。
   - 兼顾 **硬时间锚点（如 `@15:00` 演出）** 与 **软时段偏好（如 `@上午`、`@夜景`）**，在分段内执行 Haversine + 2-opt TSP 顺路排线。
4. **Markdown 日程模板 + DeepSeek Function Calling**
   - 支持 `.md` 模板下载、编辑、上传解析。
   - 兼容 DeepSeek 官方 `/chat/completions` 接口，自动调度高德 POI 坐标查询与本地 TSP 排线（未填 Key 时自带免 Key 演示模式）。
5. **高清 GTA 战术路线海报导出 (`src/components/map/posterExporter.ts`)**
   - 纯前端 Canvas 渲染，支持 **单日竖版卡片** 与 **多日汇总长图** 一键导出 PNG。

## 本地运行

```bash
npm install
npm run dev
```

构建纯静态产物（可直接部署到 Cloudflare Pages、阿里云 OSS、腾讯云 COS 或 Vercel）：

```bash
npm run build
# 生成的静态文件位于 dist/ 目录
```

## API Key 配置说明（均仅保存在本地浏览器）

点击页面右上角「⚙ 设置」填入：
- **DeepSeek API Key**：前往 [DeepSeek 开放平台](https://platform.deepseek.com/) 创建，默认模型 `deepseek-chat`。
- **高德地图 Web 端 (JS API) Key + 安全密钥 (`securityJsCode`)**：前往 [高德开放平台](https://lbs.amap.com/) 创建 Web 端（JS API）应用获取。不填也可在离线战术雷达模式下完整体验全部功能。

## 目录结构

```text
src/
├── core/                       # Headless 核心逻辑层（与 UI 完全解耦）
│   ├── store.ts                # 响应式状态引擎 + localStorage 持久化
│   ├── routeOptimizer.ts       # 起终点锚定 + 硬/软时间约束的分段 TSP 算法
│   ├── markdownParser.ts       # .md 日程模板导入/导出与 @时间 语法解析
│   ├── demoData.ts             # 成都 48H 真实 GCJ-02 坐标示例数据
│   ├── useViewport.ts          # 视口检测（供 App.vue 无侵入分发双端视图）
│   └── services/
│       ├── amap.ts             # 高德 JS API v2.0 动态加载与 POI 检索
│       └── deepseek.ts         # DeepSeek 对话与多轮 Tool Calling 编排
├── assets/gta-icons/           # 20 枚 GTA 矢量图标定义与 GtaIcon.vue
├── components/
│   ├── glass/                  # 液态玻璃弹窗（AI对话/设置/MD/图标选择/海报）
│   └── map/                    # 战术雷达画布（含高德叠层）与 Canvas 海报导出器
└── views/
    ├── desktop/DesktopView.vue # 桌面端独立视图
    ├── mobile/MobileView.vue   # 移动端独立视图（三段式底部液态玻璃抽屉）
    └── icons/IconGalleryView.vue
```
