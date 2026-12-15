import { packs, type Pack } from '@/core/appearanceCatalog'
import type { GtaIconKey, IconCategory } from '@/core/types'

export interface GtaIconSpec {
  key: GtaIconKey
  name: string
  enName: string
  category: IconCategory
  categoryLabel: string
  accentColor: string
  mutedColor: string
  keywords: string[]
  svgBody: string
}

export const ICON_CATEGORIES: { key: IconCategory | 'all'; label: string }[] = [
  { key: 'all', label: '全部 (20)' },
  { key: 'stay', label: '安全屋 / 住宿' },
  { key: 'transport', label: '交通枢纽' },
  { key: 'sight', label: '地标景点' },
  { key: 'food', label: '补给 / 餐饮' },
  { key: 'night', label: '夜景 / 演艺' },
  { key: 'leisure', label: '潮流 / 休闲' }
]

const S = 'stroke="#0A0C0F" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round" paint-order="stroke fill"'
const P = (d: string) => `<path d="${d}" fill="currentColor" ${S}/>`

const ROWS: [GtaIconKey, string, string, IconCategory, string, string, string, string, string][] = [
  ['hotel','安全屋 / 酒店','SAFEHOUSE','stay','住宿','#34D399','#D1FAE5','酒店,民宿,客栈,旅馆,住宿,safehouse,hotel',P('M22 7L6 20H11V36H18.5V26H25.5V36H33V20H38L22 7Z')],
  ['train','高铁 / 火车站','RAILWAY','transport','交通','#38BDF8','#E0F2FE','高铁,火车站,动车,东站,南站,北站,西站',`${P('M12 10C12 7.5 14.5 6 22 6C29.5 6 32 7.5 32 10V27C32 29.8 29.8 32 27 32H17C14.2 32 12 29.8 12 27V10Z')}<rect x="15.5" y="11" width="13" height="8.5" rx="2" fill="#0A0C0F"/><circle cx="16.8" cy="26" r="2.2" fill="#0A0C0F"/><circle cx="27.2" cy="26" r="2.2" fill="#0A0C0F"/><path d="M15 32L11 38M29 32L33 38M13.5 35.5H30.5" stroke="#0A0C0F" stroke-width="3.2" stroke-linecap="round"/>`],
  ['airport','机场 / 航站楼','AIRPORT','transport','交通','#60A5FA','#DBEAFE','机场,航站楼,航班,飞机场,T1,T2',P('M22 5L25.2 16.5L38 22.5V26.5L25.2 23.2L24.8 32.5L29.5 35.5V38.5L22 36.5L14.5 38.5V35.5L19.2 32.5L18.8 23.2L6 26.5V22.5L18.8 16.5L22 5Z')],
  ['subway','地铁 / 公交站','TRANSIT','transport','交通','#22D3EE','#CFFAFE','地铁,公交,码头,渡口,缆车,轻轨',`<rect x="9" y="8" width="26" height="25" rx="6" fill="currentColor" ${S}/><rect x="13" y="12.5" width="18" height="9" rx="2" fill="#0A0C0F"/><circle cx="15.5" cy="27.5" r="2.2" fill="#0A0C0F"/><circle cx="28.5" cy="27.5" r="2.2" fill="#0A0C0F"/><path d="M13 33V37M31 33V37" stroke="#0A0C0F" stroke-width="3.5" stroke-linecap="round"/>`],
  ['landmark','核心地标','OBJECTIVE','sight','景点','#FBBF24','#FEF3C7','广场,塔,地标,中心,大桥,纪念碑,景点',P('M22 5L26.8 15.2L38 16.6L29.7 24.4L31.9 35.6L22 30.1L12.1 35.6L14.3 24.4L6 16.6L17.2 15.2L22 5Z')],
  ['heritage','古迹 / 寺庙','HERITAGE','sight','景点','#F59E0B','#FDE68A','古镇,寺,庙,祠,巷,故居,宫,遗址,书院,宽窄巷子,武侯祠',`${P('M5 17C11 16 16.5 11.5 22 7C27.5 11.5 33 16 39 17L36 21.5H8L5 17Z')}${P('M11 21.5H33V35.5H11V21.5Z')}<path d="M16 21.5V35.5M28 21.5V35.5M7 36H37" stroke="#0A0C0F" stroke-width="3.2" stroke-linecap="round"/>`],
  ['museum','博物馆 / 美术馆','MUSEUM','sight','景点','#94A3B8','#E2E8F0','博物馆,美术馆,展馆,纪念馆,科技馆,艺术馆',`${P('M22 7L6 15.5V19H38V15.5L22 7Z')}<rect x="10" y="19" width="4.5" height="13" fill="currentColor" ${S}/><rect x="19.75" y="19" width="4.5" height="13" fill="currentColor" ${S}/><rect x="29.5" y="19" width="4.5" height="13" fill="currentColor" ${S}/><rect x="6" y="32" width="32" height="5" rx="1.5" fill="currentColor" ${S}/>`],
  ['nature','公园 / 自然风光','NATURE','sight','景点','#4ADE80','#DCFCE7','公园,山,湖,海,动物园,熊猫,植物园,森林,湿地',`${P('M22 6L11 20H16L8 31H36L28 20H33L22 6Z')}<rect x="19.2" y="31" width="5.6" height="7" rx="1" fill="currentColor" ${S}/>`],
  ['viewpoint','观景台 / 制高点','LOOKOUT','sight','景点','#A3E635','#ECFCCB','观景台,山顶,展望,日出,日落,全景,天台',`${P('M6 22C10.5 13.5 16 10 22 10C28 10 33.5 13.5 38 22C33.5 30.5 28 34 22 34C16 34 10.5 30.5 6 22Z')}<circle cx="22" cy="22" r="6" fill="#0A0C0F"/><circle cx="22" cy="22" r="2.6" fill="currentColor"/>`],
  ['food','餐厅 / 正餐补给','DINER','food','餐饮','#FB7185','#FFE4E6','餐厅,饭店,午饭,晚饭,美食,川菜,私房菜,料理',`${P('M12 7V17C12 19.6 13.8 21.5 16 21.8V37H19.5V21.8C21.7 21.5 23.5 19.6 23.5 17V7H20.5V15.5H19V7H16.5V15.5H15V7H12Z')}${P('M27.5 7C27.5 7 33.5 9.5 33.5 20V24.5H30.5V37H27.5V7Z')}`],
  ['hotpot','火锅 / 特色大餐','HOTPOT','food','餐饮','#F97316','#FFEDD5','火锅,串串,烤肉,烧烤,海鲜,大餐,羊肉',`${P('M22 6C24.5 10.5 29.5 13.5 29.5 19.5C29.5 23.8 26.2 27 22 27C17.8 27 14.5 23.8 14.5 19.5C14.5 16.5 16.2 14.2 17.5 12.2C18 15 19.4 16 20.5 15.5C19.8 12.2 20.8 8.8 22 6Z')}${P('M8 26H36C35 32.5 30.2 36.5 22 36.5C13.8 36.5 9 32.5 8 26Z')}`],
  ['snack','小吃 / 夜市摊','STREET FOOD','food','餐饮','#FB923C','#FEF3C7','小吃,夜市,美食街,建设路,甜品,冰粉,面馆,早餐',`${P('M7 21H37C36.2 29.5 30.8 35.5 22 35.5C13.2 35.5 7.8 29.5 7 21Z')}<path d="M12 18L34 8M17 18L36 12" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M12 18L34 8M17 18L36 12" stroke="#0A0C0F" stroke-width="1.4" stroke-linecap="round"/>`],
  ['cafe','咖啡 / 茶社','CAFE & TEA','food','餐饮','#D97706','#FDE68A','咖啡,茶社,茶馆,鹤鸣,下午茶,奶茶,烘焙,cafe',`${P('M9 14H29V24.5C29 29.8 25 34 19.5 34H18.5C13 34 9 29.8 9 24.5V14Z')}<path d="M29 17H33C35.2 17 37 18.8 37 21C37 23.2 35.2 25 33 25H29" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round"/><path d="M15 9.5C15 7.5 16.5 7 16.5 5.5M22 9.5C22 7.5 23.5 7 23.5 5.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>`],
  ['night','夜景 / 灯光秀','NIGHTLIFE','night','夜游','#E879F9','#FAE8FF','夜景,夜游,灯光秀,江景,桥,九眼桥,外滩,洪崖洞',`${P('M27.5 8.5C19.5 8.5 13 15 13 23C13 31 19.5 37.5 27.5 37.5C31.5 37.5 35.1 35.8 37.6 33.1C35.6 33.7 33.4 33.8 31.2 33.2C25 31.6 21.3 25.2 22.9 19C23.9 15.1 26.7 12.1 30.2 10.7C29.3 9.3 28.4 8.5 27.5 8.5Z')}${P('M12 7L13.6 11.2L17.8 12.8L13.6 14.4L12 18.6L10.4 14.4L6.2 12.8L10.4 11.2L12 7Z')}`],
  ['bar','酒吧 / Livehouse','CLUB & BAR','night','夜游','#C084FC','#F3E8FF','酒吧,精酿,清吧,livehouse,夜店,微醺,小酒馆',P('M8 9H36L24.5 23.5V33.5H31V37.5H13V33.5H19.5V23.5L8 9Z')],
  ['show','演出 / 剧院活动','EVENT SHOW','night','演艺','#F43F5E','#FFE4E6','演出,川剧,话剧,音乐会,演唱会,剧院,电影,活动',`${P('M7 13H37V18.5C34.8 18.5 33 20.1 33 22C33 23.9 34.8 25.5 37 25.5V31H7V25.5C9.2 25.5 11 23.9 11 22C11 20.1 9.2 18.5 7 18.5V13Z')}<path d="M22 17.2L23.5 20.3L26.9 20.8L24.4 23.1L25 26.4L22 24.8L19 26.4L19.6 23.1L17.1 20.8L20.5 20.3L22 17.2Z" fill="#0A0C0F"/>`],
  ['shopping','商圈 / 购物中心','SHOPPING','leisure','休闲','#F472B6','#FCE7F3','太古里,IFS,春熙路,商场,购物,步行街,免税,商圈',`<path d="M15.5 15V12C15.5 8.6 18.4 6 22 6C25.6 6 28.5 8.6 28.5 12V15" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>${P('M9 15H35L37.5 37H6.5L9 15Z')}<circle cx="16.5" cy="21.5" r="2" fill="#0A0C0F"/><circle cx="27.5" cy="21.5" r="2" fill="#0A0C0F"/>`],
  ['market','文创园 / 市集','CREATIVE HUB','leisure','休闲','#2DD4BF','#CCFBF1','文创,东郊记忆,市集,创意园,书店,买手店,社区',`${P('M6 16L10 9H34L38 16C38 19 35.5 21 32.5 21C30 21 28 19.6 27.3 18C26.5 19.6 24.4 21 22 21C19.6 21 17.5 19.6 16.7 18C16 19.6 14 21 11.5 21C8.5 21 6 19 6 16Z')}${P('M10 21H34V36H10V21Z')}<rect x="18" y="26.5" width="8" height="9.5" fill="#0A0C0F"/>`],
  ['photo','出片机位 / 摄影','PHOTO OP','leisure','休闲','#818CF8','#E0E7FF','拍照,机位,摄影,打卡墙,涂鸦,网红',`${P('M15.5 11L18 8H26L28.5 11H35C36.8 11 38 12.4 38 14.2V33C38 34.8 36.8 36 35 36H9C7.2 36 6 34.8 6 33V14.2C6 12.4 7.2 11 9 11H15.5Z')}<circle cx="22" cy="23.5" r="6.8" fill="#0A0C0F"/><circle cx="22" cy="23.5" r="3.4" fill="currentColor"/>`],
  ['custom','自由标记','CUSTOM PIN','leisure','标记','#A855F7','#F3E8FF','其他,标记,自定义,集合点',P('M22 6C14.8 6 9 11.8 9 19C9 28.5 22 38.5 22 38.5C22 38.5 35 28.5 35 19C35 11.8 29.2 6 22 6ZM22 23.5C19.5 23.5 17.5 21.5 17.5 19C17.5 16.5 19.5 14.5 22 14.5C24.5 14.5 26.5 16.5 26.5 19C26.5 21.5 24.5 23.5 22 23.5Z')]
]

