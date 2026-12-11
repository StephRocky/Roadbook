export interface TacticalPaletteItem {
  group: string
  element: string
  color: string
  stroke?: string
  note: string
}

export const AMAP_CONSOLE_URL = 'https://console.amap.com/dev/index'
export const AMAP_STYLE_STUDIO_URL = 'https://geohub.amap.com/mapstyle/index'

export const TACTICAL_AMAP_PALETTE: TacticalPaletteItem[] = [
  { group: '区域面', element: '陆地背景 (land)', color: '#0E151F', note: '深蓝灰底色，还原暗黑战术面板基调' },
  { group: '区域面', element: '水系 / 海域 (water)', color: '#071320', stroke: '#1E3A5F', note: '深墨海蓝，突出海岸线与岛屿轮廓' },
  { group: '区域面', element: '绿地 / 公园 (green)', color: '#132624', stroke: '#1E3E37', note: '压暗的战术墨绿，不抢路线紫光' },
  { group: '建筑物', element: '普通楼块 (building)', color: '#1E293B', stroke: '#334155', note: '低对比建筑轮廓，清晰但不杂乱' },
  { group: '道路', element: '高速 / 快速路 (highway)', color: '#CBD5E1', stroke: '#070A0E', note: '亮灰白主干 + 纯黑外描边（高辨识战术路网）' },
  { group: '道路', element: '城市主干道 (arterial)', color: '#64748B', stroke: '#0A0E14', note: '中灰主干道，层级分明' },
  { group: '道路', element: '次干道 / 支路 (local)', color: '#334155', note: '细灰线，缩放放大后显现街区肌理' },
  { group: '道路', element: '铁路 / 地铁 (railway)', color: '#785A28', note: '暗琥珀虚线，弱化视觉干扰' },
  { group: '标注', element: '行政区 / 地名标注', color: '#94A3B8', stroke: '#0B1017', note: '保留城市区县与主干道名，降低亮度' },
  { group: '标注', element: '商业 POI 图标与文字', color: '关闭显示', note: '在自定义地图中取消勾选，避免遮挡行程打卡点' }
]

export function buildAmapTacticalGuideMarkdown(): string {
  const rows = TACTICAL_AMAP_PALETTE.map(
    (p) => `| ${p.group} | ${p.element} | \`${p.color}\` | ${p.stroke ? `\`${p.stroke}\`` : '—'} | ${p.note} |`
  ).join('\n')

  return `# WAYPOINT 高德地图与暗黑战术风底图配置指南

本工具为纯前端本地运行，不经过任何第三方服务器。按以下两步即可免费接入真实城市详图，并将底图调教为暗黑战术雷达风格。

---

## 一、申请高德 Web 端 Key（约 2 分钟，个人开发者免费）

1. 打开高德开放平台控制台：${AMAP_CONSOLE_URL}
2. 登录并完成「个人开发者」实名认证（免费额度足以满足日常个人规划）。
3. 进入 **应用管理 → 我的应用 → 创建新应用**，名称随意（如 \`Waypoint\`）。
4. 在应用下点击 **添加 Key**：
   - 服务平台务必选择 **「Web 端 (JS API)」**（不要选 Web 服务或 Android/iOS）。
   - 如需安全加固，可在「域名白名单」中绑定你常用的访问域名。
5. 创建完成后，分别复制 **Key** 与 **安全密钥 (jscode)**，粘贴到本网页「⚙ 设置 → 高德地图 JS API 2.0」中，点击「完成」即可自动切换为真实城市底图。

---

## 二、制作暗黑战术风自定义底图（可选，强烈推荐）

高德开放平台免费提供「自定义地图」工具，可按以下参数配出高对比度的暗黑战术雷达底图：

1. 打开高德自定义地图平台：${AMAP_STYLE_STUDIO_URL}
2. 点击 **创建地图样式**，底板模板推荐选择 **「幻影黑」** 或 **「雅士灰」**。
3. 在左侧元素树中，对照下表调整配色并**关闭杂乱的商业 POI 图标**：

| 大类 | 地图元素 | 填充 / 文本色 | 描边色 | 调色要点 |
| --- | --- | --- | --- | --- |
${rows}

4. 点击右上角 **保存 → 发布**，在「使用与分享」中复制 **样式 ID**（如 \`amap://styles/xxxxxxxx\` 或纯 ID）。
5. 回到本网页「⚙ 设置 → 高德自定义地图样式 ID」粘贴即可立即生效（样式 ID 与你的高德账号绑定，需与同一账号下的 JS API Key 配套使用）。
`
}
