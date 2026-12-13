# Changes

## 1.0.1 — 2026-12-13

- A double press sends only one charge request. The panel waits for pending changes and retries temporary read errors without repeating a write. The session is checked just before each change.
- The panel and notifications share one language selection. Profile checks use one timer and stop on unsupported devices. Alert tracking recovers if Steam’s version information was unavailable at launch.
- A download queue with ambiguous job states cannot trigger sleep. The display worker checks for a manual wake, a profile change or a disconnected dock again at the end. Failed restoration triggers a warning.
- The package still runs as the regular user and retains existing preferences and history.

## 1.0.0 — 2026-12-13

- First stable release of the 1.x series. Starting here, stable releases keep their status when a newer version ships. The 0.x packages remain available as pre-releases.
- Opening the panel skips an unnecessary charge type read. On the Go S, that read can time out when firmware temporarily reports both Fast and Long Life. Every requested change still checks the charging mode first and refuses conflicting readings.
- The panel uses the Lenovo driver confirmation returned by the switch instead of immediately querying the battery again. The same ZIP covers all features without a Decky root flag.

## 0.7.0 — 2026-12-13

- One installable ZIP replaces Filter and Full. Existing alert preferences and local history keep their storage keys.
- The Decky backend runs as the regular user. The plugin no longer requests root or writes directly to the firmware control.
- On the Legion Go S 83N6, the 80% switch uses UPower in the active local session. The panel reads back the Lenovo setting. Unsupported or unauthorized changes are disabled.
- The display worker inherits the regular user account. Quiet mode and downloads retain their existing safeguards.

## 0.6.4 — 2026-12-13

- The panel explains what happens with alerts on and off in all 11 locales. Full also clarifies the charging limit and how long the profile banner stays on screen.
- Battery comparisons and drain alerts now identify the last five minutes. The panel waits for a complete window of readings before showing a change.
- A drop detected while the drain alert is off no longer uses up the one alert available for that connection.
- Existing preferences, history, device controls and permissions stay the same.

## 0.6.3 — 2026-12-13

- Both editions explain each setting in all 11 locales. The Slow Charger menu now distinguishes hiding the alert from selecting the Quiet performance profile.
- Alert history moves the counters into a separate view with three labeled progress bars and guidance on when to try the Steam dialog again.
- Full explains the effects of the time limit, completion action and temporary Quiet profile beside each control. Configure opens the options before turning off the display.
- Existing preferences, history, permissions and power behavior are unchanged.

## 0.6.2 — 2026-12-13

First stable release. Includes the 0.6.0 and 0.6.1 changes below.

- Full adds a **Temporary Quiet profile** option, enabled by default, to the display-off download dialog. The user-level helper temporarily selects the Lenovo Quiet preset on the 83N6. It respects manual changes and leaves Custom and Quiet untouched.
- The helper checks profile restoration before acknowledging a normal finish. Sleep requires that acknowledgement. The backend accepts one optional boolean at session start. No new root permissions.
- Added translations and regression tests for profile changes, restoration failures and lost connections.

## 0.6.1 — Local test build

- Full tracks local queued downloads through installation and verification. Sessions default to running until completion, then requesting Steam sleep after 60 seconds.
- Added optional time limits of 30 minutes and 1, 2 or 4 hours. Expiration restores the display. A separate setting restores the display on completion instead of requesting sleep.
- Full hides the profile and display controls on other models. Filter uses a generic power alerts heading. Compatibility with other devices remains unverified.

## 0.6.0 — Local test build

- Added one silent banner per observed connection and an independent sustained-drain warning. Retained existing Steam and silent modes.
- Full can show the current Lenovo profile and notify on confirmed changes.
- Full can turn off the active Gamescope display during a supervised AC download. The user starts each timed session explicitly.
- Updated all eleven locales.

## 0.5.0 — Pre-release

- Added German, Spanish, Italian, Japanese, Korean, European and Brazilian Portuguese, and simplified and traditional Chinese in both editions.
- Added Steam language aliases, regional locale handling and translation checks.
- Added an English screenshot of the Full panel and the list of supported languages to both guides.

## 0.4.0 — Pre-release

- Added a Filter package with no Python backend and an optional Full package for Lenovo conservation mode.
- New installs leave Steam warnings visible until explicitly enabled. Previous preferences are retained.
- Restricted Full writes and removed the redundant read method. Added package checks and reproducible ZIP metadata.
- Switched the build to esbuild and added a separate TypeScript check.

## 0.3.0 — Local

English and French UI, Steam hook compatibility checks and model-specific battery checks.

## 0.2.0 — Local

Local observation periods and a suggestion to try disabling the filter.

## 0.1.0 — Local

Initial Legion Go S dialog filter and 80% conservation control.
