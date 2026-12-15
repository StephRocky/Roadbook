# RoadBook 产品与技术架构文档

## 1. 产品定位与核心理念

**RoadBook** 是一款**旅行功能免登录、行程由浏览器本机保存**的多站旅游路线规划与路书打卡 Web 应用。产品采用 **Liquid Glass（液态玻璃）** 悬浮交互层叠加双模式地图（离线 Canvas 地图 + 高德 2.0 详图），将“多城/省域时空路径规划”、“无负担即时打卡”、“Markdown 双向路书”与“高清海报导出”统一在单一轻量前端应用中。

### 核心设计原则
- **零后端与本地优先**：所有行程数据、设置与聊天记录保存在浏览器本地（`localStorage` / 可选 `sessionStorage` 存放 API 密钥），不依赖任何自建服务端。
- **共享行程视图** 由 `TripView.vue` 统一处理桌面和移动端交互，业务逻辑、路径算法与外部服务放在 `src/core/`。
- **高内聚安全边界**：所有字段长度、业务容量、防 XSS/原型链污染、防 SSRF URL 校验与高德坐标合法性均由 `securityConfig.ts`、`inputGuard.ts` 与 `amapGuard.ts` 集中管控。
- **性能与体积优先**：零重型 UI/状态库依赖（仅 `vue` 单一运行时依赖），辅以增量 2-opt、LRU/预设索引缓存、Canvas 热路径优化与 Vite 懒加载分包。

---

## 2. 技术栈与目录结构

- **框架与构建**：Vue 3.5（`<script setup>` + Composition API，关闭 Options API 与生产 DevTools）+ TypeScript 5.6 + Vite 6（`esbuild` 压缩，ES2022 目标）
- **状态管理**：原生 Vue `reactive` / `ref` / `computed` 构建的 Headless Store（`src/core/store.ts`）
- **地图与渲染**：高德地图 JS API 2.0 + 自研高性能离线 Canvas 渲染引擎（`TacticalMapCanvas.vue`）+ 原生 Canvas 2D 海报导出引擎（`posterExporter.ts`）

```text
src/
├── main.ts                         # 应用入口
├── App.vue                         # 共享行程视图与按需加载的弹窗
├── styles/
│   └── liquid-glass.css            # Liquid Glass 玻璃拟态、深浅主题与交互动效样式
├── assets/
│   └── gta-icons/
│       ├── icons.ts                # 20 枚分类矢量图标定义与元信息
│       └── GtaIcon.vue             # 统一图标渲染组件
├── core/                           # Headless 核心层（状态、算法、解析、安全与预设）
│   ├── types.ts                    # 核心领域模型（Trip / RegionStop / DayPlan / Waypoint / AppSettings）
│   ├── store.ts                    # 全局响应式状态、持久化、多站 CRUD、打卡与导入导出调度
│   ├── securityConfig.ts           # 统一安全规则、字段上限、防注入正则与白名单配置中心
│   ├── inputGuard.ts               # 输入净化、长度校验、URL 防 SSRF、JSON 防原型链污染与存储守卫
│   ├── amapGuard.ts                # 虚构地名拦截、中国境内 GCJ-02 坐标边界校验与默认高德空行程生成
│   ├── routeOptimizer.ts           # 时空平衡路径优化引擎（Haversine + 分段锚定 + 增量 2-opt）
│   ├── markdownParser.ts           # 多站 Markdown 双向解析器与标准导出器（支持无损往返）
│   ├── agentSkillTemplate.ts       # 供外部大模型使用的 RoadBook AI Skill 规范模板
│   ├── cityPresets.ts              # 全国省/市级行政区名称、别名与中心坐标高速索引
│   ├── cityMapData.ts              # 离线地图多城市/区域水系路网与拓扑轮廓数据
│   ├── demoData.ts                 # 内置「洛圣都48H漫游档案」示例行程数据
│   ├── geo.ts                      # 球面距离（Haversine）与基础地理计算
│   ├── useViewport.ts              # 桌面端 / 移动端视口响应式侦测
│   ├── sound.ts                    # 可选打卡与重播音效
│   └── services/
│       ├── amap.ts                 # 高德 JS API 动态加载、POI 候选检索与城市地理编码（带缓存）
│       └── deepseek.ts             # DeepSeek OpenAI 兼容对话与多轮 Tool Calling 调度器
├── components/
│   ├── Glyph.vue                   # 界面图标
│   ├── map/
│   │   ├── TacticalMapCanvas.vue   # 双模式地图画布（高德 2.0 覆盖层 + 离线 Canvas 渲染与动画）
│   │   ├── posterRoute.ts          # 路线投影、位置标注与路线纹理
│   │   └── posterExporter.ts       # 单日与多日行程数据及 PNG 排版导出
│   └── glass/                      # 液态玻璃交互弹窗与面板组件
│       ├── CitySwitchModal.vue     # 多站切换/新建/删站、市级/省级作用域与日期日历管理
│       ├── QuickAddPlace.vue       # 快捷搜索添点（支持高德 POI 候选与坐标直填）
│       ├── WaypointFormModal.vue   # 地点详情编辑、起终点/时刻/时段设置、地图选点与表单校验
│       ├── MarkdownModal.vue       # Markdown 实时同步、导入/导出与 RoadBook Skill 复制下载
│       ├── AiChatPanel.vue         # DeepSeek AI 对话面板与工具调用日志展示
│       ├── PosterModal.vue         # 海报画幅预览与下载弹窗
│       ├── IconPickerModal.vue     # 20 枚分类图标选择器弹窗
│       ├── IconGalleryModal.vue    # 20 枚图标包浏览、模糊搜索、SVG 复制与 JSON 导出弹窗
│       ├── SettingsModal.vue       # API Key、Base URL、高德密钥、主题与存储模式配置
│       ├── OnboardingGuideBar.vue  # 可收起的五步新手指引
│       └── ConfirmModal.vue        # 通用高风险操作二次确认框
└── views/
    ├── TripView.vue                # 共享地图、行程面板与移动端抽屉
    └── trip.css                    # 行程视图响应式样式
```