export const GTA_ICONS = Object.fromEntries(
  ROWS.map(([key, name, enName, category, categoryLabel, accentColor, mutedColor, kw, svgBody]) => [
    key,
    { key, name, enName, category, categoryLabel, accentColor, mutedColor, keywords: kw.split(','), svgBody }
  ])
) as Record<GtaIconKey, GtaIconSpec>

export const GTA_ICON_LIST: GtaIconSpec[] = Object.values(GTA_ICONS)

export function inferGtaIcon(name: string, note = ''): GtaIconKey {
  const text = `${name} ${note}`.toLowerCase()
  return GTA_ICON_LIST.find((s) => s.keywords.some((kw) => text.includes(kw.toLowerCase())))?.key || 'landmark'
}

export function displayIcon(key: GtaIconKey, pack: Pack['id']): GtaIconSpec {
  const spec = GTA_ICONS[key] || GTA_ICONS.custom
  const body = packs.find(p => p.id === pack)?.body
  return body ? { ...spec, svgBody: body(spec.key) } : spec
}

export function buildStandaloneSvgString(key: GtaIconKey, checked = true, size = 44, pack: Pack['id'] = 'icons'): string {
  const s = displayIcon(key, pack)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 44 44" style="color:${checked ? s.accentColor : s.mutedColor}">${s.svgBody}</svg>`
}
