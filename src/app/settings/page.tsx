import { useState, useEffect, useCallback } from "react"
import {
  Shield,
  HardDrive,
  Folder,
  Network,
  Lock,
  Terminal,
  RefreshCw,
  Zap,
  Activity,
  CheckCircle2,
  XCircle,
  Monitor
} from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { NativeGroupSettings } from "@/components/native-group-settings"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

import { useI18n } from "@/lib/i18n-context"
import { APP_CONFIG } from "@/lib/config"
import { rpc } from "@/lib/rpc-client"
import { type Session } from "@/lib/rpc-types"
import { useAppSettings } from "@/lib/app-settings-context"

function Toggle({ label, checked, onChange }: { label: string, checked: boolean, onChange?: (active: boolean) => void }) {
  const indicator = (
    <span className={cn("relative block h-6 w-11 rounded-full transition-colors", checked ? "bg-primary" : "bg-muted")}>
      <span className={cn("absolute top-1 size-4 rounded-full bg-white shadow-sm", checked ? "right-1" : "left-1")} />
    </span>
  )
  if (!onChange) return indicator
  return (
    <button type="button" className="flex size-11 shrink-0 items-center rounded-lg" role="switch"
      aria-label={label} aria-checked={checked} onClick={() => onChange(!checked)}>
      {indicator}
    </button>
  )
}

