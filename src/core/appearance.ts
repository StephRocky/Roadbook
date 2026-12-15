import { computed, ref, shallowRef, watch } from 'vue'
import { gift, partner, packs, resolveAppearance, themes, type Appearance, type Theme } from './appearanceCatalog'
import { connectSupport, unlocked } from './support'

const key = 'roadbook_appearance_v1'
function read(key: string) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') }
  catch { return null }
}

function load() {
  return resolveAppearance(read(key), unlocked.value, read('waypoint_gta_settings_v1')?.mapTheme)
}

// A failed write may change the screen for this session, never the source of a poster.
const saved = shallowRef(load())
const selection = shallowRef(saved.value)
const preview = shallowRef<Partial<Appearance>>({})
export const unsaved = ref(false)
export const current = computed(() => ({ ...selection.value, ...preview.value }))
export const theme = computed(() => themes.find(t => t.id === current.value.theme)!)
export const pack = computed(() => packs.find(p => p.id === current.value.pack)!)
export const posterPack = computed(() => resolveAppearance(saved.value, unlocked.value).pack)
export const canExportPack = computed(() => !pack.value.exclusive || unlocked.value)
export const previewName = computed(() => [preview.value.theme && theme.value.name, preview.value.pack && pack.value.name].filter(Boolean).join(' · '))

const system = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
const systemDark = ref(system?.matches)
system?.addEventListener('change', e => { systemDark.value = e.matches })
export const brightness = computed(() => current.value.mode === 'system'
  ? systemDark.value ? 'dark' : 'light'
  : current.value.mode)

function persist(next: Appearance) {
  selection.value = next
  try {
    localStorage.setItem(key, JSON.stringify(next))
    saved.value = next
    unsaved.value = false
  } catch { unsaved.value = true }
}

export function exitPreview() { preview.value = {} }

export function choose(patch: Partial<Appearance>) {
  const trial = { ...preview.value }
  const next = { ...selection.value }
  const allowed = resolveAppearance({ ...next, ...patch }, unlocked.value)
  // An explicit choice replaces only the corresponding part of an existing preview.
  if (patch.theme) {
    if (patch.theme !== allowed.theme) trial.theme = patch.theme
    else {
      next.theme = allowed.theme
      delete trial.theme
    }
  }
  if (patch.pack) {
    if (patch.pack !== allowed.pack) trial.pack = patch.pack
    else {
      next.pack = allowed.pack
      delete trial.pack
    }
  }
  preview.value = trial
  if (patch.mode) next.mode = allowed.mode
  if (patch.mode || patch.theme === allowed.theme || patch.pack === allowed.pack) persist(next)
}

export function chooseSet(item: Theme) {
  const match = partner(item)
  if (match) choose({ theme:item.id, pack:match.id })
}

export function toggleBrightness() {
  choose({ mode: brightness.value === 'dark' ? 'light' : 'dark' })
}

export function initializeSupport() {
  return connectSupport((apply,initial)=>{
    exitPreview()
    if(initial)selection.value=saved.value=load()
    else if(!unlocked.value) {
      saved.value=resolveAppearance(saved.value,false)
      persist(resolveAppearance(selection.value,false))
    } else if(apply)chooseSet(gift)
    else if(!unsaved.value)persist(saved.value)
  })
}

if (typeof window !== 'undefined') window.addEventListener('storage', e => {
  if (e.key !== null && e.key !== key) return
  selection.value = saved.value = load()
  unsaved.value = false
  exitPreview()
})
if (typeof document !== 'undefined') {
  watch(brightness, value => document.documentElement.setAttribute('data-theme', value), { immediate:true })
}
