import { badgeBody } from '@/assets/gta-icons/badges'
import { stampBody } from '@/assets/gta-icons/stamps'

export const themes = [
  { id:'city', name:'经典都市', series:'city', exclusive:false, route:'#b58aff', label:'#e1d3ff', done:'#4cebb2' },
  { id:'coast', name:'落日海岸', series:'coast', exclusive:false, route:'#ffab72', label:'#ffdeba', done:'#5de3d8' },
  { id:'road', name:'荒野公路', series:'road', exclusive:true, route:'#ffc456', label:'#ffe4ab', done:'#c3df86' }
] as const

export const packs = [
  { id:'icons', name:'城市地标', series:'city', exclusive:false, body:null },
  { id:'stamps', name:'沿途印章', series:'coast', exclusive:false, body:stampBody },
  { id:'badges', name:'荒野徽章', series:'road', exclusive:true, body:badgeBody }
] as const

export type Theme = typeof themes[number]
export type Pack = typeof packs[number]
export type DisplayMode = 'light' | 'dark' | 'system'
export type Appearance = { mode: DisplayMode; theme: Theme['id']; pack: Pack['id'] }
export const defaults = { theme: themes[0].id, pack: packs[0].id }
export const gift = themes.find(t => t.exclusive)!
export const partner = (theme: Theme) => packs.find(p => p.series === theme.series)

export function resolveAppearance(raw: Partial<Appearance> | null, unlocked: boolean, legacy: unknown = 'dark'): Appearance {
  const mode = raw?.mode
  return {
    mode: mode === 'light' || mode === 'dark' || mode === 'system' ? mode : legacy === 'light' ? 'light' : 'dark',
    theme: themes.find(t => t.id === raw?.theme && (unlocked || !t.exclusive))?.id ?? defaults.theme,
    pack: packs.find(p => p.id === raw?.pack && (unlocked || !p.exclusive))?.id ?? defaults.pack
  }
}
