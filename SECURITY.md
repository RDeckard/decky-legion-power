# Permissions and security review

This document describes permissions in 0.6.3. The 0.6.3 interface changes keep the 0.6.2 backend and permissions. The initial local review covered 0.3.0 and 0.4.0. Checks include automated tests and a Full 0.6.2 build on the 83N6. Automatic sleep after a real Steam queue still needs confirmation.

## Choose the smallest permission set

Filter runs in Steam's shared UI context. It has no main.py and requests no Decky root flag. It can still affect Steam’s UI, so install only trusted code. It does not change firmware. You can manage conservation separately in KDE if your device exposes the setting.

Full adds main.py with the root flag. [Decky 3.3.1](https://github.com/SteamDeckHomebrew/decky-loader/blob/v3.3.1/backend/decky_loader/plugin/sandboxed_plugin.py#L72-L76) sets credentials for the backend process. **The entire Python backend runs as root for its lifetime**, even when idle. The flag is not an elevation prompt per click. The plugin does not change system permissions, install services or modify Steam files.

| Full backend operation | Access |
| --- | --- |
| Identify device | Read /sys/class/dmi/id/sys_vendor and /sys/class/dmi/id/product_name |
| Read mode | Read /sys/bus/platform/devices/VPC2004:00/conservation_mode on LENOVO 83N6 |
| Change mode | Write only 0 or 1 followed by a newline to that same attribute, then read back |

The observed control was owned by root with mode 0644. Full requires a known current value, a strict boolean request, a root-owned control with only the owner able to write, and write access. It refuses final symlinks, never creates or truncates the file and closes the descriptor even on a short write. The target and data are fixed. There is no shell, user-supplied path, network request, automatic write on startup or scheduled battery change.

Full 0.6.2 retains charge_status and set_limit and adds two calls. power_profile reads only the known Lenovo platform-profile name and value. display_session accepts only the strings until, 30, 60, 120, 240, pulse, stop and finish. A start may also carry a strict boolean to request the temporary Quiet profile. A start checks the model and AC state, drops to UID and GID 1000 with no supplementary groups and launches a fixed idle inhibitor and isolated Python helper with a minimal environment. This worker alone uses gamescopectl for the active display. No input devices, sleep timers or Steam files are modified.

The worker uses the existing user bus and the fixed /usr/bin/steamosctl executable as UID 1000. When the temporary Quiet profile is requested, it reads the lenovo-wmi-gamezone profile, saves Balanced or Performance in memory and requests low-power. The only other permitted targets are the two possible saved presets. There is no caller-supplied profile, path or shell, and no direct write to the platform profile, power limits or fan controls. It respects manually changed profiles. Custom and an existing low-power profile are left alone. Profile readback is checked and failures during restoration prevent automatic sleep. A forced kill, OS crash or failed platform service can prevent recovery. If that happens, use Quick Access + Y to select the desired profile and check the result.

The default duration (until) has no fixed deadline. The helper exits on loss of its heartbeat, including during the end-of-queue delay. The finish command requests restoration and a positive acknowledgement. It cannot suspend the machine. Only the UI can request sleep, through Steam’s normal RequestSleep route, after a successful local queue, 60 seconds of idle confirmation, display restoration, release of the temporary idle inhibitor and a final state check. No command to force suspend is included. Normal OS sleep policy remains in effect.

The UI requires a local download, AC power and no running game. As with set_limit, other trusted frontend code could call the backend outside this UI. The helper also checks AC independently and requests display restoration on pipe closure, a missing heartbeat for 12 seconds, loss of AC or the time limit. Press A or B in the wake dialog to stop. If Gamescope fails or a worker is forcibly killed, display restoration may fail. From a terminal in the gaming session, run `gamescopectl drm_sleep_internal_screen 0` for the handheld panel or `gamescopectl drm_sleep_external_screen 0` for the external display. The manual sleep button is never intercepted. Decky and the shared Steam client are part of the trust boundary. A call to set_limit cannot independently prove a physical button press. Only use Full if you trust the loader and other installed plugins. Neither edition can validate the charger, cable or dock.

## UI and local data

Only the dialog method on the current Steam power store is shadowed. The filter checks the original handler, avoids overwriting an existing instance override and removes its own override on unload. Signature checks cannot guarantee identical behavior after updates. A hidden warning may be genuine. Turn the filter off before diagnosing power problems.

Steam local storage contains the legacy preference legion-power.mute.v1, the selected mode and opt-ins (legion-power.alert.v1, legion-power.drain.v1 and legion-power.profile.v1) and aggregate legion-power.observation.v2 (build identifiers, period start, connection count, AC milliseconds, hidden requests). Battery levels, profile readings and download state stay in memory only. Saved preferences and aggregates may persist after uninstall. The plugin does not transmit this data. No input monitoring, analytics or remote updater is included.

## Review results and limits

The initial dependency audit reported four moderate development advisories in glob and minimatch through the Rollup preset. The new build uses esbuild and a separate type check. The locked dependency audit reported no known advisories at review time. Repeat it before distribution. The test suite checks simulated hardware refusal, short writes, restoration, locale coverage, counters and the Filter package. Real firmware behavior and future Steam compatibility still require device tests.

For a suspected security issue, avoid posting private data or exploit details publicly. Use GitHub’s private vulnerability reporting feature on this repository.
