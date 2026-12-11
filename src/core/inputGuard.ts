import { SECURITY_CONFIG, type SecurityFieldKey, type TextFieldRule } from './securityConfig'
import type { AppSettings, DayPlan, GtaIconKey, MapScope, RegionStop, TimeConstraint, TimeSlot, Trip, Waypoint } from './types'

export type ValidationResult<T = string> = { ok: true; value: T } | { ok: false; error: string }

const ICON_KEY_SET = new Set<string>(SECURITY_CONFIG.allowlists.iconKeys)
const TIME_SLOT_SET = new Set<string>(SECURITY_CONFIG.allowlists.timeSlots)
const FORBIDDEN_KEY_SET = new Set<string>(SECURITY_CONFIG.injection.forbiddenObjectKeys)

/** 按 Unicode 码点统计真实字数（中文、emoji 均按 1 字计算） */
export const countChars = (text: string): number => Array.from(text).length

/** 按 Unicode 码点安全截断，避免截断 emoji 代理对 */
export const sliceChars = (text: string, maxLength: number): string =>
  Array.from(text).slice(0, Math.max(0, maxLength)).join('')

/** 检测是否命中高危注入特征（XSS / 脚本标签 / 事件处理器 / 危险协议） */
export function hasInjectionPayload(raw: string): boolean {
  if (!raw) return false
  return SECURITY_CONFIG.injection.dangerousPatterns.some((re) => re.test(raw))
}

/** 清理控制字符、Bidi 欺骗字符、HTML 标签与多余换行，并按规则截断 */
export function sanitizeField(raw: unknown, fieldKey: SecurityFieldKey): string {
  const rule: TextFieldRule = SECURITY_CONFIG.fields[fieldKey]
  let str = typeof raw === 'string' ? raw : ''
  str = str.replace(SECURITY_CONFIG.injection.controlCharsPattern, '')
  str = str.replace(SECURITY_CONFIG.injection.htmlTagPattern, '')
  str = rule.allowNewline ? str.replace(/\r\n?/g, '\n') : str.replace(/[\r\n\t]+/g, ' ')
  str = str.trim()
  if (countChars(str) > rule.maxLength) str = sliceChars(str, rule.maxLength)
  return str
}

/**
 * 表单提交级严格校验：
 * 1. 先拦截高危注入载荷（不静默放行恶意输入）
 * 2. 清理控制字符并校验长度、必填与白名单正则
 */
export function validateField(
  raw: unknown,
  fieldKey: SecurityFieldKey,
  options?: { required?: boolean }
): ValidationResult<string> {
  const rule: TextFieldRule = SECURITY_CONFIG.fields[fieldKey]
  const rawStr = typeof raw === 'string' ? raw : ''

  if (hasInjectionPayload(rawStr)) {
    return { ok: false, error: `${rule.label}包含不安全字符或脚本片段，请修改后重试` }
  }

  let cleaned = rawStr
    .replace(SECURITY_CONFIG.injection.controlCharsPattern, '')
    .replace(SECURITY_CONFIG.injection.htmlTagPattern, '')
  cleaned = rule.allowNewline ? cleaned.replace(/\r\n?/g, '\n') : cleaned.replace(/[\r\n\t]+/g, ' ')
  cleaned = cleaned.trim()

  const isRequired = options?.required ?? (rule.minLength !== undefined && rule.minLength > 0)
  if (!cleaned) {
    return isRequired
      ? { ok: false, error: `请输入${rule.label}` }
      : { ok: true, value: '' }
  }

  if (countChars(cleaned) > rule.maxLength) {
    return { ok: false, error: `${rule.label}最多 ${rule.maxLength} 个字` }
  }

  if (rule.allowedPattern && !rule.allowedPattern.test(cleaned)) {
    return { ok: false, error: rule.patternMessage || `${rule.label}格式不正确` }
  }

  return { ok: true, value: cleaned }
}

