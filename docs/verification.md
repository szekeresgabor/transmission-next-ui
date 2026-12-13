# Local verification and compatibility

Checked on 13 December 2026 on an Apple Silicon Mac. The installed app was identified as Transmission 4.1.5 through its bundle metadata. After an isolated app test, a local build replaced the installed app with a backup and a normal restart. Production checks used read-only requests.

## RPC feature matrix

This matrix describes the implemented UI paths and their expected protocol support. It does not certify every operation on a running Mac. The standard client uses Transmission's legacy RPC names for compatibility. The [4.1.5 implementation](https://github.com/transmission/transmission/blob/4.1.5/libtransmission/rpcimpl.cc) reports RPC version 19. The web client probes the extra JSON-RPC 2.0 method only from version 18 onward and handles method-not-found. A missing extension leaves the normal controls available. See the [companion RPC contract](https://github.com/szekeresgabor/transmission/blob/codex/native-macos-groups/docs/Mac-Groups-RPC.md).

| Feature | Web implementation | Standard 4.0.x / 4.1.x | Mac fork |
| --- | --- | --- | --- |
| Upload, magnet, torrent URL, multi-add, paused start, file selection | Add dialog with per-item results | Standard add | Also supports an explicit native group and destination in the first request |
| Start, stop, remove, remove with data | Cards, list, selection and confirmation | Standard | Same |
| Verify, reannounce, start immediately, queue position | Select transfers and use the action menu | Standard | Same |
| Search, status, tracker, directory and label filters | Local filters on retrieved fields | Standard | Also supports group filtering, counts and ordering |
| Relocate or update location | Edit and bulk actions | Standard set-location | Optional group move with separate confirmation and readback |
| Labels and tracker list | Editor plus bulk label and tracker changes | Standard fields | Independent of native groups |
| Peers, trackers, files, progress and statistics | Dashboard and detail page | Standard | Same |
| Wanted files, priority, file and directory names | File controls, priority and rename dialog | Standard set and rename methods | Same |
| Torrent speed and seeding settings | Editor | Standard | Same |
| Global limits, alternative schedule, peers and network | Settings with pending field changes | Selected session settings | Same |
| Session, authentication and errors | Browser authentication, one 409 retry, HTTP/RPC failures, retry UI | Standard | Same authentication path for extension calls |
| Native group names, colors, folders, rules and priority | Settings → Groups | Unavailable | macos_groups |
| Native manual assignments and ungrouping | Cards, table, details, context and selection actions | Unavailable | macos_groups with torrent hashes |
| Mac window state, signing, update policy and filesystem access prompts | Managed on the Mac | Outside the standard transfer API | Managed on the Mac |

Group operations never use labels or bandwidth groups. The native definition store and transfer history replace the earlier design for category imports, exports and a synchronized second store. Only ordinary display preferences use browser storage. The group editor uses the Mac's existing rule model. A stale revision blocks catalog writes. Concurrent changes to the same assignment are last-write-wins. There is no cross-client transaction combining a group edit and file movement.

## Checks completed

