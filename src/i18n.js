// PulseNode — лёгкая локализация подписей метрик (RU/EN).
//
// UI не имеет полноценного i18n-фреймворка; здесь только словарь подписей
// карточек метрик и хелпер выбора языка. Язык хранит App (state + localStorage)
// и передаёт вниз готовую строку, поэтому MetricCard остаётся «глупым».

export const LANGS = [
  { id: 'en', label: 'EN' },
  { id: 'ru', label: 'RU' },
]

export const LANG_STORAGE_KEY = 'pulsenode-lang'

// Основные подписи карточек (label).
export const METRIC_LABELS = {
  ttft: { en: 'Token Latency', ru: 'Задержка токена' },
  gpu: { en: 'GPU Load', ru: 'Загрузка GPU' },
  sessions: { en: 'Active Sessions', ru: 'Активные сессии' },
  tps: { en: 'Decode Speed', ru: 'Генерация' },
}

// Подписи-уточнения (sublabel). Технические (TTFT, 2× MI50) не переводим.
export const METRIC_SUBLABELS = {
  ttft: { en: 'TTFT · p50', ru: 'TTFT · p50' },
  gpu: { en: '2× MI50 · avg', ru: '2× MI50 · avg' },
  sessions: { en: 'concurrent inference', ru: 'параллельный инференс' },
  tps: { en: 'tokens per second', ru: 'токенов в секунду' },
}

/** Выбрать строку словаря для языка; фолбэк — EN, затем пустая строка. */
export function t(dict, lang) {
  if (!dict) return ''
  return dict[lang] ?? dict.en ?? ''
}