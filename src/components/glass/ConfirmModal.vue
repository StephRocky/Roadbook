<template>
  <DialogSurface class="confirm-backdrop" @dismiss="$emit('cancel')">
    <div class="modal-card liquid-glass-elevated confirm-modal">
      <div class="confirm-head">
        <span class="warn-badge">⚠</span>
        <div>
          <h3>{{ title }}</h3>
          <p class="confirm-msg">{{ message }}</p>
        </div>
      </div>
      <div class="confirm-actions">
        <button type="button" autofocus class="liquid-btn" @click="$emit('cancel')">{{ cancelText }}</button>
        <button type="button" class="liquid-pill danger-pill" @click="$emit('confirm')">{{ confirmText }}</button>
      </div>
    </div>
  </DialogSurface>
</template>

<script setup lang="ts">
import DialogSurface from './DialogSurface.vue'
withDefaults(
  defineProps<{
    title: string
    message: string
    confirmText?: string
    cancelText?: string
  }>(),
  { confirmText: '确认操作', cancelText: '取消' }
)

defineEmits<{
  (e: 'confirm'): void
  (e: 'cancel'): void
}>()
</script>

<style scoped>
.confirm-backdrop{z-index:110}
.confirm-modal{max-width:420px;gap:16px}
.confirm-head{display:flex;align-items:flex-start;gap:12px}
.warn-badge{width:34px;height:34px;border-radius:12px;background:rgba(244,63,94,.2);border:1px solid rgba(251,113,133,.45);color:var(--danger-text);display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0}
.confirm-head h3{font-size:16px;font-weight:700;color:var(--text-primary)}
.confirm-msg{margin-top:6px;font-size:12.5px;line-height:1.55;color:var(--text-secondary)}
.confirm-actions{display:flex;justify-content:flex-end;gap:10px}
.danger-pill{background:linear-gradient(135deg,#F43F5E,#E11D48);border-color:rgba(253,164,175,.5);color:#FFF}
</style>
