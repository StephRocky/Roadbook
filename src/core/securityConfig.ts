/**
 * RoadBook 统一安全与业务规则配置中心
 * ------------------------------------------------------------
 * 所有输入长度限制、数量上限、防注入规则、URL 白名单、存储与导入限制
 * 均在此文件集中维护，供表单组件、Store、Markdown 解析器、AI 助手与高德服务共同引用。
 */

export interface TextFieldRule {
  /** 字段中文名（用于错误提示） */
  label: string
  /** 最大字符数（按 Unicode 码点计数） */
  maxLength: number
  /** 最小字符数（可选） */
  minLength?: number
  /** 是否允许换行符 */
  allowNewline?: boolean
  /** 允许的字符白名单正则（可选；若设置，则整串必须匹配） */
  allowedPattern?: RegExp
  /** 白名单不匹配时的提示文案 */
  patternMessage?: string
}

export const SECURITY_CONFIG = {
  /** 1. 业务数量与容量上限（防止无限制增长与性能/存储膨胀） */
  limits: {
    /** 每日最多添加的行程地点数 */
    maxWaypointsPerDay: 10,
    /** 单次行程最多包含的城市/区域站点数 */
    maxStopsPerTrip: 12,
    /** 单次行程/单站最多包含的天数 */
    maxDaysPerTrip: 15,
    /** 每次新建城市空白行程时允许的初始天数范围 */
    minInitialDays: 1,
    maxInitialDays: 7,
    /** AI 聊天面板最多保留的消息条数 */
    maxChatMessages: 60,
    /** 发送给 DeepSeek 的历史对话窗口条数 */
    maxAiHistoryWindow: 8,
    /** 单次 AI 对话最多允许的工具调用轮数 */
    maxAiToolRounds: 4,
    /** 单轮 AI 响应最多执行的工具调用数 */
    maxAiToolCallsPerRound: 6,
    /** AI 接口请求超时时间（毫秒） */
    aiRequestTimeoutMs: 30_000,
    /** 高德 POI / 城市搜索单次最大返回条数 */
    maxPoiCandidates: 5,
    maxCityCandidates: 6,
    /** 日期合法年份范围 */
    minYear: 2000,
    maxYear: 2100
  },

  /** 2. Markdown 导入与本地存储体积上限（防超大负载 / ReDoS / 存储打满） */
  payload: {
    /** Markdown 粘贴或导入最大字符数 */
    maxMarkdownChars: 30_000,
    /** Markdown 最大行数 */
    maxMarkdownLines: 400,
    /** 上传 .md / .txt 文件最大字节数（100 KB） */
    maxUploadFileBytes: 100 * 1024,
    /** 允许上传的文件扩展名 */
    allowedUploadExtensions: ['.md', '.txt'] as readonly string[],
    /** localStorage 单条行程 JSON 最大字节数（512 KB） */
    maxStorageTripBytes: 512 * 1024
  },

  /** 3. 全部用户输入字段长度与格式规则 */
  fields: {
    tripTitle: {
      label: '站点标题',
      maxLength: 10,
      allowNewline: false
    },
    dayTitle: {
      label: '日程标题',
      maxLength: 20,
      allowNewline: false
    },
    cityName: {
      label: '城市/地区名称',
      maxLength: 20,
      minLength: 1,
      allowNewline: false,
      allowedPattern: /^[\u4e00-\u9fa5A-Za-z0-9·\-\s]+$/,
      patternMessage: '地区名称仅支持中英文、数字及常见分隔符'
    },
    waypointName: {
      label: '地点名称',
      maxLength: 30,
      minLength: 1,
      allowNewline: false
    },
    waypointNote: {
      label: '游玩备注',
      maxLength: 120,
      allowNewline: true
    },
    waypointAddress: {
      label: '详细地址',
      maxLength: 100,
      allowNewline: false
    },
    placeSearchQuery: {
      label: '地点搜索词',
      maxLength: 40,
      allowNewline: false
    },
    iconSearchQuery: {
      label: '图标搜索词',
      maxLength: 30,
      allowNewline: false
    },
    aiPrompt: {
      label: 'AI 提问内容',
      maxLength: 500,
      minLength: 1,
      allowNewline: true
    },
    deepseekApiKey: {
      label: 'DeepSeek API Key',
      maxLength: 200,
      allowNewline: false,
      allowedPattern: /^[\x21-\x7E]*$/,
      patternMessage: 'API Key 不能包含空格、换行或特殊控制字符'
    },
    deepseekBaseUrl: {
      label: 'DeepSeek 接口地址',
      maxLength: 200,
      allowNewline: false
    },
    deepseekModel: {
      label: '模型名称',
      maxLength: 64,
      allowNewline: false,
      allowedPattern: /^[A-Za-z0-9._:/-]*$/,
      patternMessage: '模型名称仅支持字母、数字及 . _ : / -'
    },
    amapKey: {
      label: '高德 Key',
      maxLength: 64,
      allowNewline: false,
      allowedPattern: /^[A-Za-z0-9_-]*$/,
      patternMessage: '高德 Key 仅支持字母、数字、下划线和短横线'
    },
    amapSecurityCode: {
      label: '高德安全密钥',
      maxLength: 128,
      allowNewline: false,
      allowedPattern: /^[\x21-\x7E]*$/,
      patternMessage: '高德安全密钥不能包含空格、换行或特殊控制字符'
    }
  } satisfies Record<string, TextFieldRule>,

  /** 4. 防注入与内容安全策略 */
  injection: {
    /** 明确禁止的高危注入特征（XSS / 协议注入 / HTML 事件处理器 / 脚本与危险标签） */
    dangerousPatterns: [
      /<\s*\/?\s*(?:script|iframe|object|embed|svg|style|link|meta|base|form|img|audio|video|source|math|template|body|html|head|input|button|textarea|select)\b/i,
      /\bon[a-z]{2,20}\s*=/i,
      /\bsrcdoc\s*=/i,
      /\b(?:javascript|vbscript)\s*:/i,
      /\bdata\s*:\s*(?:text\/html|image\/svg\+xml|application\/xhtml\+xml)/i,
      /\bexpression\s*\(/i
    ] as readonly RegExp[],

    /** 自动净化时剔除的 HTML 标签与注释正则（不误伤数学小于/大于号） */
    htmlTagPattern: /<\/?[a-zA-Z!][^>]*>/g,

    /** 不可见控制字符、BOM 与双向文字欺骗字符（Bidi Override，保留 emoji 所需 ZWJ） */
    controlCharsPattern: /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069\uFEFF]/g,

    /** 防止 JSON 反序列化原型链污染的危险键名 */
    forbiddenObjectKeys: ['__proto__', 'constructor', 'prototype'] as readonly string[],

    /** 导出文件名非法字符 */
    illegalFilenameChars: /[\\/:*?"<>|\r\n\t]+/g,
    maxFilenameLength: 50
  },

  /** 5. 外部接口 URL 安全白名单（防止 SSRF / 内网探测 / 非法协议注入） */
  network: {
    /** 默认仅允许 https；本地开发允许 localhost / 127.0.0.1 的 http */
    allowedProtocols: ['https:'] as readonly string[],
    allowLocalhostHttp: true,
    /** 禁止访问云元数据、私有内网网段及危险地址 */
    blockedHostPatterns: [
      /^169\.254\.\d+\.\d+$/,
      /^10\.\d+\.\d+\.\d+$/,
      /^172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+$/,
      /^192\.168\.\d+\.\d+$/,
      /^100\.(?:6[4-9]|[7-9]\d|1[01]\d|1[2][0-7])\.\d+\.\d+$/,
      /^0\.0\.0\.0$/,
      /^\[::\]$/,
      /^\[(?:fe80|fc[0-9a-f]{2}|fd[0-9a-f]{2}):/i,
      /^metadata\.google\.internal$/i,
      /^metadata\.goog$/i
    ] as readonly RegExp[]
  },

  /** 6. 坐标范围边界 */
  geo: {
    globalLng: [-180, 180] as readonly [number, number],
    globalLat: [-90, 90] as readonly [number, number],
    amapChinaLng: [72, 136] as readonly [number, number],
    amapChinaLat: [3, 55] as readonly [number, number]
  },

  /** 7. 枚举白名单 */
  allowlists: {
    iconKeys: [
      'hotel', 'train', 'airport', 'subway', 'landmark', 'heritage', 'museum',
      'nature', 'viewpoint', 'food', 'hotpot', 'snack', 'cafe', 'night',
      'bar', 'show', 'shopping', 'market', 'photo', 'custom'
    ] as readonly string[],
    timeSlots: ['morning', 'noon', 'afternoon', 'evening', 'night'] as readonly string[],
    mapThemes: ['dark', 'light'] as readonly string[],
    mapModes: ['tactical', 'amap'] as readonly string[],
    mapScopes: ['city', 'province'] as readonly string[],
    keyStorageModes: ['local', 'session'] as readonly string[]
  }
} as const

export type SecurityFieldKey = keyof typeof SECURITY_CONFIG.fields
