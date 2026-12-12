/**
 * RoadBook — 高德 JS API v2 安全代理与按 IP 限流 Worker（Cloudflare Workers）
 *
 * 作用：
 * 1. 隐藏高德安全密钥（AMAP_SECURITY_CODE），前端仅配置公开 Key + serviceHost
 * 2. 校验 Origin / Referer，防止第三方站点盗刷
 * 3. 对计费/配额敏感的检索接口（POI / 地理编码 / 行政区 / 路径规划）按 IP 做每日限流
 *    - 优先使用绑定的 Cloudflare KV（RATE_LIMIT_KV）实现跨节点持久计数
 *    - 未绑定 KV 时自动回退到单实例内存计数（零配置即可试跑）
 */

const QUOTA_PATH_PATTERNS = [
  /^\/v3\/place\//,
  /^\/v5\/place\//,
  /^\/v3\/assistant\//,
  /^\/v3\/geocode\//,
  /^\/v3\/config\/district/,
  /^\/v3\/direction\//,
  /^\/v5\/direction\//
]

// 未绑定 KV 时的轻量内存回退（单实例生效，上限 5000 条防内存增长）
const memoryCounter = new Map()

function todayKey() {
  return new Date().toISOString().slice(0, 10)
}

function parseAllowedOrigins(raw) {
  return String(raw || '')
    .split(',')
    .map(s => s.trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

function isOriginAllowed(request, allowedList) {
  if (!allowedList.length) return true
  const origin = (request.headers.get('Origin') || '').replace(/\/+$/, '')
  if (origin) return allowedList.includes(origin)
  const referer = request.headers.get('Referer') || ''
  if (!referer) return false
  try {
    const refOrigin = new URL(referer).origin
    return allowedList.includes(refOrigin)
  } catch {
    return false
  }
}

function corsHeaders(request, allowedList) {
  const origin = (request.headers.get('Origin') || '').replace(/\/+$/, '')
  const allowOrigin = !allowedList.length ? (origin || '*') : (allowedList.includes(origin) ? origin : allowedList[0])
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  }
}

function getClientIp(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
    'unknown'
  )
}

async function consumeQuota(env, ip, limit) {
  const key = `amap_rl:${todayKey()}:${ip}`
  if (env.RATE_LIMIT_KV) {
    const raw = await env.RATE_LIMIT_KV.get(key)
    const count = raw ? Number(raw) || 0 : 0
    if (count >= limit) return { allowed: false, remaining: 0 }
    await env.RATE_LIMIT_KV.put(key, String(count + 1), { expirationTtl: 86400 })
    return { allowed: true, remaining: Math.max(0, limit - count - 1) }
  }

  if (memoryCounter.size > 5000) memoryCounter.clear()
  const count = memoryCounter.get(key) || 0
  if (count >= limit) return { allowed: false, remaining: 0 }
  memoryCounter.set(key, count + 1)
  return { allowed: true, remaining: Math.max(0, limit - count - 1) }
}

function buildQuotaExceededResponse(url, headers) {
  const payload = JSON.stringify({
    status: '0',
    info: 'DAILY_QUERY_OVER_LIMIT',
    infocode: '10044',
    message: '今日公共体验检索额度已用完，请在 RoadBook 设置中填入个人高德 Key 继续使用'
  })
  // 高德 JS API v2 检索常走 JSONP（callback 参数），返回合法 JSONP 回调以便前端精准识别限流
  const cb = url.searchParams.get('callback')
  if (cb && /^[A-Za-z0-9_$.]+$/.test(cb)) {
    return new Response(`${cb}(${payload})`, {
      status: 200,
      headers: { ...headers, 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' }
    })
  }
  return new Response(payload, {
    status: 429,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  })
}

function resolveUpstreamUrl(subPath, searchParams, securityCode) {
  let upstreamOrigin = 'https://restapi.amap.com'
  if (subPath.startsWith('/v4/map/styles')) upstreamOrigin = 'https://webapi.amap.com'
  else if (subPath.startsWith('/v3/vectormap')) upstreamOrigin = 'https://fmap01.amap.com'

  const params = new URLSearchParams(searchParams)
  params.set('jscode', securityCode)
  return `${upstreamOrigin}${subPath}?${params.toString()}`
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const allowedList = parseAllowedOrigins(env.ALLOWED_ORIGINS)
    const cors = corsHeaders(request, allowedList)

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors })
    }

    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, service: 'roadbook-amap-proxy' }), {
        status: 200,
        headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' }
      })
    }

    if (!url.pathname.startsWith('/_AMapService/')) {
      return new Response(JSON.stringify({ ok: false, error: 'Not Found' }), {
        status: 404,
        headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' }
      })
    }

    if (!isOriginAllowed(request, allowedList)) {
      return new Response(JSON.stringify({ ok: false, error: 'Origin not allowed' }), {
        status: 403,
        headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' }
      })
    }

    const securityCode = String(env.AMAP_SECURITY_CODE || '').trim()
    if (!securityCode) {
      return new Response(JSON.stringify({ ok: false, error: 'AMAP_SECURITY_CODE is not configured' }), {
        status: 500,
        headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' }
      })
    }

    const subPath = url.pathname.slice('/_AMapService'.length)
    const needsQuotaCheck = QUOTA_PATH_PATTERNS.some(re => re.test(subPath))
    let remainingHeader = null

    if (needsQuotaCheck) {
      const limit = Math.max(1, Number(env.DAILY_SEARCH_LIMIT) || 30)
      const { allowed, remaining } = await consumeQuota(env, getClientIp(request), limit)
      if (!allowed) return buildQuotaExceededResponse(url, cors)
      remainingHeader = String(remaining)
    }

    const upstreamUrl = resolveUpstreamUrl(subPath, url.searchParams, securityCode)
    const upstreamHeaders = {
      Accept: request.headers.get('Accept') || '*/*',
      'User-Agent': request.headers.get('User-Agent') || 'RoadBook-Amap-Proxy/1.0'
    }
    const reqOrigin = request.headers.get('Origin') || ''
    const reqReferer = request.headers.get('Referer') || (reqOrigin ? `${reqOrigin.replace(/\/+$/, '')}/` : '')
    if (reqReferer) upstreamHeaders.Referer = reqReferer
    if (reqOrigin) upstreamHeaders.Origin = reqOrigin

    const upstreamRes = await fetch(upstreamUrl, {
      method: request.method,
      headers: upstreamHeaders,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body
    })

    const resHeaders = new Headers(upstreamRes.headers)
    Object.entries(cors).forEach(([k, v]) => resHeaders.set(k, v))
    if (remainingHeader !== null) resHeaders.set('X-RoadBook-Quota-Remaining', remainingHeader)

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: resHeaders
    })
  }
}
