# Permissions and security review

Scope: local source review of 0.3.0 and 0.4.0, dependency checks and simulated tests. A local Full build was loaded on one 83N6. This review does not certify the packages or cover end-to-end hardware tests.

## Choose the smallest permission set

Filter runs in Steam's shared UI context. It has no main.py and requests no Decky root flag. It can still affect Steam’s UI, so install only trusted code. It does not change firmware. You can manage conservation separately in KDE if your device exposes the setting.

Full adds main.py with the root flag. [Decky 3.3.1](https://github.com/SteamDeckHomebrew/decky-loader/blob/v3.3.1/backend/decky_loader/plugin/sandboxed_plugin.py#L72-L76) sets credentials for the backend process. **The entire Python backend runs as root for its lifetime**, even when idle. The flag is not an elevation prompt per click. The plugin does not change system permissions, install services or modify Steam files.

| Full backend operation | Access |
| --- | --- |
| Identify device | Read /sys/class/dmi/id/sys_vendor and /sys/class/dmi/id/product_name |
| Read mode | Read /sys/bus/platform/devices/VPC2004:00/conservation_mode on LENOVO 83N6 |
| Change mode | Write only 0 or 1 followed by a newline to that same attribute, then read back |

The observed control was owned by root with mode 0644. Full requires a known current value, a strict boolean request, a root-owned control with only the owner able to write, and write access. It refuses final symlinks, never creates or truncates the file and closes the descriptor even on a short write. The target and data are fixed. There is no shell, user-supplied path, network request, automatic write on startup or scheduled battery change.

The two application calls are charge_status and set_limit. The redundant get_limit method was removed. Decky and the shared Steam client are part of the trust boundary. A call to set_limit cannot independently prove a physical button press. Only use Full if you trust the loader and other installed plugins. Neither edition can validate the charger, cable or dock.

## UI and local data

Only the dialog method on the current Steam power store is shadowed. The filter checks the original handler, avoids overwriting an existing instance override and removes its own override on unload. Signature checks cannot guarantee identical behavior after updates. A hidden warning may be genuine. Turn the filter off before diagnosing power problems.

Steam local storage contains the preference legion-power.mute.v1 and aggregate legion-power.observation.v2 (build identifiers, period start, connection count, AC milliseconds, hidden requests). These may persist after uninstall. The plugin does not transmit this data. No input monitoring, analytics or remote updater is included.

## Review results and limits

The initial dependency audit reported four moderate development advisories in glob and minimatch through the Rollup preset. The new build uses esbuild and a separate type check. The locked dependency audit reported no known advisories at review time. Repeat it before distribution. The test suite checks simulated hardware refusal, short writes, restoration, both languages, counters and the Filter package. Real firmware behavior and future Steam compatibility still require device tests.

For a suspected security issue, avoid posting private data or exploit details publicly. Use GitHub’s private vulnerability reporting feature on this repository.