| Local check | Result |
| --- | --- |
| Node 26.15.0, pnpm 11.25.0, frozen lockfile | Dependencies available with install scripts skipped during setup. Lockfile unchanged. |
| pnpm lint, pnpm typecheck, git diff --check | Passed, including both TypeScript projects |
| pnpm test | 66 passing tests across 16 files, including English fallback, unchanged labels, native rules, stale groups, bulk assignments, file selection, add and move failure handling |
| pnpm test:installer | 4 passing tests in temporary directories, covering idempotence, backup retention, rollback on verification errors, foreign and modified paths |
| pnpm build and inspectBuild | Valid static output. Main JS about 703 kB minified and 205 kB gzip. Vite reports a chunk-size warning. Node reports a test-runner deprecation warning. |
| WebKit using simulated iPhone inputs and intercepted RPC | Nine views checked for page errors and document overflow. Reviewed list, compact layout, filters, navigation, add with group folder, settings, rules, details and landscape in light or dark mode. |
| install and status with --dry-run | Detected the local 4.1.5 app and standard paths without installing files or contacting its server |
| Native style, diff checks and compilation | clang-format 20 check passed. The modified library built. Controller, GroupsController, GroupsPrefsController and Torrent compiled as Objective-C++ objects. |
| Native RpcTest suite | 21 passed, including absence of a handler, stale group rejection, successful magnet add and duplicate handling. Two pre-existing disabled tests remained disabled. |
| Standalone AppKit model test | Passed with a unique preference suite and test transfers, including save and reload, rule order and disabling, invalid changes and batch validation |
| Additional temporary integration test | Passed. A real isolated libtransmission test session dispatched JSON-RPC to the Mac model on the main queue. Read, create, update and delete preserved Unicode, nested tracker rules and a nullable folder. This used a test handler, bypassing HTTP and the app window controller. |

The web checkout retains the original license, pnpm lockfile and test setup. The prior build workflow, container configuration, NAS scripts, deployment instructions, duplicated README and old screenshot assets were removed. The installed app uses native code from [940715d](https://github.com/szekeresgabor/transmission/commit/940715d2ceae69014bb3d43754faaaf230c6ffad) with the local build and installer changes published in [5cfd8f6](https://github.com/szekeresgabor/transmission/commit/5cfd8f649bf5d3c9361e860e1c5e338f9b334cae).

## Mobile layout in 0.3.6

The WebKit check measures both columns and verifies that the final unpaired button spans the entire row at 375 and 390 CSS pixels. It also checks the add dialog. Navigation exercises a status filter, tapping the same filter again, Settings and All Torrents. Each tap must close the drawer without a separate dismissal.

## Installed Mac app

- The Apple Silicon Release build used the installed Command Line Tools 27.2, CMake 4.5.1 and Ninja 1.13.2. The standard full resource compilation needed Xcode. The new build mode reused matching compiled Mac UI resources and Quick Look components, rebuilt the application executable and library and embedded Next UI. The signed bundle passed strict verification.
- An isolated GUI instance with a temporary profile, separate port and loopback access restrictions served the embedded page and JS assets. Actual RPC requests created a native group, added a paused test magnet, verified the assignment, cleared it and deleted the test group.
- The production replacement saved the original app archive, preferences and profile. The original bundle was extracted separately and its signature verified. The restarted application served the exact built HTML, with no external public_html override. All transfer hashes and group assignments matched the saved history.
- A WebKit mobile viewport loaded the actual running UI and rendered the transfer list and group editor list without page errors. External requests and remote writes were blocked for this check. The status script detected the bundled UI and confirmed both standard and native RPC.

## Checks still needed

1. **Check a physical device.** Confirm the private network route and normal browser authentication on a real phone.
2. **Exercise conflicting edits.** Use disposable transfers to check multiple open editors and metadata arriving late.
3. **Verify real transfers.** Use disposable files to test name changes, a move, a deliberately unwritable destination and a missing volume. A readback of the reported download folder cannot establish the integrity of every file. An unconfirmed move can still be in progress. Inspect it before retrying.
4. **Exercise future maintenance.** Check re-login or reboot, authenticated status, integrated update and an actual restoration on a test profile. A restricted authentication response needs manual verification. The integrated installer backs up preferences. The web-only scripts leave them alone.
5. **Use a physical iPhone.** Check Safari sign-in, on-screen keyboard, file picker, clipboard, safe areas, orientation changes, private remote access and Home Screen behavior. WebKit emulation does not cover these device-specific behaviors.
6. **Broaden compatibility testing.** Run the standard controls on real 4.0.x and 4.1.x servers and on Intel hardware. Consider lazy loading the settings and detail screens if the initial bundle size affects mobile startup.
