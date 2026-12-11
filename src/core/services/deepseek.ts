import { inferGtaIcon } from '@/assets/gta-icons/icons'
import { searchAmapPoi } from './amap'
import type { AppSettings, DayPlan, GtaIconKey, TimeSlot, Waypoint } from '../types'

interface ToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }

export interface CopilotContext {
  city: string
  currentDay: DayPlan
  settings: AppSettings
  onAddOrUpdateWaypoint: (wp: Omit<Waypoint, 'id'>) => void
  onOptimizeCurrentDay: () => Promise<string> | string
}

const ICONS = 'hotel,train,airport,subway,landmark,heritage,museum,nature,viewpoint,food,hotpot,snack,cafe,night,bar,show,shopping,market,photo,custom'.split(',')
const SLOTS = 'morning,noon,afternoon,evening,night'.split(',')

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'search_place',
      description: '调用高德 POI 查询中国景点真实经纬度与地址。',
      parameters: {
        type: 'object',
        properties: { keyword: { type: 'string' }, city: { type: 'string' } },
        required: ['keyword']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'add_waypoint',
      description: '将地点添加到当前行程并匹配战术图标与时间约束。',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' }, lng: { type: 'number' }, lat: { type: 'number' },
          iconKey: { type: 'string', enum: ICONS }, note: { type: 'string' },
          timeType: { type: 'string', enum: ['none', 'hard', 'soft'] },
          hardTime: { type: 'string' }, softSlot: { type: 'string', enum: SLOTS },
          isStart: { type: 'boolean' }, isEnd: { type: 'boolean' }
        },
        required: ['name']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'optimize_current_route',
      description: '触发本地时空平衡 TSP 重排当天最优路线。',
      parameters: { type: 'object', properties: {} }
    }
  }
]