/** 校验外部接口 Base URL（防止 javascript: / data: / SSRF） */
export function validateApiBaseUrl(raw: string, fallback = 'https://api.deepseek.com'): ValidationResult<string> {
  const trimmed = raw.replace(SECURITY_CONFIG.injection.controlCharsPattern, '').trim()
  if (!trimmed) return { ok: true, value: fallback }
  if (countChars(trimmed) > SECURITY_CONFIG.fields.deepseekBaseUrl.maxLength) {
    return { ok: false, error: `接口地址最多 ${SECURITY_CONFIG.fields.deepseekBaseUrl.maxLength} 个字符` }
  }
  if (hasInjectionPayload(trimmed)) {
    return { ok: false, error: '接口地址包含不安全字符' }
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { ok: false, error: '接口地址格式不正确，请使用 https:// 开头的完整地址' }
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: '接口地址不允许携带内嵌账号或密码' }
  }
  if (parsed.search || parsed.hash) {
    return { ok: false, error: '接口基础地址不允许携带查询参数或锚点片段' }
  }

  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  const protocolOk =
    SECURITY_CONFIG.network.allowedProtocols.includes(parsed.protocol) ||
    (SECURITY_CONFIG.network.allowLocalhostHttp && isLocal && parsed.protocol === 'http:')

  if (!protocolOk) {
    return { ok: false, error: '接口地址仅支持 https:// 协议（本地调试支持 http://localhost）' }
  }

  if (SECURITY_CONFIG.network.blockedHostPatterns.some((re) => re.test(parsed.hostname))) {
    return { ok: false, error: '不允许使用内网或受限主机地址作为接口地址' }
  }

  return { ok: true, value: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '') }
}

/** 校验 ISO 日期字符串（YYYY-MM-DD 且为合法公历日期、在配置年份范围内） */
export function isValidIsoDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return false
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  if (y < SECURITY_CONFIG.limits.minYear || y > SECURITY_CONFIG.limits.maxYear) return false
  const dt = new Date(y, mo - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d
}

/** 校验 HH:mm 时间格式 */
export function isValidHHMM(t: string): boolean {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim())
  if (!m) return false
  const h = Number(m[1]), mi = Number(m[2])
  return h >= 0 && h <= 23 && mi >= 0 && mi <= 59
}

/** 校验经纬度是否在合法全球范围内 */
export function isValidGlobalCoord(lng: number, lat: number): boolean {
  const [minLng, maxLng] = SECURITY_CONFIG.geo.globalLng
  const [minLat, maxLat] = SECURITY_CONFIG.geo.globalLat
  return Number.isFinite(lng) && Number.isFinite(lat) && lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat
}

/** 白名单校验图标 Key */
export function sanitizeIconKey(key: unknown, fallback: GtaIconKey = 'landmark'): GtaIconKey {
  const k = typeof key === 'string' ? key.trim().toLowerCase() : ''
  return ICON_KEY_SET.has(k) ? (k as GtaIconKey) : fallback
}

/** 净化时间约束对象 */
export function sanitizeTimeConstraint(tc: unknown): TimeConstraint {
  if (!tc || typeof tc !== 'object') return { type: 'none' }
  const obj = tc as Record<string, unknown>
  if (obj.type === 'hard' && typeof obj.time === 'string' && isValidHHMM(obj.time)) {
    const [h, m] = obj.time.trim().split(':')
    const norm = `${h.padStart(2, '0')}:${m}`
    return { type: 'hard', time: norm, label: norm }
  }
  if (obj.type === 'soft') {
    const slot = typeof obj.slot === 'string' && TIME_SLOT_SET.has(obj.slot) ? (obj.slot as TimeSlot) : 'afternoon'
    const label = sanitizeField(typeof obj.label === 'string' ? obj.label : slot, 'dayTitle')
    return { type: 'soft', slot, label: sliceChars(label || slot, 12) }
  }
  return { type: 'none' }
}

/** 校验 Markdown 文本体积与行数 */
export function validateMarkdownPayload(md: string): ValidationResult<string> {
  if (!md || !md.trim()) return { ok: false, error: '导入内容为空' }
  if (md.length > SECURITY_CONFIG.payload.maxMarkdownChars) {
    return { ok: false, error: `导入内容过长（上限 ${SECURITY_CONFIG.payload.maxMarkdownChars} 字符），请精简后再试` }
  }
  const lines = md.split(/\r?\n/)
  if (lines.length > SECURITY_CONFIG.payload.maxMarkdownLines) {
    return { ok: false, error: `导入行数超出上限（最多 ${SECURITY_CONFIG.payload.maxMarkdownLines} 行）` }
  }
  if (hasInjectionPayload(md)) {
    return { ok: false, error: '导入内容包含不安全的脚本或 HTML 代码，已拦截' }
  }
  return { ok: true, value: md }
}