function timeString(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60].map(part => String(part).padStart(2, "0")).join(":")
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("general")
  const { t } = useI18n()
  const { refreshInterval, setRefreshInterval, autoRefresh, setAutoRefresh } = useAppSettings()
  const [session, setSession] = useState<Session | null>(null)
  const [pendingChanges, setPendingChanges] = useState<Partial<Session>>({})
  const [pendingRefreshInterval, setPendingRefreshInterval] = useState<number | null>(null)
  const [pendingAutoRefresh, setPendingAutoRefresh] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testingPort, setTestingPort] = useState(false)

  const fetchSession = useCallback(async () => {
    try {
      const data = await rpc.getSession()
      setSession(data)
    } catch {
      setSession(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchSession()
  }, [fetchSession])

  const handleChange = (key: keyof Session, value: Session[keyof Session]) => {
    setPendingChanges(prev => ({ ...prev, [key]: value }))
  }

  const applyChanges = async () => {
    if (Object.keys(pendingChanges).length === 0 && pendingRefreshInterval === null && pendingAutoRefresh === null) return
    setSaving(true)
    try {
      // Save local app settings
      if (pendingRefreshInterval !== null) {
        setRefreshInterval(pendingRefreshInterval)
        setPendingRefreshInterval(null)
      }
      if (pendingAutoRefresh !== null) {
        setAutoRefresh(pendingAutoRefresh)
        setPendingAutoRefresh(null)
      }

      // Save remote session settings
      if (Object.keys(pendingChanges).length > 0) {
        await rpc.setSession(pendingChanges)
        setPendingChanges({})
        await fetchSession()
      }
      
      toast.success(t('settings.actions.apply_success', 'Success'), {
        description: t('settings.actions.apply_desc', 'Settings updated successfully!'),
      })
    } catch {
      toast.error(t('settings.actions.apply_failed', 'Error'), {
        description: t('settings.actions.apply_error_desc', 'Failed to apply changes to the daemon.'),
      })
    } finally {
      setSaving(false)
    }
  }

  const discardChanges = () => {
    setPendingChanges({})
    setPendingRefreshInterval(null)
    setPendingAutoRefresh(null)
  }

  const handlePortTest = async () => {
    setTestingPort(true)
    try {
      const data = await rpc.portTest()
      if (data["port-is-open"]) {
        toast.success(t('settings.network.port_open', 'Port is open'), {
          icon: <CheckCircle2 className="h-4 w-4 text-green-500" />
        })
      } else {
        toast.error(t('settings.network.port_closed', 'Port is closed'), {
          icon: <XCircle className="h-4 w-4 text-destructive" />
        })
      }
    } catch {
      toast.error(t('settings.network.port_test_error', 'Port test failed'))
    } finally {
      setTestingPort(false)
    }
  }

  const getValue = <K extends keyof Session>(key: K): Session[K] | undefined => {
    if (key in pendingChanges) return pendingChanges[key]
    return session?.[key]
  }

  const getRefreshInterval = () => {
    return pendingRefreshInterval !== null ? pendingRefreshInterval : refreshInterval
  }

  const getAutoRefresh = () => {
    return pendingAutoRefresh !== null ? pendingAutoRefresh : autoRefresh
  }

  const tabs = [
    { id: "general", label: t('settings.tabs.speed'), icon: Zap },
    { id: "groups", label: t('groups.title', 'Groups'), icon: Folder },
    { id: "transfers", label: t('settings.tabs.transfers'), icon: HardDrive },
    { id: "network", label: t('settings.tabs.network'), icon: Network },
    { id: "peers", label: t('settings.tabs.peers'), icon: Shield },
    { id: "page", label: t('settings.tabs.page'), icon: Monitor },
    { id: "remote", label: t('settings.tabs.remote'), icon: Terminal },
  ]

  const toggle = (field: keyof Session, label: string) => (
    <Toggle checked={!!getValue(field)} label={label} onChange={active => handleChange(field, active)} />
  )
  const hasChanges = Object.keys(pendingChanges).length > 0 || pendingRefreshInterval !== null || pendingAutoRefresh !== null
  const scheduleEnabled = getValue("alt-speed-time-enabled")
  const scheduleDays = getValue("alt-speed-time-day")
  const scheduleBegin = getValue("alt-speed-time-begin")
  const scheduleEnd = getValue("alt-speed-time-end")
  const ratio = getValue("seedRatioLimit")
  const idle = getValue("idle-seeding-limit")
  const invalidRatio = ratio !== undefined && ("seedRatioLimit" in pendingChanges || pendingChanges.seedRatioLimited)
    && (!Number.isFinite(ratio) || ratio < 0)
  const invalidIdle = idle !== undefined && ("idle-seeding-limit" in pendingChanges || pendingChanges["idle-seeding-limit-enabled"])
    && (!Number.isInteger(idle) || idle < 1 || idle > 65535)
  const invalidSchedule = scheduleEnabled && scheduleDays === 0
    && ("alt-speed-time-day" in pendingChanges || pendingChanges["alt-speed-time-enabled"])
  const scheduleFields = [
    { key: "alt-speed-time-begin", value: scheduleBegin, label: t("settings.speed.from", "From") },
    { key: "alt-speed-time-end", value: scheduleEnd, label: t("settings.speed.until", "Until") },
  ] as const
  // Transmission uses one bit per day, starting with Sunday.
  const days = [
    t("settings.speed.sun", "Sun"), t("settings.speed.mon", "Mon"), t("settings.speed.tue", "Tue"),
    t("settings.speed.wed", "Wed"), t("settings.speed.thu", "Thu"), t("settings.speed.fri", "Fri"),
    t("settings.speed.sat", "Sat"),
  ]

  if (loading && !session) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="h-12 w-12 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
          <p className="text-muted-foreground font-medium">{t("settings.loading", "Loading session settings…")}</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2 duration-500 ease-out max-w-[1300px] mx-auto pb-32">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl md:text-3xl font-medium tracking-tight">{t('settings.title')}</h1>
          <p className="text-sm text-muted-foreground italic">{t('settings.desc')}</p>
        </div>

        <div className="flex flex-col gap-5 lg:flex-row lg:gap-8">
          {/* Sidebar Tabs */}
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:flex lg:w-[210px] lg:shrink-0 lg:flex-col">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                aria-pressed={activeTab === tab.id}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-xl p-2 text-left text-xs font-medium lg:gap-3 lg:px-4 lg:text-sm",
                  activeTab === tab.id 
                    ? "bg-primary text-primary-foreground shadow-lg shadow-primary/25 scale-[1.02]" 
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </div>

          {/* Content Area */}
          <fieldset disabled={saving} className="min-w-0 flex-1 space-y-6 lg:space-y-8 animate-in slide-in-from-right-4 duration-500">
            {activeTab === "groups" && <NativeGroupSettings />}
            {!session && activeTab !== "groups" && activeTab !== "page" && (
              <div role="alert" className="space-y-3">
                <p>{t("settings.loadError", "Could not load Transmission settings.")}</p>
                <Button className="h-11" onClick={fetchSession}>{t("settings.retry", "Try again")}</Button>
              </div>
            )}
            
            {session && activeTab === "general" && (
              <div className="space-y-6">
                <Card className="border-none shadow-xl bg-card/60 backdrop-blur-md overflow-hidden">
                  <CardHeader className="p-5 pb-4">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <CardTitle className="text-lg md:text-xl font-medium tracking-tight">{t('settings.speed.title')}</CardTitle>
                        <CardDescription className="text-xs md:text-sm text-muted-foreground/70 italic">{t('settings.speed.desc')}</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-5 pt-0 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <label className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground/70">{t('settings.speed.download')}</label>
                          {toggle("speed-limit-down-enabled", t("settings.speed.download"))}
                        </div>
                        <Input 
                          type="number" 
                          aria-label={t("settings.speed.download")}
                          value={getValue("speed-limit-down")}
                          onChange={(e) => handleChange("speed-limit-down", parseInt(e.target.value) || 0)}
                          className="h-11 md:h-12 rounded-xl bg-muted/40 border-none text-numeric" 
                        />
                      </div>
                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <label className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground/70">{t('settings.speed.upload')}</label>
                          {toggle("speed-limit-up-enabled", t("settings.speed.upload"))}
                        </div>
                        <Input 
                          type="number" 
                          aria-label={t("settings.speed.upload")}
                          value={getValue("speed-limit-up")}
                          onChange={(e) => handleChange("speed-limit-up", parseInt(e.target.value) || 0)}
                          className="h-11 md:h-12 rounded-xl bg-muted/40 border-none text-numeric" 
                        />
                      </div>
                    </div>

                    <Separator className="bg-muted/30" />

                    <div className="space-y-6">
                      <div className="flex items-start justify-between gap-4">
                         <div className="flex items-center gap-3">
                            <div className="h-10 w-10 shrink-0 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500">
                               <Zap className="h-5 w-5" />
                            </div>
                            <div>
                              <p className="text-sm md:text-base font-medium tracking-tight">{t('settings.speed.alt_title')}</p>
                              <p className="text-[11px] md:text-xs text-muted-foreground/70">{t('settings.speed.alt_desc')}</p>
                            </div>
                         </div>
                         {toggle("alt-speed-enabled", t("settings.speed.alt_title"))}
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
                        <div className="space-y-2">
                          <label className="text-[11px] font-semibold text-muted-foreground/70 uppercase tracking-tighter">{t('settings.speed.alt_download')}</label>
                          <Input 
                            type="number" 
                            aria-label={t("settings.speed.alt_download")}
                            value={getValue("alt-speed-down")}
                            onChange={(e) => handleChange("alt-speed-down", parseInt(e.target.value) || 0)}
                            className="h-11 md:h-12 rounded-xl bg-muted/40 border-none text-numeric" 
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[11px] font-semibold text-muted-foreground/70 uppercase tracking-tighter">{t('settings.speed.alt_upload')}</label>
                          <Input 
                            type="number" 
                            aria-label={t("settings.speed.alt_upload")}
                            value={getValue("alt-speed-up")}
                            onChange={(e) => handleChange("alt-speed-up", parseInt(e.target.value) || 0)}
                            className="h-11 md:h-12 rounded-xl bg-muted/40 border-none text-numeric" 
                          />
                        </div>
                      </div>
                      {scheduleEnabled !== undefined && scheduleBegin !== undefined && scheduleEnd !== undefined && scheduleDays !== undefined && (
                        <div className="space-y-3 border-t pt-4">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="font-medium">{t("settings.speed.schedule", "Schedule alternative limits")}</p>
                              <p className="text-xs text-muted-foreground">{t("settings.speed.scheduleHint", "Times use the clock on the Mac running Transmission.")}</p>
                            </div>
                            {toggle("alt-speed-time-enabled", t("settings.speed.schedule", "Schedule alternative limits"))}
                          </div>
                          {scheduleEnabled && (
                            <>
                              <div className="grid grid-cols-2 gap-3">
                                {scheduleFields.map(({ key, value, label }) => (
                                  <label key={key} className="grid min-w-0 gap-1">
                                    {label}
                                    <Input
                                      type="time" className="h-11" value={timeString(value ?? 0)}
                                      onChange={event => {
                                        if (!event.target.value) return
                                        const [hour, minute] = event.target.value.split(":").map(Number)
                                        handleChange(key, hour * 60 + minute)
                                      }}
                                    />
                                  </label>
                                ))}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {days.map((day, index) => {
                                  const mask = 1 << index
                                  const selected = !!(scheduleDays & mask)
                                  return (
                                    <Button
                                      key={day} variant={selected ? "default" : "outline"} className="h-11 min-w-11 flex-1"
                                      aria-pressed={selected} onClick={() => handleChange("alt-speed-time-day", scheduleDays ^ mask)}
                                    >
                                      {day}
                                    </Button>
                                  )
                                })}
                              </div>
                              {invalidSchedule && <p role="alert" className="text-destructive">{t("settings.speed.selectDay", "Choose at least one day.")}</p>}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {session && activeTab === "transfers" && (
              <div className="space-y-6">
                 <Card className="border-none shadow-xl bg-card/60 backdrop-blur-md overflow-hidden">
                  <CardHeader className="p-5 pb-4">
                    <CardTitle className="text-lg md:text-xl font-medium flex items-center gap-2">
                      <HardDrive className="h-5 w-5 text-primary" /> {t('settings.transfers.title')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 pt-0 space-y-8">
                     <div className="grid gap-6">
                        <div className="space-y-2">
                          <label className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground/70 italic">{t('settings.transfers.default_location')}</label>
                          <Input 
                            aria-label={t("settings.transfers.default_location")}
                            value={getValue("download-dir")}
                            onChange={(e) => handleChange("download-dir", e.target.value)}
                            className="h-11 md:h-12 rounded-xl bg-muted/40 border-none font-mono text-xs font-bold" 
                          />
                        </div>
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-4">
                             <div>
                                <p className="text-sm md:text-base font-medium tracking-normal">{t('settings.transfers.incomplete_dir')}</p>
                                <p className="text-[11px] text-muted-foreground/70 italic">{t('settings.transfers.incomplete_dir_desc')}</p>
                             </div>
                             {toggle("incomplete-dir-enabled", t("settings.transfers.incomplete_dir"))}
                          </div>
                          <Input 
                            aria-label={t("settings.transfers.incomplete_dir")}
                            value={getValue("incomplete-dir")}
                            onChange={(e) => handleChange("incomplete-dir", e.target.value)}
                            className={cn("h-11 md:h-12 rounded-xl bg-muted/40 border-none font-mono text-xs font-bold transition-opacity", !getValue("incomplete-dir-enabled") && "opacity-50")} 
                          />
                        </div>
                     </div>

                     <Separator className="bg-muted/30" />

                     <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
                        <div className="space-y-3">
                          <div className="flex justify-between items-center">
                             <label className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground/70">{t('settings.transfers.download_queue')}</label>
                             {toggle("download-queue-enabled", t("settings.transfers.download_queue"))}
                          </div>
                          <Input 
                            type="number" 
                            aria-label={t("settings.transfers.download_queue")}
                            value={getValue("download-queue-size")}
                            onChange={(e) => handleChange("download-queue-size", parseInt(e.target.value) || 0)}
                            className="h-11 md:h-12 rounded-xl bg-muted/40 border-none text-numeric" 
                          />
                        </div>
                        <div className="space-y-3">
                          <div className="flex justify-between items-center">
                             <label className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground/70">{t('settings.transfers.seed_queue')}</label>
                             {toggle("seed-queue-enabled", t("settings.transfers.seed_queue"))}
                          </div>
                          <Input 
                            type="number" 
                            aria-label={t("settings.transfers.seed_queue")}
                            value={getValue("seed-queue-size")}
                            onChange={(e) => handleChange("seed-queue-size", parseInt(e.target.value) || 0)}
                            className="h-11 md:h-12 rounded-xl bg-muted/40 border-none text-numeric" 
                          />
                        </div>
                     </div>

                     <Separator className="bg-muted/30" />

                     <div className="space-y-6">
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-bold">{t('settings.transfers.append_part')}</p>
                            <p className="text-[11px] text-muted-foreground/60">{t('settings.transfers.append_part_desc')}</p>
                          </div>
                          {toggle("rename-partial-files", t("settings.transfers.append_part"))}
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-bold">{t('settings.transfers.start_added')}</p>
                            <p className="text-[11px] text-muted-foreground/60">{t('settings.transfers.start_added_desc')}</p>
                          </div>
                          {toggle("start-added-torrents", t("settings.transfers.start_added"))}
                        </div>
                     </div>
                     {(ratio !== undefined || idle !== undefined) && (
                       <div className="grid gap-6 border-t pt-5 md:grid-cols-2">
                         {ratio !== undefined && getValue("seedRatioLimited") !== undefined && (
                           <div className="space-y-2">
                             <div className="flex items-center justify-between gap-2">
                               <label htmlFor="seed-ratio" className="font-medium">{t("settings.transfers.ratio", "Stop seeding at ratio")}</label>
                               {toggle("seedRatioLimited", t("settings.transfers.ratio", "Stop seeding at ratio"))}
                             </div>
                             <Input
                               id="seed-ratio" type="number" className="h-11" inputMode="decimal" min={0} step="any"
                               value={Number.isNaN(ratio) ? "" : ratio} aria-invalid={invalidRatio}
                               onChange={event => handleChange("seedRatioLimit", event.target.valueAsNumber)}
                             />
                             {invalidRatio && <p role="alert" className="text-destructive">{t("settings.transfers.invalidRatio", "Enter a ratio of zero or more.")}</p>}
                           </div>
                         )}
                         {idle !== undefined && getValue("idle-seeding-limit-enabled") !== undefined && (
                           <div className="space-y-2">
                             <div className="flex items-center justify-between gap-2">
                               <label htmlFor="seed-idle" className="font-medium">{t("settings.transfers.idle", "Stop when idle for (minutes)")}</label>
                               {toggle("idle-seeding-limit-enabled", t("settings.transfers.idle", "Stop when idle for (minutes)"))}
                             </div>
                             <Input
                               id="seed-idle" type="number" className="h-11" inputMode="numeric" min={1} max={65535}
                               value={Number.isNaN(idle) ? "" : idle} aria-invalid={invalidIdle}
                               onChange={event => handleChange("idle-seeding-limit", event.target.valueAsNumber)}
                             />
                             {invalidIdle && <p role="alert" className="text-destructive">{t("settings.transfers.invalidIdle", "Enter whole minutes from 1 to 65535.")}</p>}
                           </div>
                         )}
                       </div>
                     )}
                  </CardContent>
                </Card>
              </div>
            )}

            {session && activeTab === "network" && (
              <div className="space-y-6">
                 <Card className="border-none shadow-xl bg-card/60 backdrop-blur-md overflow-hidden">
                  <CardHeader className="p-5 pb-4">
                    <CardTitle className="text-lg md:text-xl font-medium">{t('settings.network.title')}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 pt-0 space-y-8">
                      <div className="flex flex-col md:flex-row gap-6 md:gap-8 md:items-end">
                        <div className="space-y-2 flex-1">
                          <label className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground/70">{t('settings.network.listening_port')}</label>
                          <Input 
                            type="number" 
                            aria-label={t("settings.network.listening_port")}
                            value={getValue("peer-port")}
                            onChange={(e) => handleChange("peer-port", parseInt(e.target.value) || 0)}
                            className="h-11 md:h-12 rounded-xl bg-muted/40 border-none text-numeric" 
                          />
                        </div>
                        <div className="space-y-2 flex-grow">
                          <div className="flex items-center justify-between mb-2">
                             <span className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground/70">{t('settings.network.randomize')}</span>
                             {toggle("peer-port-random-on-start", t("settings.network.randomize"))}
                          </div>
                          <Button 
                             variant="outline" 
                             onClick={handlePortTest} 
                             disabled={testingPort}
                             className="w-full h-11 md:h-12 rounded-xl text-xs font-bold border-primary/20 hover:bg-primary/10 transition-all gap-2"
                          >
                             {testingPort ? (
                               <RefreshCw className="h-4 w-4 animate-spin" />
                             ) : (
                               <Activity className="h-4 w-4" />
                             )}
                             {testingPort ? t('settings.network.testing') : t('settings.network.test_port')}
                          </Button>
                        </div>
                      </div>

                      <Separator className="bg-muted/30" />

                      <div className="space-y-6">
                          <div className="flex items-start justify-between gap-4">
                             <div>
                                <p className="text-sm md:text-base font-medium tracking-tight leading-snug">{t('settings.network.upnp')}</p>
                                <p className="text-[11px] text-muted-foreground/70">{t('settings.network.upnp_desc')}</p>
                             </div>
                             {toggle("port-forwarding-enabled", t("settings.network.upnp"))}
                          </div>
                          <div className="flex items-start justify-between gap-4">
                             <div>
                                <p className="text-sm md:text-base font-medium tracking-tight leading-snug">{t('settings.network.utp')}</p>
                                <p className="text-[11px] text-muted-foreground/70 italic">{t('settings.network.utp_desc')}</p>
                             </div>
                             {toggle("utp-enabled", t("settings.network.utp"))}
                          </div>
                      </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {session && activeTab === "peers" && (
              <div className="space-y-6">
                 <Card className="border-none shadow-xl bg-card/60 backdrop-blur-md overflow-hidden">
                  <CardHeader className="p-5 pb-4">
                    <CardTitle className="text-lg md:text-xl font-medium">{t('settings.peers.title')}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 pt-0 space-y-8">
                     <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div className="p-4 bg-muted/20 rounded-2xl border border-muted/30 flex flex-col items-center gap-3 text-center transition-all hover:bg-muted/30">
                           <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-black">DHT</div>
                           <p className="text-[11px] font-bold text-muted-foreground tracking-tight">{t('settings.peers.dht')}</p>
                           {toggle("dht-enabled", t("settings.peers.dht"))}
                        </div>
                        <div className="p-4 bg-muted/20 rounded-2xl border border-muted/30 flex flex-col items-center gap-3 text-center transition-all hover:bg-muted/30">
                           <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-black">PEX</div>
                           <p className="text-[11px] font-bold text-muted-foreground tracking-tight">{t('settings.peers.pex')}</p>
                           {toggle("pex-enabled", t("settings.peers.pex"))}
                        </div>
                        <div className="p-4 bg-muted/20 rounded-2xl border border-muted/30 flex flex-col items-center gap-3 text-center transition-all hover:bg-muted/30">
                           <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-black">LPD</div>
                           <p className="text-[11px] font-bold text-muted-foreground tracking-tight">{t('settings.peers.lpd')}</p>
                           {toggle("lpd-enabled", t("settings.peers.lpd"))}
                        </div>
                     </div>

                     <Separator className="bg-muted/30" />

                     <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                          <p className="text-sm md:text-base font-medium tracking-tight leading-snug">{t('settings.peers.encryption')}</p>
                          <div className="flex p-1 bg-muted/40 rounded-xl gap-1 overflow-x-auto no-scrollbar">
                             <button 
                               onClick={() => handleChange("encryption", "required")}
                               className={cn("px-4 py-1.5 text-[10px] md:text-xs font-bold whitespace-nowrap rounded-lg shadow-sm transition-all", getValue("encryption") === "required" ? "bg-background text-primary" : "text-muted-foreground")}
                             >
                               {t('settings.peers.required')}
                             </button>
                             <button 
                               onClick={() => handleChange("encryption", "preferred")}
                               className={cn("px-4 py-1.5 text-[10px] md:text-xs font-bold whitespace-nowrap rounded-lg shadow-sm transition-all", getValue("encryption") === "preferred" ? "bg-background text-primary" : "text-muted-foreground")}
                             >
                                {t('settings.peers.preferred')}
                             </button>
                             <button 
                               onClick={() => handleChange("encryption", "tolerated")}
                               className={cn("px-4 py-1.5 text-[10px] md:text-xs font-bold whitespace-nowrap rounded-lg shadow-sm transition-all", getValue("encryption") === "tolerated" ? "bg-background text-primary" : "text-muted-foreground")}
                             >
                                {t('settings.peers.tolerated')}
                             </button>
                          </div>
                        </div>
                     </div>
                  </CardContent>
                </Card>

                <Card className="border-none shadow-xl bg-card/60 backdrop-blur-md overflow-hidden">
                  <CardHeader className="p-5 pb-4">
                    <CardTitle className="text-lg md:text-xl font-medium flex items-center gap-2">
                      <Lock className="h-5 w-5 text-destructive" /> {t('settings.peers.blocklist')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 pt-0 space-y-4">
                     <div className="flex items-start justify-between gap-4">
                       <div>
                         <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground/70 mb-1">{t('settings.peers.blocklist_url')}</p>
                         <p className="text-[11px] text-muted-foreground/60">{t('settings.peers.blocklist_desc')}</p>
                       </div>
                       {toggle("blocklist-enabled", t("settings.peers.blocklist"))}
                     </div>
                     <Input 
                        aria-label={t("settings.peers.blocklist_url")}
                        value={getValue("blocklist-url")}
                        onChange={(e) => handleChange("blocklist-url", e.target.value)}
                        placeholder="http://example.com/blocklist.gz" 
                        className="h-11 md:h-12 rounded-xl bg-muted/40 border-none font-mono text-xs font-bold" 
                     />
                  </CardContent>
                </Card>
              </div>
            )}

            {activeTab === "page" && (
              <div className="space-y-6">
                <Card className="border-none shadow-xl bg-card/60 backdrop-blur-md overflow-hidden">
                  <CardHeader className="p-5 pb-4">
                    <CardTitle className="text-lg md:text-xl font-medium flex items-center gap-2">
                       <Monitor className="h-5 w-5 text-primary" /> {t('settings.page.title')}
                    </CardTitle>
                    <CardDescription className="text-xs md:text-sm text-muted-foreground/70 italic">
                      {t('settings.page.desc')}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-5 pt-0 space-y-8">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                       <button 
                         onClick={() => setPendingAutoRefresh(!getAutoRefresh())}
                         aria-pressed={getAutoRefresh()}
                         className={cn(
                           "p-5 rounded-2xl border transition-all text-left flex flex-col gap-3 group relative overflow-hidden",
                           getAutoRefresh() 
                             ? "bg-primary/10 border-primary shadow-sm" 
                             : "bg-muted/30 border-transparent hover:bg-muted/50"
                         )}
                       >
                         <div className="flex items-center justify-between w-full">
                           <div className={cn(
                             "h-10 w-10 rounded-xl flex items-center justify-center transition-colors",
                             getAutoRefresh() ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                           )}>
                             <RefreshCw className={cn("h-5 w-5", getAutoRefresh() && "animate-spin-slow")} />
                           </div>
                           <Toggle checked={getAutoRefresh()} label={t('settings.page.auto_refresh')} />
                         </div>
                         <div>
                           <p className="text-sm font-bold tracking-tight">{t('settings.page.auto_refresh')}</p>
                           <p className="text-[10px] text-muted-foreground/60 italic leading-relaxed mt-1">
                             {t('settings.page.auto_refresh_desc')}
                           </p>
                         </div>
                       </button>

                       <div className={cn(
                         "p-5 rounded-2xl border transition-all flex flex-col gap-4",
                         !getAutoRefresh() ? "opacity-40 grayscale pointer-events-none bg-muted/10 border-transparent" : "bg-muted/30 border-transparent"
                       )}>
                         <div className="flex items-center gap-2 text-muted-foreground">
                           <Zap className="h-4 w-4" />
                           <p className="text-[10px] font-black uppercase tracking-widest">{t('settings.page.refresh_title')}</p>
                         </div>
                         <div className="flex items-center gap-3">
                           <Input 
                             type="number" 
                             min={0.5}
                             step={0.5}
                             disabled={!getAutoRefresh()}
                             aria-label={t("settings.page.refresh_title")}
                             value={getRefreshInterval() / 1000}
                             onChange={(e) => setPendingRefreshInterval(Math.round(parseFloat(e.target.value) * 1000) || 0)}
                             className="h-11 rounded-xl bg-background/50 border-none text-numeric flex-1 font-bold text-lg" 
                           />
                           <div className="bg-background/50 h-11 px-4 rounded-xl flex items-center justify-center font-bold text-xs text-muted-foreground uppercase">
                             {t('settings.page.refresh_unit')}
                           </div>
                         </div>
                         <p className="text-[10px] text-muted-foreground/60 italic leading-snug">
                           {t('settings.page.refresh_desc')}
                         </p>
                       </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {session && activeTab === "remote" && (
              <div className="space-y-6">
                 <Card className="border-none shadow-xl bg-card/60 backdrop-blur-md overflow-hidden">
                  <CardHeader className="p-5 pb-4">
                    <CardTitle className="text-lg md:text-xl font-medium tracking-tight">{t('settings.remote.title')}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 pt-0 space-y-8">
                      <div className="space-y-4 p-5 md:p-6 bg-primary/5 rounded-3xl border border-primary/10">
                         <div className="flex justify-between items-center text-xs md:text-sm">
                            <span className="font-semibold text-muted-foreground tracking-tight">{t('settings.remote.client_version')}</span>
                            <span className="text-numeric font-bold">v{APP_CONFIG.version}</span>
                         </div>
                         <div className="flex justify-between items-center text-xs md:text-sm">
                            <span className="font-semibold text-muted-foreground tracking-tight">{t('settings.remote.rpc_version')}</span>
                            <span className="text-numeric font-bold">{session?.["rpc-version"]} ({session?.["rpc-version-semver"]})</span>
                         </div>
                         <div className="flex justify-between items-center text-xs md:text-sm">
                            <span className="font-semibold text-muted-foreground tracking-tight">{t('settings.remote.server_software')}</span>
                            <span className="font-bold tracking-tight">Transmission {session?.version}</span>
                         </div>
                      </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </fieldset>
        </div>
      </div>
      
      {/* Floating Action Buttons */}
      {hasChanges && activeTab !== "groups" && (
      <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-3 md:right-12 z-40 p-1.5 md:p-2 bg-background/80 backdrop-blur-2xl border border-muted/30 rounded-2xl shadow-2xl animate-in slide-in-from-bottom-8 ring-1 ring-black/5 dark:ring-white/10 w-[calc(100%-1.5rem)] md:w-auto">
         <div className="flex items-center gap-2">
            <Button 
              disabled={saving}
              onClick={discardChanges}
              variant="ghost" 
              className="flex-1 md:flex-none rounded-xl text-xs font-bold h-11 px-2 md:px-6 hover:bg-muted/50 transition-colors"
            >
              {t('settings.actions.discard')}
            </Button>
            <Button 
              disabled={saving || getRefreshInterval() < 500 || invalidRatio || invalidIdle || invalidSchedule}
              onClick={applyChanges}
              className="flex-[2] md:flex-none rounded-xl text-xs font-bold h-11 px-2 md:px-8 shadow-lg shadow-primary/20 bg-primary text-primary-foreground"
            >
              {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : t('settings.actions.apply')}
            </Button>
         </div>
      </div>
      )}
    </>
  )
}
