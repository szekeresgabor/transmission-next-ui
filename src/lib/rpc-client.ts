/**
 * Transmission RPC Client
 * Based on RPC Specification v17 (Transmission 4.0.0)
 */
import type { GroupSnapshot, GroupRequest } from "./group-types"
import type {
  FreeSpaceResponse,
  Session,
  SessionStats,
  TorrentAddArgs,
  TorrentAddResponse,
  TorrentGetResponse,
  TorrentId,
  TorrentSetArgs,
} from "./rpc-types"

export interface RPCRequest<TArguments = undefined> {
  method: keyof RPCMethodArguments
  arguments?: TArguments
  tag?: number
}

export interface RPCResponse<TArguments> {
  result: string
  arguments: TArguments
  tag?: number
}

interface RPCMethodArguments {
  "torrent-get": { fields: string[]; ids?: TorrentId[] }
  "torrent-start-now": { ids: TorrentId[] }
  "queue-move-top": { ids: TorrentId[] }
  "queue-move-up": { ids: TorrentId[] }
  "queue-move-down": { ids: TorrentId[] }
  "queue-move-bottom": { ids: TorrentId[] }
  "session-get": undefined
  "session-set": Partial<Session>
  "session-stats": undefined
  "torrent-start": { ids?: TorrentId[] }
  "torrent-stop": { ids?: TorrentId[] }
  "torrent-remove": { ids: TorrentId[]; "delete-local-data": boolean }
  "torrent-add": TorrentAddArgs
  "torrent-set": { ids: TorrentId[] } & TorrentSetArgs
  "torrent-set-location": { ids: TorrentId[]; location: string; move: boolean }
  "torrent-rename-path": { ids: number[]; path: string; name: string }
  "free-space": { path: string }
  "port-test": undefined
  "torrent-verify": { ids?: TorrentId[] }
  "torrent-reannounce": { ids?: TorrentId[] }
}

interface RPCMethodResponses {
  "torrent-get": TorrentGetResponse
  "torrent-start-now": Record<string, never>
  "queue-move-top": Record<string, never>
  "queue-move-up": Record<string, never>
  "queue-move-down": Record<string, never>
  "queue-move-bottom": Record<string, never>
  "session-get": Session
  "session-set": Record<string, never>
  "session-stats": SessionStats
  "torrent-start": Record<string, never>
  "torrent-stop": Record<string, never>
  "torrent-remove": Record<string, never>
  "torrent-add": TorrentAddResponse
  "torrent-set": Record<string, never>
  "torrent-set-location": Record<string, never>
  "torrent-rename-path": Record<string, never>
  "free-space": FreeSpaceResponse
  "port-test": { "port-is-open": boolean }
  "torrent-verify": Record<string, never>
  "torrent-reannounce": Record<string, never>
}

class TransmissionRPC {
  private baseUrl: string = "/transmission/rpc"
  private sessionId: string | null = null
  private authHeader: string | null = null

  constructor(config?: { baseUrl?: string; username?: string; password?: string }) {
    if (config?.baseUrl) this.baseUrl = config.baseUrl
    if (config?.username && config?.password) {
      this.authHeader = `Basic ${btoa(`${config.username}:${config.password}`)}`
    }
  }

  /**
   * Execute an RPC call with automatic CSRF token handling
   */
  async request<M extends keyof RPCMethodArguments>(
    method: M,
    args?: RPCMethodArguments[M]
  ): Promise<RPCMethodResponses[M]> {
    const body: RPCRequest<RPCMethodArguments[M]> = {
      method,
      arguments: args,
      tag: Math.floor(Math.random() * 100000),
    }

    const data = await this.post<RPCResponse<RPCMethodResponses[M]>>(body)
    if (data.result !== "success") throw new Error(`RPC Error: ${data.result}`)
    return data.arguments
  }