/** 校验上传文件扩展名与体积 */
export function validateUploadFile(file: File): ValidationResult<File> {
  const lower = file.name.toLowerCase()
  const extOk = SECURITY_CONFIG.payload.allowedUploadExtensions.some((ext) => lower.endsWith(ext))
  if (!extOk) {
    return { ok: false, error: `仅支持上传 ${SECURITY_CONFIG.payload.allowedUploadExtensions.join(' / ')} 格式文件` }
  }
  if (file.size <= 0) {
    return { ok: false, error: '上传的文件内容为空，请检查后重试' }
  }
  if (file.size > SECURITY_CONFIG.payload.maxUploadFileBytes) {
    const kb = Math.round(SECURITY_CONFIG.payload.maxUploadFileBytes / 1024)
    return { ok: false, error: `文件体积超过上限（最大 ${kb} KB）` }
  }
  return { ok: true, value: file }
}

/** 转义注入 AI System Prompt 数据块中的标签边界字符，防止 Prompt 逃逸 */
export function escapePromptData(raw: string): string {
  return raw
    .replace(SECURITY_CONFIG.injection.controlCharsPattern, '')
    .replace(/[<>]/g, (ch) => (ch === '<' ? '＜' : '＞'))
}

/** 净化导出文件名（防止路径穿越字符与非法符号） */
export function sanitizeFilename(raw: string, fallback = 'roadbook-trip'): string {
  const cleaned = raw
    .replace(SECURITY_CONFIG.injection.controlCharsPattern, '')
    .replace(SECURITY_CONFIG.injection.illegalFilenameChars, '_')
    .replace(/\.{2,}/g, '_')
    .trim()
  const sliced = sliceChars(cleaned, SECURITY_CONFIG.injection.maxFilenameLength)
  return sliced || fallback
}

/** 防原型链污染的安全 JSON 解析 */
export function safeJsonParse<T = unknown>(raw: string | null, maxBytes = SECURITY_CONFIG.payload.maxStorageTripBytes): T | null {
  if (!raw || raw.length > maxBytes) return null
  try {
    return JSON.parse(raw, (key, value) => (FORBIDDEN_KEY_SET.has(key) ? undefined : value)) as T
  } catch {
    return null
  }
}

/** 净化单个地点对象（用于反序列化 / 导入 / AI 工具写入兜底） */
export function sanitizeWaypoint(raw: Partial<Waypoint>, fallbackId: string): Waypoint {
  const name = sanitizeField(raw.name, 'waypointName') || '未命名地点'
  const note = sanitizeField(raw.note, 'waypointNote')
  const address = sanitizeField(raw.address, 'waypointAddress')
  const validCoord = typeof raw.lng === 'number' && typeof raw.lat === 'number' && isValidGlobalCoord(raw.lng, raw.lat)
  const lng = validCoord ? raw.lng! : 0
  const lat = validCoord ? raw.lat! : 0
  const checkedIn = Boolean(raw.checkedIn)
  const checkedInAt = checkedIn && typeof raw.checkedInAt === 'string' && isValidHHMM(raw.checkedInAt) ? raw.checkedInAt.trim() : undefined

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? sliceChars(raw.id.trim(), 48) : fallbackId,
    name,
    iconKey: sanitizeIconKey(raw.iconKey, 'landmark'),
    lng,
    lat,
    address: address || undefined,
    note: note || undefined,
    timeConstraint: sanitizeTimeConstraint(raw.timeConstraint),
    checkedIn,
    checkedInAt,
    isStart: Boolean(raw.isStart),
    isEnd: Boolean(raw.isEnd && !raw.isStart)
  }
}

const addDaysSafe = (base: string, off: number): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(base)
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date()
  d.setDate(d.getDate() + off)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 净化整份 Trip（严格应用站点数上限、天数上限、每日地点上限、单一起终点、日期无交叉与防注入清洗） */
