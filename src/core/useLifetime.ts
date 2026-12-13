import { onScopeDispose } from 'vue'

// Async form submissions must not write back after the user closes their panel.
export function useLifetime() {
  const controller = new AbortController()
  onScopeDispose(() => controller.abort())
  return controller.signal
}