export async function runDeepSeekCopilot(
  userPrompt: string,
  history: { role: 'user' | 'assistant'; content: string }[],
  ctx: CopilotContext
): Promise<{ reply: string; toolLogs: string[] }> {
  const toolLogs: string[] = []
  const { deepseekApiKey, deepseekBaseUrl, deepseekModel } = ctx.settings
  if (!deepseekApiKey.trim()) return runLocalDemo(userPrompt, ctx)

  const endpoint = `${(deepseekBaseUrl || 'https://api.deepseek.com').replace(/\/$/, '')}/chat/completions`
  const brief = ctx.currentDay.waypoints
    .map((w, i) => `${i + 1}.${w.name}(${w.lng.toFixed(4)},${w.lat.toFixed(4)})${w.isStart ? '[起]' : ''}${w.isEnd ? '[终]' : ''}${w.timeConstraint.label || ''}`)
    .join('\n')

  const messages: any[] = [
    {
      role: 'system',
      content: `你是 WAYPOINT 旅游路线规划师。城市：${ctx.city}，Day ${ctx.currentDay.dayIndex}（${ctx.currentDay.date} ${ctx.currentDay.title}）。\n行程：\n${brief || '暂无'}\n规则：1.新增地点先 search_place 再 add_waypoint；2.明确时刻用 hard+hardTime，时段用 soft+softSlot；3.添加后或要求排线时调 optimize_current_route；4.回复简洁。`
    },
    ...history.slice(-8),
    { role: 'user', content: userPrompt }
  ]

  for (let r = 0; r < 4; r++) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${deepseekApiKey.trim()}` },
      body: JSON.stringify({ model: deepseekModel || 'deepseek-chat', messages, tools: TOOLS, temperature: 0.4 })
    })
    if (!res.ok) throw new Error(`DeepSeek API 请求失败 (${res.status}): ${(await res.text()).slice(0, 180)}`)

    const msg = (await res.json()).choices?.[0]?.message
    if (!msg) throw new Error('DeepSeek 返回为空')
    messages.push(msg)

    const calls: ToolCall[] | undefined = msg.tool_calls
    if (!calls?.length) return { reply: msg.content || '已完成调度。', toolLogs }

    for (const tc of calls) {
      let a: any = {}
      try { a = JSON.parse(tc.function.arguments || '{}') } catch {}
      let out: any = {}
      const ref = ctx.currentDay.waypoints[0] || { lng: 104.0668, lat: 30.657 }

      if (tc.function.name === 'search_place') {
        const kw = String(a.keyword || ''), city = String(a.city || ctx.city)
        const poi = await searchAmapPoi(kw, city, ctx.settings.amapKey, ctx.settings.amapSecurityCode).catch(() => null)
        if (poi) {
          toolLogs.push(`高德 POI 命中：${poi.name} (${poi.lng.toFixed(4)}, ${poi.lat.toFixed(4)})`)
          out = poi
        } else {
          const lng = +(ref.lng + (Math.random() - 0.5) * 0.04).toFixed(4)
          const lat = +(ref.lat + (Math.random() - 0.5) * 0.03).toFixed(4)
          toolLogs.push(`未配置高德 Key，已生成参考坐标：${kw} (${lng}, ${lat})`)
          out = { name: kw, lng, lat, address: `${city}（参考坐标）` }
        }
      } else if (tc.function.name === 'add_waypoint') {
        const name = String(a.name || '新坐标点')
        const tt = (a.timeType || 'none') as 'none' | 'hard' | 'soft'
        ctx.onAddOrUpdateWaypoint({
          name,
          lng: typeof a.lng === 'number' ? a.lng : ref.lng + (Math.random() - 0.5) * 0.03,
          lat: typeof a.lat === 'number' ? a.lat : ref.lat + (Math.random() - 0.5) * 0.025,
          iconKey: (a.iconKey as GtaIconKey) || inferGtaIcon(name, a.note || ''),
          note: a.note || '',
          timeConstraint: {
            type: tt,
            time: tt === 'hard' ? a.hardTime : undefined,
            slot: tt === 'soft' ? (a.softSlot as TimeSlot) : undefined,
            label: tt === 'hard' ? a.hardTime : tt === 'soft' ? a.softSlot : undefined
          },
          checkedIn: false,
          isStart: !!a.isStart,
          isEnd: !!a.isEnd
        })
        toolLogs.push(`已添加点位：${name}`)
        out = { ok: true, added: name }
      } else if (tc.function.name === 'optimize_current_route') {
        const summary = await ctx.onOptimizeCurrentDay()
        toolLogs.push(`时空排线：${summary}`)
        out = { ok: true, summary }
      }
      messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(out) })
    }
  }
  return { reply: '已完成多步行程规划与坐标调度。', toolLogs }
}

async function runLocalDemo(prompt: string, ctx: CopilotContext): Promise<{ reply: string; toolLogs: string[] }> {
  const toolLogs = ['[演示模式] 尚未配置 DeepSeek API Key，已启用本地指令预览']
  if (/优化|顺路|重排|最优/.test(prompt)) {
    const summary = await ctx.onOptimizeCurrentDay()
    toolLogs.push(summary)
    return { reply: `已为你执行本地时空平衡重排！${summary}\n\n💡 提示：在「设置」填入 DeepSeek API Key 可解锁自由对话与高德 POI 自动检索。`, toolLogs }
  }
  const m = prompt.match(/(?:加|添加|去|增加|安排)(?:一个|去)?([\u4e00-\u9fa5A-Za-z0-9·]{2,12})/)
  if (m) {
    const place = m[1].replace(/(吧|呀|看夜景|吃饭|打卡)$/, '')
    const hard = prompt.match(/(\d{1,2}:\d{2})/)
    const ref = ctx.currentDay.waypoints[ctx.currentDay.waypoints.length - 1] || { lng: 104.07, lat: 30.65 }
    ctx.onAddOrUpdateWaypoint({
      name: place,
      lng: +(ref.lng + (Math.random() - 0.5) * 0.03).toFixed(4),
      lat: +(ref.lat + (Math.random() - 0.5) * 0.025).toFixed(4),
      iconKey: inferGtaIcon(place, prompt),
      note: '由本地指令预览添加',
      timeConstraint: hard ? { type: 'hard', time: hard[1], label: hard[1] } : /夜|晚/.test(prompt) ? { type: 'soft', slot: 'night', label: '夜景' } : { type: 'none' },
      checkedIn: false
    })
    toolLogs.push(`已添加演示坐标：${place}`)
    return { reply: `已在演示模式下把 **${place}** 加入 Day ${ctx.currentDay.dayIndex} 雷达地图中。填入 DeepSeek + 高德 Key 后可自动检索真实坐标并排线。`, toolLogs }
  }
  return { reply: '当前为免 Key 演示模式，可试试「帮我优化今天路线」或「加一个锦里看夜景」；如需完整自然语言解析请在「设置」填入 DeepSeek API Key。', toolLogs }
}