  private async post<T>(body: object): Promise<T> {
    const execute = async (isRetry = false): Promise<T> => {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      }

      if (this.sessionId) {
        headers["X-Transmission-Session-Id"] = this.sessionId
      }

      if (this.authHeader) {
        headers["Authorization"] = this.authHeader
      }

      const response = await fetch(this.baseUrl, {
        method: "POST",
        cache: "no-store",
        headers,
        body: JSON.stringify(body),
      })

      // Handle CSRF Protection (409 Conflict)
      if (response.status === 409) {
        const newSessionId = response.headers.get("X-Transmission-Session-Id")
        if (newSessionId) {
          this.sessionId = newSessionId
          if (!isRetry) {
            return execute(true) // Retry once with the new token
          }
        }
        throw new Error("Failed to acquire Transmission Session ID")
      }

      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status} ${response.statusText}`)
      }

      return response.json()
    }
    return execute()
  }

  private requestId = 0

  private async extension<T>(method: string, params: object): Promise<T | null> {
    const id = ++this.requestId
    const response = await this.post<{
      id: number
      jsonrpc: string
      result?: T
      error?: { code: number; message: string; data?: { error_string?: string } }
    }>({ id, jsonrpc: "2.0", method, params })
    if (response.id !== id || response.jsonrpc !== "2.0") throw new Error("Unexpected RPC response")
    if (response.error?.code === -32601) return null
    if (response.error) throw new Error(response.error.data?.error_string || response.error.message)
    if (!response.result) throw new Error("Missing RPC result")
    return response.result
  }

  async nativeGroups(params: GroupRequest) {
    const result = await this.extension<GroupSnapshot>("macos_groups", params)
    if (result && (typeof result.revision !== "string" || !Array.isArray(result.groups) ||
        !Array.isArray(result.assignments))) throw new Error("Invalid native groups response")
    return result
  }

  // Helper methods for common actions

  async getTorrents(fields: string[], ids?: TorrentId[]) {
    return this.request("torrent-get", { fields, ids })
  }

  async getSession() {
    return this.request("session-get")
  }

  async setSession(args: Partial<Session>) {
    return this.request("session-set", args)
  }

  async getStats() {
    return this.request("session-stats")
  }

  async startTorrents(ids?: TorrentId[]) {
    const args = ids && ids.length > 0 ? { ids } : {}
    return this.request("torrent-start", args)
  }

  async startNow(ids: TorrentId[]) {
    if (!ids.length) throw new Error("No torrents selected")
    return this.request("torrent-start-now", { ids })
  }

  async moveQueue(ids: TorrentId[], direction: "top" | "up" | "down" | "bottom") {
    if (!ids.length) throw new Error("No torrents selected")
    return this.request(`queue-move-${direction}`, { ids })
  }

  async stopTorrents(ids?: TorrentId[]) {
    const args = ids && ids.length > 0 ? { ids } : {}
    return this.request("torrent-stop", args)
  }

  async removeTorrents(ids: TorrentId[], deleteData = false) {
    return this.request("torrent-remove", { ids, "delete-local-data": deleteData })
  }

  async addTorrent(args: TorrentAddArgs): Promise<TorrentAddResponse> {
    if (!args.macGroup) return this.request("torrent-add", args)
    // Never retry a grouped add as a plain add, even on a stock server.
    type Added = { id: number; name: string; hash_string: string }
    const result = await this.extension<{ torrent_added?: Added; torrent_duplicate?: Added }>(
      "macos_torrent_add", {
        ...args.macGroup, filename: args.filename, metainfo: args.metainfo,
        download_dir: args["download-dir"], paused: args.paused ?? false,
        files_wanted: args["files-wanted"], files_unwanted: args["files-unwanted"],
      })
    const torrent = result?.torrent_added ?? result?.torrent_duplicate
    if (!torrent) throw new Error("Native group add unavailable")
    const added = { id: torrent.id, name: torrent.name, hashString: torrent.hash_string }
    return result?.torrent_added ? { "torrent-added": added } : { "torrent-duplicate": added }
  }

  async setTorrent(ids: TorrentId[], args: TorrentSetArgs) {
    return this.request("torrent-set", { ids, ...args })
  }

  async setTorrentLocation(ids: TorrentId[], location: string, move: boolean = true) {
    return this.request("torrent-set-location", { ids, location, move })
  }

  async renameTorrentPath(id: number, path: string, name: string) {
    return this.request("torrent-rename-path", { ids: [id], path, name })
  }

  async freeSpace(path: string) {
    return this.request("free-space", { path })
  }
  
  async portTest() {
    return this.request("port-test")
  }

  async verifyTorrents(ids?: TorrentId[]) {
    const args = ids && ids.length > 0 ? { ids } : {}
    return this.request("torrent-verify", args)
  }

  async reannounceTorrents(ids?: TorrentId[]) {
    const args = ids && ids.length > 0 ? { ids } : {}
    return this.request("torrent-reannounce", args)
  }
}

export const rpc = new TransmissionRPC()