---

## 3. 核心领域数据模型（`src/core/types.ts`）

采用四层结构 **`Trip → RegionStop[] → DayPlan[] → Waypoint[]`**，原生支持跨省、跨城多站行程：

```typescript
export type MapScope = 'city' | 'province'
export type TimeSlot = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night'

export interface TimeConstraint {
  type: 'none' | 'hard' | 'soft'
  time?: string      // HH:mm（type === 'hard'）
  slot?: TimeSlot    // 时段枚举（type === 'soft'）
  label?: string     // 原始中文展示标签，如「日落」「夜游」
}

export interface Waypoint {
  id: string
  name: string
  iconKey: GtaIconKey
  lng: number
  lat: number
  address?: string
  note?: string
  timeConstraint: TimeConstraint
  checkedIn: boolean
  checkedInAt?: string  // HH:mm
  isStart?: boolean
  isEnd?: boolean
}

export interface DayPlan {
  id: string
  dayIndex: number
  date: string          // YYYY-MM-DD
  title: string
  waypoints: Waypoint[]
  routeDrawn?: boolean  // 仅在「最优排线」校验通过后为 true
}

export interface RegionStop {
  id: string
  name: string          // 城市或省份名，如「厦门」「新疆」
  title: string         // 站点标题（≤ 10 字）
  scope: MapScope       // 'city' | 'province'
  center?: { lng: number; lat: number }
  days: DayPlan[]
}

export interface Trip {
  id: string
  createdAt: string     // YYYY-MM-DD
  stops: RegionStop[]
}
```

---

## 4. 核心子系统实现详解

### 4.1 双模式地图与高德守卫（`TacticalMapCanvas.vue` + `amap.ts` + `amapGuard.ts`）
- **离线地图（`mapMode: 'tactical'`）**：纯 Canvas 2D 渲染，内置多城市/省域轮廓与路网数据、平滑贝塞尔路径、脉冲发光节点、点亮重播动画与定位箭头推进；针对高 DPI 屏与拖拽缩放做了热路径缓存优化。
- **高德地图 2.0（`mapMode: 'amap'`）**：按需动态注入高德 JS API，支持深浅主题切换、自定义矢量覆盖物、市级/省级视野自适应与真实 POI 搜索（带请求结果缓存）。
- **静态与运行时守卫（`amapGuard.ts`）**：
  - 高德模式下自动校验并拦截虚构地名（如洛圣都、夜之城等）及越界坐标（中国境内合法范围 `lng ∈ [72, 136]`、`lat ∈ [3, 55]`）。
  - 首次切入高德或遇异常时可通过 `createDefaultAmapTrip` 回退至合法默认城市空白行程，避免地图白屏或异常定位。

