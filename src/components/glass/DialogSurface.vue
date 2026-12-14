<template>
  <div ref="surface" class="modal-backdrop" tabindex="-1" role="dialog" aria-modal="true" @click.self="$emit('dismiss')">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, onUnmounted, ref } from 'vue'

const emit = defineEmits<{ dismiss: [] }>()
const surface = ref<HTMLElement>()
const opener = document.activeElement
const dialogs = () => document.querySelectorAll<HTMLElement>('.modal-backdrop')

function keydown(event: KeyboardEvent) {
  const layers = dialogs()
  if (event.isComposing || layers[layers.length-1] !== surface.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('dismiss')
  } else if (event.key === 'Tab') {
    const fields = Array.from(surface.value!.querySelectorAll<HTMLElement>(
      'summary,button:enabled,input:enabled,textarea:enabled,select:enabled,a[href],[tabindex="0"]'
    )).filter(el => (el.tabIndex >= 0 || el.tagName === 'SUMMARY') && el.getClientRects().length)
    const first = fields[0], last = fields[fields.length-1]
    const edge = event.shiftKey ? first : last
    if (document.activeElement === edge || !fields.includes(document.activeElement as HTMLElement)) {
      event.preventDefault()
      ;(event.shiftKey ? last : first)?.focus()
    }
  }
}

onMounted(() => {
  const el = surface.value!
  el.setAttribute('aria-label', el.querySelector('h3')?.textContent || 'RoadBook')
  document.addEventListener('keydown', keydown)
  const target = el.querySelector<HTMLElement>('[autofocus]') || el
  target.focus({preventScroll:true})
})
onBeforeUnmount(() => document.removeEventListener('keydown', keydown))
onUnmounted(() => {
  if (opener instanceof HTMLElement && opener.isConnected && document.activeElement === document.body) {
    opener.focus({preventScroll:true})
  }
})
</script>
