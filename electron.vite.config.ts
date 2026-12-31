import { resolve } from 'path'
import { copyFileSync, mkdirSync, existsSync } from 'fs'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function copyNativeHelpersPlugin() {
  return {
    name: 'copy-native-helpers',
    closeBundle() {
      const src = resolve(__dirname, 'src/main/native/ctrlc-helper.cjs')
      const outDir = resolve(__dirname, 'out/main')
      if (existsSync(src)) {
        mkdirSync(outDir, { recursive: true })
        copyFileSync(src, resolve(outDir, 'ctrlc-helper.cjs'))
      }
    }
  }
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin(), copyNativeHelpersPlugin()],
    resolve: {
      alias: {
        '@shared': resolve(__dirname, 'src/shared')
      }
    },
    build: {
      rollupOptions: {
        external: ['koffi']
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve(__dirname, 'src/shared')
      }
    }
  },
  renderer: {
    resolve: {
      alias: {
        '@shared': resolve(__dirname, 'src/shared'),
        '@renderer': resolve(__dirname, 'src/renderer/src')
      }
    },
    plugins: [react(), tailwindcss()],
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          dock: resolve(__dirname, 'src/renderer/dock.html'),
          edge: resolve(__dirname, 'src/renderer/edge.html')
        }
      }
    }
  }
})