export function sanitizeTrip(raw: Trip): Trip {
  const today = new Date().toISOString().slice(0, 10)
  const rawStops = Array.isArray(raw?.stops) ? raw.stops : []
  const stops: RegionStop[] = rawStops
    .slice(0, SECURITY_CONFIG.limits.maxStopsPerTrip)
    .map((s, si) => {
      const rawCity = sanitizeField(s?.name, 'cityName')
      const name = rawCity && SECURITY_CONFIG.fields.cityName.allowedPattern.test(rawCity) ? rawCity : '广州'
      const scope: MapScope = s?.scope === 'province' ? 'province' : 'city'
      const center =
        s?.center && isValidGlobalCoord(s.center.lng, s.center.lat)
          ? { lng: s.center.lng, lat: s.center.lat }
          : undefined
      const days: DayPlan[] = (Array.isArray(s?.days) ? s.days : [])
        .slice(0, SECURITY_CONFIG.limits.maxDaysPerTrip)
        .map((d, idx) => {
          let seenStart = false
          let seenEnd = false
          const waypoints = (Array.isArray(d?.waypoints) ? d.waypoints : [])
            .slice(0, SECURITY_CONFIG.limits.maxWaypointsPerDay)
            .map((w, wi) => {
              const clean = sanitizeWaypoint(w || {}, `wp_${si}_${idx}_${wi}`)
              if (clean.isStart) {
                if (seenStart) clean.isStart = false
                else seenStart = true
              }
              if (clean.isEnd) {
                if (seenEnd) clean.isEnd = false
                else seenEnd = true
              }
              return clean
            })
          return {
            id: typeof d?.id === 'string' && d.id.trim() ? sliceChars(d.id.trim(), 48) : `day_${Date.now()}_${si}_${idx + 1}`,
            dayIndex: idx + 1,
            date: typeof d?.date === 'string' && isValidIsoDate(d.date) ? d.date : today,
            title: sanitizeField(d?.title, 'dayTitle') || `${name}探索 Day ${idx + 1}`,
            routeDrawn: Boolean(d?.routeDrawn),
            waypoints
          }
        })
      const stopTitle =
        sanitizeField(s?.title, 'tripTitle') || sliceChars(`${name}行程`, SECURITY_CONFIG.fields.tripTitle.maxLength)
      return {
        id: typeof s?.id === 'string' && s.id.trim() ? sliceChars(s.id.trim(), 48) : `stop_${Date.now()}_${si + 1}`,
        name,
        title: stopTitle,
        scope,
        center,
        days
      }
    })
    .filter((s) => s.days.length > 0)

  // 保证反序列化后站内日期递增且跨站日期无交叉
  for (let i = 0; i < stops.length; i++) {
    const prevLast = i > 0 ? stops[i - 1].days[stops[i - 1].days.length - 1]?.date : undefined
    let baseDate = stops[i].days[0].date
    if (prevLast && baseDate < prevLast) baseDate = prevLast
    stops[i].days.forEach((d, idx) => {
      d.dayIndex = idx + 1
      const minDate = addDaysSafe(baseDate, idx)
      if (idx === 0) d.date = baseDate
      else if (d.date < minDate) d.date = minDate
    })
  }

  return {
    id: typeof raw?.id === 'string' && raw.id.trim() ? sliceChars(raw.id.trim(), 64) : `trip_${Date.now()}`,
    createdAt: typeof raw?.createdAt === 'string' && isValidIsoDate(raw.createdAt) ? raw.createdAt : (stops[0]?.days[0]?.date || today),
    stops
  }
}

/** 净化持久化读取的 AppSettings（白名单映射，防原型链污染与非法 URL） */
export function sanitizeSettings(pub: Record<string, unknown>, sec: Record<string, unknown>, def: AppSettings): AppSettings {
  const pickStr = (v: unknown) => (typeof v === 'string' ? v : '')
  const baseUrlRes = validateApiBaseUrl(pickStr(pub.deepseekBaseUrl), def.deepseekBaseUrl)
  const keyStorageMode = SECURITY_CONFIG.allowlists.keyStorageModes.includes(pickStr(pub.keyStorageMode))
    ? (pickStr(pub.keyStorageMode) as 'local' | 'session')
    : def.keyStorageMode
  const mapTheme = SECURITY_CONFIG.allowlists.mapThemes.includes(pickStr(pub.mapTheme))
    ? (pickStr(pub.mapTheme) as 'dark' | 'light')
    : def.mapTheme
  const mapMode = SECURITY_CONFIG.allowlists.mapModes.includes(pickStr(pub.mapMode))
    ? (pickStr(pub.mapMode) as 'tactical' | 'amap')
    : def.mapMode

  const apiKey = validateField(pickStr(sec.deepseekApiKey) || pickStr(pub.deepseekApiKey), 'deepseekApiKey', { required: false })
  const model = validateField(pickStr(pub.deepseekModel), 'deepseekModel', { required: false })
  const amapKey = validateField(pickStr(sec.amapKey) || pickStr(pub.amapKey), 'amapKey', { required: false })
  const amapSec = validateField(pickStr(sec.amapSecurityCode) || pickStr(pub.amapSecurityCode), 'amapSecurityCode', { required: false })

  return {
    deepseekApiKey: apiKey.ok ? apiKey.value : '',
    deepseekBaseUrl: baseUrlRes.ok ? baseUrlRes.value : def.deepseekBaseUrl,
    deepseekModel: model.ok && model.value ? model.value : def.deepseekModel,
    amapKey: amapKey.ok ? amapKey.value : '',
    amapSecurityCode: amapSec.ok ? amapSec.value : '',
    keyStorageMode,
    mapTheme,
    mapMode
  }
}