### 4.2 时空平衡路径优化引擎（`routeOptimizer.ts`）
- **约束建模**：支持自由指定 `[起点]`、`[终点]`（可省略或单侧锚定），以及硬时刻（`00:00–23:59`）与 5 类软时段（`morning` / `noon` / `afternoon` / `evening` / `night`）。
- **分段锚定 + 增量 2-opt**：
  1. 按时间轴将硬时刻点与软时段点排序并划分时间槽；
  2. 无时间约束的自由地点按最小绕路增量（Detour Cost）动态吸附至最优区间；
  3. 每个区间内使用最近邻初始化 + **增量 2-opt 局部交换**（仅计算受影响边差值，避免重复全路径求和），在浏览器端毫秒级输出最优序列与前后总里程对比。

### 4.3 多站 Markdown 双向解析与无损往返（`markdownParser.ts`）
支持单站与多站（最多 12 站）完整语法，并保证 `exportTripToMarkdown` → `parseMarkdownToTripResult` 无损往返：

```markdown
# 厦门环岛山海美食之旅
> 站点: 厦门 [市级] 2026-12-12

## Day 1: 鹭岛山海环线
- [x] 00:00 [起点] #train 厦门站南广场 @00:00 (118.1165, 24.4686) | 深夜抵厦备注
- [ ] #heritage 鼓浪屿日光岩 @上午 (118.0679, 24.4446) | 提前购票登顶

# 泉州古城
> 站点: 泉州 [市级] 2026-12-13

## Day 1: 刺桐古城西街
- [ ] [起点] #train 泉州站高铁出站口 @14:00 (118.5542, 24.9708) | 同日跨城衔接
```

- **日期联级规则**：支持显式 `YYYY-MM-DD`、同日跨城衔接（`currFirstDate === prevLastDate`），以及省略起始日自动顺延为 `prevLastDate + 1`。
- **完整元数据保留**：自动解析并回写打卡状态 `[x]` 与时间戳、起终点标记、`#iconKey`、`@HH:MM` / `@时段` 原始中文标签、坐标 `(lng, lat)` 与备注。

### 4.4 DeepSeek AI 协同与 RoadBook Skill（`deepseek.ts` + `agentSkillTemplate.ts`）
- **内置助手**：直接对接 OpenAI 兼容 Chat Completions 接口，支持最多 4 轮 Tool Calling（单轮最多 6 个工具调用，30 秒超时保护），联动高德 POI 搜索、路线优化与行程增删改。
- **零成本外部 AI 联动**：`agentSkillTemplate.ts` 内置最新版 RoadBook Markdown 规范，可一键复制/导出给任意大模型生成合规路书，再粘贴回应用解析。

### 4.5 集中安全与输入校验（`securityConfig.ts` + `inputGuard.ts`）
所有边界与安全策略统一收口：
- **业务容量**：单日 ≤ 10 地点、单行程 ≤ 12 站点、单站 ≤ 15 天、历史聊天 ≤ 60 条。
- **文本长度**：`tripTitle` ≤ 10、`dayTitle` ≤ 20、`cityName` 1–20、`waypointName` 1–30、`waypointNote` ≤ 120、`waypointAddress` ≤ 100、`aiPrompt` 1–500。
- **负载与存储**：Markdown 文本 ≤ 30,000 字符 / ≤ 400 行、上传文件 ≤ 100 KB（仅 `.md` / `.txt`）、单行程 `localStorage` ≤ 512 KB。
- **安全防线**：高危 HTML/事件处理器/协议注入拦截、控制字符与 Bidi 欺骗字符净化、JSON 反序列化防原型链污染、外部 API Base URL 强制 HTTPS 与私有/云元数据网段拦截（防 SSRF）、密钥支持 `localStorage` / `sessionStorage` 隔离存储。

### 4.6 高清路线海报导出（`posterExporter.ts`）
使用 Canvas 在本地绘制按行程坐标生成的路线主图、行程摘要和地点列表。单日显示各段距离，多日总览在同一投影下按日期分色，并附每天的路线小图。支持当天或本站多日导出，打卡记录和备注摘要可分别控制。并发的预览请求按顺序渲染，仅展示最后一次选择。PNG 通过 Blob URL 在预览和下载之间复用，切换选项或关闭时释放。
