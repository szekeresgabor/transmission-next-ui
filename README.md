# Transmission Next UI for macOS

This personal fork of [hisproc/transmission-next-ui](https://github.com/hisproc/transmission-next-ui) provides a touch-friendly web interface for Transmission on a Mac. The Mac serves the static frontend and runs the transfers. Safari can manage the same groups you see on the Mac when you use the [companion Transmission fork](https://github.com/szekeresgabor/transmission/tree/codex/native-macos-groups).

**Build status** — The local 4.1.5 Mac build was installed and checked with real transfers. Its default remote interface is Next UI. See the [verification report and RPC matrix](docs/verification.md) for coverage and remaining device tests.

<p>
  <img src="docs/screenshots/list.png" width="30%" alt="Mobile list with group filters and transfer speeds">
  <img src="docs/screenshots/add-group.png" width="30%" alt="Selecting Nature and its download folder">
  <img src="docs/screenshots/groups-dark.png" width="30%" alt="Native groups in dark mode">
</p>

These screenshots use simulated transfers in WebKit. See also the [rule editor](docs/screenshots/rule-dark.png) and [transfer details](docs/screenshots/detail-dark.png).

## What you can do

- Add torrent files, magnets and HTTP(S) torrent links. Review the destination, file selection and start option before adding.
- Search, filter by group, tracker, directory or label, group the list, and select multiple transfers. Use cards on a phone or configurable columns on a larger screen.
- Start, pause, verify, reannounce, move in the queue, relocate and remove transfers. Deleting downloaded data requires a separate choice.
- Inspect peers, trackers, files, progress and statistics. Edit file selection, priority, names, labels and speed or seeding limits.
- Edit global limits and schedules. Switch between light, dark and system themes. English is the default and fallback language.

## Choose a Mac client

| Client | Expected behavior |
| --- | --- |
| Standard Transmission 4.0.x | Standard operations using the legacy RPC interface. No native Groups controls. |
| Standard Transmission 4.1.x | Standard operations. The UI probes for the optional extension and hides group actions if unavailable. |
| [Mac fork based on 4.1.5](https://github.com/szekeresgabor/transmission/tree/codex/native-macos-groups) | Adds the native Groups RPC methods and bundles Next UI. Verified on Apple Silicon. |

The web installer accepts 4.0.x and 4.1.x. Other versions are outside the tested scope. The native source targets macOS 12 or later. This local build was verified on Apple Silicon. Intel hardware has not been tested.

## Install the Mac app with Next UI built in

The companion fork builds the main executable and libtransmission using Apple Command Line Tools, CMake and Ninja. It reuses compiled Mac interface resources and helper components from a signed Transmission 4.1.5 (14718.1.599) app or a matching previous local build. Full Xcode is required for changing those resources. The current web checkout must include the native group features. Have Node.js and pnpm installed as described below.

From the native checkout, pass the path to this web checkout. Use the actual path if they are in different folders.

```sh
./build-macos-groups.sh --web-ui ../transmission-next-ui --dry-run --install
./build-macos-groups.sh --web-ui ../transmission-next-ui --install
```

The helper embeds the web build in `Contents/Resources/public_html` before local ad-hoc signing. It verifies the bundle and backs up the app, preferences and transfer profile before swapping applications. The app keeps the original bundle identifier and profile. Never open both copies against the same profile. macOS may request permissions again. The fork disables automatic Sparkle checks.

## Update both forks together

Run this from either fork to merge the latest stable releases, test both components, install the integrated Mac app when needed and push both personal branches.

```sh
./update-transmission.sh --push
```

Commit or stash local edits first. Use `codex/native-groups-mobile` here and `codex/native-macos-groups` in the sibling `transmission` checkout. Set `TRANSMISSION_SOURCE` to the native checkout path when launching from another location. The updater requires an authenticated GitHub CLI and the Mac build tools. It stops on unresolved conflicts and keeps both checkouts untouched during trial merges and tests.

Omit `--push` to keep changes local. Use `--check` for a release and merge preview or `--dry-run` for a complete trial build. Use `--rebuild` to reinstall committed changes when both releases are already included. The separate `update.sh` below manages only the optional web override.

The [native update and installation guide](https://github.com/szekeresgabor/transmission/blob/codex/native-macos-groups/docs/Mac-Groups-RPC.md) covers requirements, backups, publication and rollback. Restore a previous app with `/usr/bin/python3 install-macos-groups.py --restore "/path/to/backup"` from the native checkout. Use the backup directory printed at installation under `~/Library/Application Support/Transmission Next UI/native-backups/`. It contains private profile data. Restoring the app keeps the current transfer history and preferences.

## Optional web-only installation

Skip this step for a Mac build that already includes the current Next UI. Use `./status.sh --verbose` to check the running server. A web-only update can override the bundled UI. Remove such overrides before a future integrated build.

Run the following from this web checkout as the regular Mac user who runs Transmission. Use Node.js 22.13+ in the 22.x line or 24+, and pnpm 10 or 11. The installer uses the lockfile. The production frontend runs entirely inside the browser with the Mac server.

```sh
./install.sh --dry-run --verbose
./install.sh
./status.sh
```

The default local address is [the Transmission web UI](http://127.0.0.1:9091/transmission/web/). The scripts print the detected port. To select a particular app or port, use e.g. `./install.sh --app "/path/to/Transmission.app" --port 9092`. This selects the app for detection and optional restart. The web root is shared by apps using that user's standard Transmission profile.

- Open Transmission once to create its configuration folder. Enable Remote Access in Transmission yourself. Keep authentication, host and IP restrictions in place.
- Quit and reopen the selected app normally when asked, then run `./status.sh`. With `--restart`, install, update and uninstall request a normal quit and reopen the chosen app. This interrupts running transfers. macOS may request permission. The script never force-quits.
- No administrator rights, background agent or modification of the signed app is required for the web files. Transmission looks for `~/Library/Application Support/Transmission/public_html` at startup. The installer links this path to a verified build under `~/Library/Application Support/Transmission Next UI/backups/<timestamp>-<uuid>/web`.
- An existing unmanaged web root, unexpected symlink, modified build or detected web/profile environment override stops the installer. Preserve any custom setup. The scripts do not overwrite it.

### Update, diagnose or uninstall

```sh
./update.sh --dry-run
./update.sh
./status.sh --verbose
./uninstall.sh --dry-run
./uninstall.sh
```

Update builds the current checkout. It never fetches code. Matching builds are reused. The installer checks hashes and swaps the active link atomically during updates. A failed verification that throws an error restores the previous link. Old builds and their manifests stay available. Uninstall removes only the managed link. Reopen Transmission to use its bundled web interface. On the companion app this is Next UI. Restore the original Mac app for its original web interface. Mac groups, labels, preferences, downloads and backups remain in place.

Exit code 0 indicates success, 1 indicates an error, and 2 means verification is incomplete. For example, an authenticated server can return 401 or 403 and leave the new build installed for manual verification. The scripts never request or save your password. Sign in with an authorized browser and verify the web page and **Settings → Groups**. Use `--help` for script options.

## Use the same groups everywhere

Go to **Settings → Groups**. Create a group, set its color and enter an absolute folder on the Mac, such as `/Volumes/Archive/Nature`. Leave the path blank to use Transmission's normal destination. Use the arrows to change priority. Renaming a group preserves its native index. Deleting a group removes its rules and leaves its transfers ungrouped. Existing files stay in place.

- **Automatic** delegates to the Mac. The first matching enabled group wins. Conditions can use the name, comment, file name or tracker URL. Match keywords, a domain substring or a regular expression. Combine conditions with all, any or exclusion, or turn off assignment while preserving a rule. The Mac may reevaluate a magnet after metadata arrives.
- **A named group** suggests its folder when adding a transfer. Review or edit the path. Explicit choices are sent with the add request. The Mac creates a new transfer paused, applies the choice and honors the start setting. A duplicate keeps its existing group.
- **No group** is an explicit manual choice. To change one or more existing transfers, tap the group on a card or use the selection menu. Reassignment alone leaves files in place. To move data, choose a group with a folder, select the move option, review both locations and confirm. If a move cannot be verified, inspect Transmission before retrying. The group may already have changed.

### Storage, synchronization and backup

Transmission's existing GroupDicts preferences and Transfers.plist history are authoritative. Manual group and destination choices use two flags in the existing transfer history. There is no separate import, export, category file, label synchronization or per-device group database. Use the Mac profile backup to restore these settings. The browser keeps a temporary snapshot in memory. It refreshes every five seconds while visible, on return to the page and after changes. Browser preferences such as language and columns stay local.

Catalog edits invalidate the revision used by other editors. Reopen a stale dialog before saving. Simultaneous assignments of the same transfer use the last accepted change. Group IDs can be reused after deletion. Native colors appear as sRGB swatches. The Mac model provides colored group markers and rule priority. There are no independent custom icons or extra default-group flags.

## iPhone Safari and private remote access

Open the Mac's private address with the configured port and `/transmission/web/` in Safari. The phone's loopback address refers to the phone. Sign in, then choose **Share → Add to Home Screen** if available. The manifest and touch icons request a standalone display. Actual behavior depends on iOS, Safari and the connection. Secure-context features such as clipboard reading may require HTTPS. You can paste into the text field manually. The app needs a live connection. It registers no service worker and requests RPC responses with caching disabled.

For remote use, a private Tailscale network is optional. Use the Mac's private address or permitted hostname and allow only the intended devices. The installer does not change networking, access lists, router settings or the firewall. Avoid public port forwarding. Plain HTTP provides no transport encryption of its own. Use a protected connection. Every authorized RPC user can edit groups and see paths and rules. Use trusted patterns and keep tracker credentials out of rules.

## Development and local checks

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm test:installer
pnpm build
VITE_APP_DEMO=true pnpm dev
```

The demo uses sample transfers. Plain `pnpm dev` proxies requests to the local Transmission server on port 9091 and can change real transfers. Use an isolated profile for integration testing. Vite emits a self-contained `dist/` with relative assets. The optional mobile test needs an externally installed Playwright module and its matching WebKit browser. With those available to Node, run `pnpm test:mobile dist /tmp/next-ui-screenshots`. All browser requests in this test are intercepted.

The shared RPC client lives in `src/lib/rpc-client.ts`. Native capabilities and snapshots live in `src/lib/native-groups.tsx`. Group settings, rules, the picker and the move confirmation live under `src/components/`. Installer logic lives in `scripts/macos.mjs` and `scripts/web-install.mjs`.

### Troubleshooting

- **Groups unavailable** — Check that the selected app is running the companion branch. Refresh Groups after launching. Finish any open Mac group sheet before editing remotely.
- **Old web UI** — Check the selected app, port and web root with `./status.sh --verbose`. Reopen the app and reload Safari. A cached page or an environment override can keep an older UI visible.
- **Folder error** — Check volume availability, permissions and free space on the Mac. Use an absolute path without parent traversal. The browser cannot verify disk access in advance.
- **Connection or authentication error** — Check Remote Access, host and IP restrictions and browser credentials. Avoid weakening the access rules.
- **Xcode or signing error** — The web UI can still be tested with mock data. Check the Command Line Tools, helper dependencies and matching resource version. A successful local signature check is required before installation.

## License

[MIT](LICENSE), copyright © 2025 折纸飞机. This fork retains the upstream attribution and license. The separate [Transmission project](https://github.com/transmission/transmission) and bundled dependencies retain their respective licenses.
