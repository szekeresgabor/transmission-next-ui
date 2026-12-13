"use client"

import * as React from "react"
import { Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { ThemeSwitcher } from "@/components/theme-switcher"
import { LanguageSwitcher } from "@/components/language-switcher"
import { useI18n } from "@/lib/i18n-context"
import { useSearch } from "@/lib/search-context"

export function Navbar() {
  const { t } = useI18n()
  const { searchQuery, setSearchQuery } = useSearch()
  const searchInputRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.code === "KeyF" && !document.querySelector('[role="dialog"]')) {
        event.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  return (
    <header className="sticky top-0 z-10 flex min-h-16 shrink-0 items-center gap-1 border-b bg-background px-2 md:gap-4 md:px-6">
      <SidebarTrigger className="size-11 md:-ml-1" />
      <Separator orientation="vertical" className="mx-2 hidden h-8 md:block" />
      <div className="relative mr-auto min-w-0 max-w-[400px] flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={searchInputRef}
          type="search"
          enterKeyHint="search"
          placeholder={t("common.search")}
          aria-label={t("common.search")}
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          className="h-11 w-full rounded-xl border-none bg-muted/30 pl-9 pr-2 md:pr-12"
        />
        <kbd aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border bg-background px-1.5 py-0.5 text-xs text-muted-foreground md:block">
          ⌘ F
        </kbd>
      </div>
      <LanguageSwitcher />
      <ThemeSwitcher />
    </header>
  )
}
