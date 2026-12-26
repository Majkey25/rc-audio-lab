import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/rc-audio-lab/',
  plugins: [solid()],
})
