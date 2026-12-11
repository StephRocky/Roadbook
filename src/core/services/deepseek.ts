import { inferGtaIcon } from '@/assets/gta-icons/icons'
import { searchAmapPoi } from './amap'
import type { AppSettings, DayPlan, GtaIconKey, TimeSlot, Waypoint } from '../types'

interface DeepSeekToolCall {
  id: string
  type: 'function'
  function: {
    name: string
    arguments: string
  }
}

export interface CopilotContext {
  city: string
  currentDay: DayPlan
  settings: AppSettings
  onAddOrUpdateWaypoint: (wp: Omit<Waypoint, 'id'>) => void
  onOptimizeCurrentDay: () => string
}

const TOOLS_SCHEMA = [
  {
    type: 'function',
    function: {
      name: 'search_place',
      description: '调用高德地图 POI 接口查询中国境内景点的真实经纬度与地址，用于精确规划方位顺路顺序。',
      parameters: {
        type: 'object',
        properties: {
          keyword: { type: 'string', description: '地点名称，如“宽窄巷子”或“太古里”' },
          city: { type: 'string', description: '所在城市，如“成都”' }
        },
        required: ['keyword']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'add_waypoint',
      description: '将解析好的地点添加到当前日期行程中，并匹配最贴切的 GTA 图标与时间约束。',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '地点名称' },
          lng: { type: 'number', description: '经度（GCJ-02）' },
          lat: { type: 'number', description: '纬度（GCJ-02）' },
          iconKey: {
            type: 'string',
            enum: [
              'hotel', 'train', 'airport', 'subway', 'landmark', 'heritage',
              'museum', 'nature', 'viewpoint', 'food', 'hotpot', 'snack',
              'cafe', 'night', 'bar', 'show', 'shopping', 'market', 'photo', 'custom'
            ]
          },
          note: { type: 'string', description: '简短游玩建议' },
          timeType: { type: 'string', enum: ['none', 'hard', 'soft'] },
          hardTime: { type: 'string', description: '当 timeType=hard 时的时间，如 15:00' },
          softSlot: { type: 'string', enum: ['morning', 'noon', 'afternoon', 'evening', 'night'] },
          isStart: { type: 'boolean' },
          isEnd: { type: 'boolean' }
        },
        required: ['name']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'optimize_current_route',
      description: '触发本地时空平衡 TSP 算法，自动结合起点/终点与时间约束重排当天最优路线。',
      parameters: { type: 'object', properties: {} }
    }
  }
]

/**
 * Call DeepSeek Chat Completions API (https://api-docs.deepseek.com/zh-cn/api/create-chat-completion/)
 * with multi-step Function Calling orchestration between DeepSeek & AMap.
 */
