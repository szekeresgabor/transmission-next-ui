import { renderHook } from "@testing-library/react"
import { expect, it } from "vitest"
import { I18nProvider, useI18n } from "./i18n-context"

it("defaults to English and falls back to English for new native features", () => {
  localStorage.clear()
  const english = renderHook(useI18n, { wrapper: I18nProvider })
  expect(english.result.current.locale).toBe("en")
  expect(english.result.current.t("common.add_torrent")).toBe("Add Torrent")
  english.unmount()
  localStorage.setItem("transmission-locale", "zh")
  const alternate = renderHook(useI18n, { wrapper: I18nProvider })
  expect(alternate.result.current.locale).toBe("zh")
  expect(alternate.result.current.t("groups.title")).toBe("Groups")
})
