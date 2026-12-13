"use client"

import * as React from "react"
import en from "@/locales/en.json"
import zh from "@/locales/zh.json"

type Locale = "en" | "zh"
type Translate = (path: string, args?: Record<string, unknown> | string, defaultValue?: string) => string

const I18nContext = React.createContext<{
  locale: Locale
  setLocale: (locale: Locale) => void
  t: Translate
} | null>(null)

function lookup(dictionary: unknown, path: string) {
  let current = dictionary
  for (const key of path.split(".")) {
    if (!current || typeof current !== "object" || !Object.hasOwn(current, key)) return
    current = (current as Record<string, unknown>)[key]
  }
  return typeof current === "string" && current ? current : undefined
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = React.useState<Locale>(() => {
    try {
      return localStorage.getItem("transmission-locale") === "zh" ? "zh" : "en"
    } catch {
      return "en"
    }
  })

  React.useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-Hans" : "en"
  }, [locale])

  const setLocale = (value: Locale) => {
    setLocaleState(value)
    try {
      localStorage.setItem("transmission-locale", value)
    } catch {
      // The selected language still works when storage is disabled.
    }
  }

  const t = React.useCallback<Translate>((path, args, defaultValue) => {
    const text = (locale === "zh" ? lookup(zh, path) : undefined)
      ?? lookup(en, path)
      ?? (typeof args === "string" ? args : defaultValue)
      ?? path
    if (!args || typeof args === "string") return text
    return text.replace(/\{(\w+)\}/g, (placeholder, key) =>
      Object.hasOwn(args, key) ? String(args[key]) : placeholder
    )
  }, [locale])

  return <I18nContext.Provider value={{ locale, setLocale, t }}>{children}</I18nContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n() {
  const context = React.useContext(I18nContext)
  if (!context) throw new Error("useI18n must be used within I18nProvider")
  return context
}