export async function runDeepSeekCopilot(
  userPrompt: string,
  history: { role: 'user' | 'assistant'; content: string }[],
  ctx: CopilotContext
): Promise<{ reply: string; toolLogs: string[] }> {
  const toolLogs: string[] = []
  const { deepseekApiKey, deepseekBaseUrl, deepseekModel } = ctx.settings

  // Offline / Demo fallback when API Key is not yet configured
  if (!deepseekApiKey.trim()) {
    return runLocalDemoSimulation(userPrompt, ctx)
  }

  const endpoint = `${(deepseekBaseUrl || 'https://api.deepseek.com').replace(/\/$/, '')}/chat/completions`
  const dayBrief = ctx.currentDay.waypoints
    .map((w, i) => `${i + 1}. ${w.name} (${w.lng.toFixed(4)},${w.lat.toFixed(4)}) ${w.isStart ? '[起点]' : ''}${w.isEnd ? '[终点]' : ''} ${w.timeConstraint.label || ''}`)
    .join('\n')

  const messages: any[] = [
    {
      role: 'system',
      content: `你是 WAYPOINT 战术旅游路线规划师，风格干练、有条理。当前城市：${ctx.city}，当前正在编辑 Day ${ctx.currentDay.dayIndex}（${ctx.currentDay.date} ${ctx.currentDay.title}）。
当前行程列表：
${dayBrief || '（暂无地点）'}

规则：
1. 用户要求新增地点或解析一段零散日程时，先调用 search_place 获取真实坐标（若高德 Key 未填则返回估算坐标），再调用 add_waypoint 写入行程。
2. 识别用户的时间要求：明确时刻（如“下午3点”）用 timeType="hard", hardTime="15:00"；时段偏好（如“看夜景”“上午去”）用 timeType="soft", softSlot="night"/"morning"。
3. 添加完毕或用户要求“规划最优路线/排一下顺路顺序”时，调用 optimize_current_route。
4. 回复保持简洁，告诉用户新增了哪些点以及为什么这么排。`
    },
    ...history.slice(-8),
    { role: 'user', content: userPrompt }
  ]

  // Allow up to 4 rounds of tool calling
  for (let round = 0; round < 4; round++) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${deepseekApiKey.trim()}`
      },
      body: JSON.stringify({
        model: deepseekModel || 'deepseek-chat',
        messages,
        tools: TOOLS_SCHEMA,
        temperature: 0.4
      })
    })

    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`DeepSeek API 请求失败 (${res.status}): ${errText.slice(0, 180)}`)
    }

    const data = await res.json()
    const msg = data.choices?.[0]?.message
    if (!msg) throw new Error('DeepSeek 返回为空')

    messages.push(msg)

    const toolCalls: DeepSeekToolCall[] | undefined = msg.tool_calls
    if (!toolCalls || toolCalls.length === 0) {
      return { reply: msg.content || '已完成调度。', toolLogs }
    }

    for (const tc of toolCalls) {
      let args: any = {}
      try {
        args = JSON.parse(tc.function.arguments || '{}')
      } catch {
        args = {}
      }

      let toolOutput: any = {}

      if (tc.function.name === 'search_place') {
        const kw = String(args.keyword || '')
        const city = String(args.city || ctx.city)
        const poi = await searchAmapPoi(kw, city, ctx.settings.amapKey, ctx.settings.amapSecurityCode).catch(() => null)
        if (poi) {
          toolLogs.push(`高德 POI 命中：${poi.name} (${poi.lng.toFixed(4)}, ${poi.lat.toFixed(4)})`)
          toolOutput = poi
        } else {
          // Graceful relative jitter around existing day centroid
          const ref = ctx.currentDay.waypoints[0] || { lng: 104.0668, lat: 30.657 }
          const estLng = Number((ref.lng + (Math.random() - 0.5) * 0.04).toFixed(4))
          const estLat = Number((ref.lat + (Math.random() - 0.5) * 0.03).toFixed(4))
          toolLogs.push(`未配置高德 Key，已生成参考坐标：${kw} (${estLng}, ${estLat})`)
          toolOutput = { name: kw, lng: estLng, lat: estLat, address: `${city}（参考坐标）` }
        }
      } else if (tc.function.name === 'add_waypoint') {
        const ref = ctx.currentDay.waypoints[0] || { lng: 104.0668, lat: 30.657 }
        const name = String(args.name || '新坐标点')
        const timeType = (args.timeType || 'none') as 'none' | 'hard' | 'soft'
        const softSlot = args.softSlot as TimeSlot | undefined
        ctx.onAddOrUpdateWaypoint({
          name,
          lng: typeof args.lng === 'number' ? args.lng : ref.lng + (Math.random() - 0.5) * 0.03,
          lat: typeof args.lat === 'number' ? args.lat : ref.lat + (Math.random() - 0.5) * 0.025,
          iconKey: (args.iconKey as GtaIconKey) || inferGtaIcon(name, args.note || ''),
          note: args.note || '',
          timeConstraint: {
            type: timeType,
            time: timeType === 'hard' ? args.hardTime : undefined,
            slot: timeType === 'soft' ? softSlot : undefined,
            label: timeType === 'hard' ? args.hardTime : timeType === 'soft' ? softSlot : undefined
          },
          checkedIn: false,
          isStart: Boolean(args.isStart),
          isEnd: Boolean(args.isEnd)
        })
        toolLogs.push(`已添加点位：${name}`)
        toolOutput = { ok: true, added: name }
      } else if (tc.function.name === 'optimize_current_route') {
        const summary = ctx.onOptimizeCurrentDay()
        toolLogs.push(`时空排线：${summary}`)
        toolOutput = { ok: true, summary }
      }

      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(toolOutput)
      })
    }
  }

  return { reply: '已完成多步行程规划与坐标调度。', toolLogs }
}

/** Local rule-based demo response when user hasn't filled DeepSeek Key yet */
function runLocalDemoSimulation(
  userPrompt: string,
  ctx: CopilotContext
): { reply: string; toolLogs: string[] } {
  const toolLogs: string[] = ['[演示模式] 尚未配置 DeepSeek API Key，已启用本地指令预览']
  if (/优化|顺路|重排|最优/.test(userPrompt)) {
    const summary = ctx.onOptimizeCurrentDay()
    toolLogs.push(summary)
    return {
      reply: `已为你执行本地时空平衡重排！${summary}\n\n💡 提示：点击右上角「设置」填入你的 DeepSeek API Key 后，即可解锁自由对话解析零散游记与高德 POI 自动检索。`,
      toolLogs
    }
  }

  // Try extracting a place name from "加一个XXX" / "想去XXX"
  const match = userPrompt.match(/(?:加|添加|去|增加|安排)(?:一个|去)?([\u4e00-\u9fa5A-Za-z0-9·]{2,12})/)
  if (match) {
    const place = match[1].replace(/(吧|呀|看夜景|吃饭|打卡)$/, '')
    const isNight = /夜|晚/.test(userPrompt)
    const hardMatch = userPrompt.match(/(\d{1,2}:\d{2})/)
    const ref = ctx.currentDay.waypoints[ctx.currentDay.waypoints.length - 1] || { lng: 104.07, lat: 30.65 }
    ctx.onAddOrUpdateWaypoint({
      name: place,
      lng: Number((ref.lng + (Math.random() - 0.5) * 0.03).toFixed(4)),
      lat: Number((ref.lat + (Math.random() - 0.5) * 0.025).toFixed(4)),
      iconKey: inferGtaIcon(place, userPrompt),
      note: '由本地指令预览添加',
      timeConstraint: hardMatch
        ? { type: 'hard', time: hardMatch[1], label: hardMatch[1] }
        : isNight
        ? { type: 'soft', slot: 'night', label: '夜景' }
        : { type: 'none' },
      checkedIn: false
    })
    toolLogs.push(`已添加演示坐标：${place}`)
    return {
      reply: `已在演示模式下把 **${place}** 加入 Day ${ctx.currentDay.dayIndex} 雷达地图中。填入 DeepSeek API Key + 高德 Key 后，AI 会自动检索真实经纬度并完成智能排线。`,
      toolLogs
    }
  }

  return {
    reply: `当前处于免 Key 演示模式。你可以试试发送「帮我优化今天路线」或「加一个锦里看夜景」体验调度流程；若需完整自然语言行程解析，请点击顶部「设置」填入 DeepSeek API Key。`,
    toolLogs
  }
}
