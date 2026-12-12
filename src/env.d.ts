/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AMAP_PUBLIC_KEY?: string
  readonly VITE_AMAP_SERVICE_HOST?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

declare global {
  interface Window {
    _AMapSecurityConfig?: {
      securityJsCode?: string
      serviceHost?: string
    }
    AMap?: any
  }
}

export {}
