# Building Legion Power 1.0.1

Tested locally with Linux, Node 24.22.3, pnpm 11.25.0 and Python 3.14.4. Build as an ordinary user. No Steam installation or elevated privileges are needed.

~~~sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm audit
pnpm run package
(cd artifacts && sha256sum -c SHA256SUMS)
~~~

The package script type-checks, bundles the panel, runs both test suites and assembles one ZIP with fixed timestamps and file modes. It checks the empty flags, all four backend calls, the three Python files and their matching source copies. Use the versioned ZIP in artifacts.

## Rebuilding with a modified Decky API

Extract licenses/CorrespondingSource.zip from an installable package or use the repository checkout. Run the install command above. Edit vendor/decky-api/src/index.ts or its sibling sources, keeping the loader interface compatible. Run pnpm run package again. The esbuild alias compiles this local source directly. The npm API package supplies type declarations during checking. The rebuilt archive includes your modified sources. If distributing a modified library, document the changes and their dates in the affected files and preserve its license.

The build supplies the host React, JSX and Decky UI globals and bundles @decky/api. The version range stays below 1.2 because that release requests loader API 3 while Decky 3.3.1 provides API 2. Revisit this bound when changing the supported loader. See [third-party notices](../THIRD_PARTY.md).

## Observation

The panel uses Steam’s language setting, then its browser locale if unavailable, then English. See [Steam language codes](https://partner.steamgames.com/doc/store/localization/languages). Both Steam Spanish settings share one translation. Add new catalogs in src/locales, map them in src/language.js and test.mjs, and list them in package.py. Preserve interpolation keys.

On startup, the tracker retries failed system information queries when the panel reopens or after a minute with the filter active. It only counts pending dialogs once. The tracker reads Steam’s in-memory AC state once per second while active and samples AC counters and level at ten-second intervals. It credits transitions from unplugged to normal or slow AC. Normal-to-slow transitions never count as a new connection. Unknown states, initial samples and gaps longer than 25 seconds earn no AC time. Brief connections can be missed. The 14 days are calendar time, including days when the console is off. Clock changes and Steam API changes can affect the estimate. No direct battery sensor polling is involved.

## Expected behavior

Each Slow Charger choice has its own explanation. Banner and Hide alert expose a read-only history dialog. Its three progress bars use the same thresholds as the recommendation. Changing a download option updates the hint for that control without starting a session.

A banner needs an observed transition from disconnected or normal AC to slow AC. Only a sampled disconnect rearms it. Manual dialog requests still count toward the quiet period. The independent drain detector compares endpoints and the midpoint over five minutes on AC, using three-sample medians to reject outliers. It requires two points overall and at least 0.4 points per half. The panel uses those same rounded endpoints only after a complete window and only when they differ. The alert and panel share a localized time label. Sampling while alerts are off cannot use up the one alert per connection. Interruptions reset the window. A sustained loss can be missed at slower rates.

Legion Power reads the platform profile directly from the lenovo-wmi-gamezone driver. On the 83N6 it matched SteamOS Manager. With notifications on, a change must survive two polls two seconds apart. No power budget is inferred. Display sessions use the Gamescope screen controls and a transient idle inhibitor. Steam's sleep settings and power button are untouched.

The local transfer list comes from the Steam download store for remote_client_id "0" even when viewing a remote client. Only active and immediately queued jobs count. Every observed job needs a positive completion and completion timestamp with a successful result. A new job restarts the 60-second sleep countdown. A missing unfinished job, pause or error cancels it. Only a live display helper can acknowledge a normal finish. Losing the display worker, reaching a time limit or manually exiting must never request sleep.

Legion Power offers a default-on **Temporary Quiet profile** switch for each session. The worker starts the temporary preset only after Gamescope reports the active output off. Its cleanup checks that it still owns the change before restoring the saved profile. A failed restoration blocks the finish acknowledgement. Do not equate the preset's nominal TDP with measured wall power.

## Hardware test checklist

- Verify profile readback on Balanced and Performance with the temporary Quiet profile enabled and disabled. Check both Custom and an existing Quiet profile. Confirm screen and profile return on cancellation, queue completion, loss of AC or IPC, and that choosing another profile manually wins.

- Test a multi-game queue, a handoff, a new job in the last minute, loss of Steam connectivity, manual cancellation, a timed cutoff and an actual sleep/resume cycle. Check long sessions against the device’s normal idle timeout. Verify fallback behavior with an unsupported model.
- Compare banner and silent modes during a real slow-charge event, replug and repeated renegotiation. Check a steady conservation plateau, a brief dip, then a confirmed decline.
- Compare the current profile with SteamOS Manager before and after switching profiles with Quick Access + Y and after resume. Check an actual transfer on the handheld panel and dock separately. Test A, B, unplugging, pausing, timeout, worker recovery and game launch. Verify that no inhibitor remains.

- Install the ZIP on a fresh profile. Confirm the warning is initially visible, the panel opens and the Python backend runs as the handheld user. Test suppression and restoration with the same dock. Check low-battery notifications independently.
- On 83N6, compare the initial state against the Lenovo driver. With the owner’s approval, change and restore the original mode once. Check the driver independently after each change and after reboot. Avoid rapid repeated changes. Verify that a locked session or denied permission cannot change the limit.
- Test upgrades from older editions, Steam restart, suspend/resume and the supported languages. Verify progress persists and no hook remains after unloading.
- Test the unsupported-model and read-only cases. Check after any Steam update that AC state codes and the dialog route still match.
