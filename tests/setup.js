// jsdom-обвязка для vitest: cleanup между тестами + полифилл matchMedia
// (его нет в jsdom, а motion/react и компоненты его спрашивают).
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return false
    },
  })
}

afterEach(cleanup)