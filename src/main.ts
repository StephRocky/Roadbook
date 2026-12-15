import { createApp } from 'vue'
import App from './App.vue'
import './styles/liquid-glass.css'

import { initializeSupport } from './core/appearance'

void initializeSupport().finally(() => createApp(App).mount('#app'))
