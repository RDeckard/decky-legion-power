# Permissions and security review

## Legion Power 1.0.1

There is one ZIP. Its manifest has an empty flags array. [Decky Loader 3.3.1](https://github.com/SteamDeckHomebrew/decky-loader/blob/v3.3.1/backend/decky_loader/plugin/sandboxed_plugin.py#L65-L76) runs the Python backend as the host user. Decky Loader and system services have their own permissions. The plugin does not change those permissions, install a system service, request a password or edit Steam files.

People upgrading from Filter now receive a Python backend. Code running as your account has access to user resources. Install only trusted plugins. People upgrading from Full should check that the new backend runs as the regular user after the update. A previous firmware choice persists when the plugin is removed.

## Charge control

The panel reads the Lenovo conservation setting only on LENOVO 83N6. It accepts a root-owned control with owner-only write bits, no final symlink and a value of 0 or 1. The plugin never opens a sysfs file for writing.

- An explicit switch change accepts only a boolean. Repeated requests for the current state are harmless. Concurrent changes are refused. Status queries wait for pending writes. The plugin checks the active session immediately before requesting a change. Only temporary read failures are retried, never the write. Opening the panel reads conservation_mode and checks availability without reading charge_types. The driver can briefly report conflicting modes after a change. Only an explicit change reads charge_types, before asking UPower to change anything.
- The backend runs a fixed Python helper with the normal user's systemd manager in a transient unit. The helper has NoNewPrivileges, a time limit and a fixed argument list. No shell, caller-controlled path or general command interface is provided.
- The helper checks UID 1000, device identity, the active unlocked local session on seat0, and the normal noninteractive Polkit authorization for UPower. It never grants itself permissions. UPower performs its own authorization check.
- Only the internal BAT0 with firmware-managed thresholds and a known Standard or Long Life selection is accepted. An unknown, inconsistent or Fast selection causes the request to be refused. The only write request is the boolean [EnableChargeThreshold method](https://upower.freedesktop.org/docs/Device.html) on that battery. No automatic change occurs at plugin load.
- UPower can remember and reapply its preference. Its reported value may differ from firmware after a change made elsewhere. The panel reads the Lenovo driver independently. A failed request or lost reply can leave the outcome uncertain. Check the actual state before retrying. No privileged fallback is attempted.

On a Legion Go S 83N6 with SteamOS 3.9.8 and UPower 1.91.3, the driver switched from Long Life to Standard and back in a supervised test. The 80% limit remained enabled across a reboot. Other system versions and models are unverified.

## Display and performance profiles

The power_profile method only reads the known Lenovo platform profile. The display_session method accepts a fixed duration or session action and an optional boolean for temporary Quiet mode. A start checks the model, UID and AC state. A fixed idle inhibitor and isolated Python worker run under the same account with a minimal environment. This worker alone uses gamescopectl for the active display. No input devices, sleep timers or Steam files are modified.

The worker uses the existing user bus and the fixed /usr/bin/steamosctl executable as UID 1000. When the temporary Quiet profile is requested, it reads the lenovo-wmi-gamezone profile, saves Balanced or Performance in memory and requests low-power. The only other permitted targets are the two possible saved presets. There is no caller-supplied profile, path or shell, and no direct write to the platform profile, power limits or fan controls. It respects manually changed profiles. Custom and an existing low-power profile are left alone. Profile readback is checked and failures during restoration prevent automatic sleep. A forced kill, OS crash or failed platform service can prevent recovery. If that happens, use Quick Access + Y to select the desired profile and check the result.

The default duration (until) has no fixed deadline. The helper exits on loss of its heartbeat, including during the end-of-queue delay. The finish command requests restoration and a positive acknowledgement. It cannot suspend the machine. Only the UI can request sleep, through Steam’s normal RequestSleep route, after a successful local queue, 60 seconds of idle confirmation, display restoration, release of the temporary idle inhibitor and a final state check. No command to force suspend is included. Normal OS sleep policy remains in effect.

The UI requires a local download, AC power and no running game. As with set_limit, other trusted frontend code could call the backend outside this UI. The helper also checks AC independently and requests display restoration on pipe closure, a missing heartbeat for 12 seconds, loss of AC or the time limit. Press A or B in the wake dialog to stop. If Gamescope fails or a worker is forcibly killed, display restoration may fail. From a terminal in the gaming session, run `gamescopectl drm_sleep_internal_screen 0` for the handheld panel or `gamescopectl drm_sleep_external_screen 0` for the external display. The worker rechecks AC, display, connector and profile when the finish signal arrives. Failure to restore the display or profile prevents a sleep request and triggers a warning. The manual sleep button is never intercepted. Decky and the shared Steam client are part of the trust boundary. A call to set_limit cannot independently prove a physical button press. Use Legion Power only if you trust Decky and your installed plugins. Legion Power cannot validate the charger, cable or dock.

## UI and local data

Only the dialog method on the current Steam power store is shadowed. The filter checks the original handler, avoids overwriting an existing instance override and removes its own override on unload. Signature checks cannot guarantee identical behavior after updates. A hidden warning may be genuine. Turn the filter off before diagnosing power problems.

Steam local storage contains the legacy preference legion-power.mute.v1, the selected mode and opt-ins (legion-power.alert.v1, legion-power.drain.v1 and legion-power.profile.v1) and aggregate legion-power.observation.v2 (build identifiers, period start, connection count, AC milliseconds, hidden requests). Battery levels, profile readings and download state stay in memory only. Saved preferences and aggregates may persist after uninstall. The plugin does not transmit this data. No input monitoring, analytics or remote updater is included.

## Review results and limits

The tests cover unsupported devices, session and authorization failures, hardware readback, controller timeouts, display restoration, all 11 locales and the packaged archive. Automatic sleep after a real download queue still needs confirmation. Repeat hardware checks after SteamOS changes.

For a suspected security issue, avoid posting private data or exploit details publicly. Use GitHub’s private vulnerability reporting feature on this repository.
