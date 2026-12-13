import { rpc } from "@/lib/rpc-client"
import { TorrentStatus, type Torrent } from "@/lib/rpc-types"

export function validDownloadPath(path: string) {
  return path.startsWith("/") && !path.split("/").some(part => part === ".." || part === ".")
    && !Array.from(path).some(char => char.charCodeAt(0) < 32)
}

/** A successful set-location response alone does not confirm the physical move. */
export async function moveGroupData(torrents: Torrent[], destination: string) {
  if (!validDownloadPath(destination)) throw new Error("Invalid destination")
  const failed: Torrent[] = []
  for (const torrent of torrents) {
    if (torrent.downloadDir === destination) continue
    const hash = torrent.hashString
    try {
      const fields = ["hashString", "downloadDir", "status", "error"]
      const [current] = (await rpc.getTorrents(fields, [hash])).torrents
      if (!current || current.hashString !== hash || current.downloadDir !== torrent.downloadDir ||
        current.status === TorrentStatus.CHECK || current.status === TorrentStatus.CHECK_WAIT || current.error === 3) {
        failed.push(torrent)
        continue
      }
      await rpc.setTorrentLocation([hash], destination, true)
      const [updated] = (await rpc.getTorrents(fields, [hash])).torrents
      if (!updated || updated.hashString !== hash || updated.downloadDir !== destination || updated.error === 3) {
        failed.push(torrent)
      }
    } catch {
      failed.push(torrent)
    }
  }
  return failed
}
