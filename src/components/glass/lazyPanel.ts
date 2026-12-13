import { defineAsyncComponent, h, type Component } from 'vue'
import DialogSurface from './DialogSurface.vue'

// The underlying view may already be inert while the chunk is in flight.
export function lazyPanel<T extends Component>(loader: () => Promise<{ default:T }>, close: () => void) {
  const status = (message:string) => () => h(DialogSurface, { onDismiss: close }, () =>
    h('div', { class:'modal-card liquid-glass-elevated' }, [
      h('h3', message),
      h('button', { class:'liquid-btn', onClick:close }, '关闭')
    ]))
  return defineAsyncComponent<T>({
    loader, delay:250, timeout:15_000,
    loadingComponent: status('正在加载…'),
    errorComponent: status('加载失败，请检查网络后刷新页面')
  })
}
