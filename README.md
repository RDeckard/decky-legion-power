# Legion Power

[Français](README.fr.md) · [Security and permissions](SECURITY.md) · [Build and test](docs/BUILD.md) · [Changes](CHANGELOG.md)

I built Legion Power for the **Lenovo Legion Go S running SteamOS**. This Decky plugin lets you hide the **Slow Charger** popup, count how often Steam tries to show it and see when it might be worth turning the filter off.

**Device support** · Tested on the Legion Go S (83N6) running SteamOS. Compatibility with other Legion Go models is unknown.

**[Download Legion Power 1.0.1](https://github.com/RDeckard/decky-legion-power/releases/tag/v1.0.1)** · One ZIP, no root access required by the plugin. This is an independent project with AI-assisted development. It has not been reviewed by the Decky store, Valve or Lenovo.

> A weak charger can still drain the battery during play. Check the power source first. Leave the warning visible if the charge level is falling or the cause is unclear. The plugin cannot change USB-C power delivery.

<img src="docs/images/full-en.png" width="360" alt="Legion Power in Decky with the Slow Charger filter and 80% charge limit enabled">

**Languages** · English, French, German, Spanish, Italian, Portuguese (Portugal and Brazil), Japanese, Korean and Chinese (simplified and traditional). The ZIP includes all 11 locales.

## One download for every feature

**1.0.0 is the first stable release in the 1.x series.** Earlier 0.x builds remain available as pre-releases. Future stable releases will keep their status when a newer version ships.

Install **LegionPower-1.0.1.zip** whether you previously used Filter or Full. The filter, optional battery drain warnings, charge limit, profile notifications and display-off downloads now share one package. The plugin includes a Python backend running as the regular user. It requests no Decky root flag.

The hardware controls are for **LENOVO 83N6**. To change the 80% limit, the plugin asks the existing UPower service and checks the result with Lenovo’s driver. If permission or firmware support is missing, the switch stays disabled. No password is required.

We verified the UPower switch and checked that conservation mode remained active across a reboot on a Legion Go S 83N6 with SteamOS 3.9.8 and Decky Loader 3.3.1. Automatic sleep after a real download queue still needs confirmation. The screenshot shows the same panel in 0.6.4.

## Installation

1. Install [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader) first. Review the [permissions](SECURITY.md) and [build the ZIP](docs/BUILD.md) or [download a plugin ZIP](https://github.com/RDeckard/decky-legion-power/releases/tag/v1.0.1). GitHub’s automatic source ZIP cannot be installed directly.
2. Verify the SHA-256 hash against SHA256SUMS. Copy **LegionPower-1.0.1.zip** to the console. End any display-off session before updating.
3. Enable developer mode in Decky settings. Open **Developer → Install from ZIP**, select the file and review the prompt.
4. Open **… → Decky → Legion Power**. The UI follows Steam’s language, with English as the fallback.

## Alerts and profiles

- **Slow Charger alert** lets you choose **Steam dialog**, **Quiet banner** or **Hide alert**. The banner appears at most once per connection. Silent mode from 0.6.2 becomes **Hide alert**. An already connected charger does not trigger a banner when Decky loads.
- **Battery drain alert** is optional. While plugged in, a sustained drop of at least two percentage points in five minutes triggers one alert at most per connection. With this switch off, Legion Power sends no drain alerts. Steam’s low battery alerts work either way.
- **Profile change alerts** show the new performance profile for four seconds when it changes. Turn this off to hide the banner. You can always check the current profile below the switch.

With the drain alert on, the panel shows changes after five uninterrupted minutes on external power. “Last 5 minutes: 79% → 81%” means the battery gained two points. A rise triggers no alert. Unplugging or a gap in readings restarts the comparison.

## Display-off downloads

Connect power, close any game, start a local Steam download and open **Steam downloads → Configure…**. Review the options, then choose **Turn off display**. The device stays awake while transferring. Keep it ventilated and out of its case. A or B in the wake dialog ends the session.

**Time limit** defaults to **Until complete**. Choose 30 minutes or 1, 2 or 4 hours for a time limit. Reaching that limit restores the display even if downloads are still running.

**After the last download** defaults to **Sleep**. After all observed local jobs finish successfully, the plugin waits for 60 uninterrupted seconds with no further work, restores control of the display and asks Steam to sleep. Choose **Restore display** to stay awake instead. Pausing, cancellation, lost connectivity, unplugging, opening a game or an uncertain result ends the session without requesting sleep. Jobs scheduled for later are excluded. Your usual sleep settings still apply. If the screen or profile cannot be restored, the plugin warns you and cancels its sleep request.

**Temporary Quiet profile** is on by default for each session. After the screen turns off, the plugin temporarily switches Balanced or Performance to the Lenovo Quiet preset. It leaves Quiet and Custom alone. It restores the original profile before sleep or when the session ends. If you switch profiles yourself, your choice takes priority. To keep the current profile, turn this option off before starting. The firmware controls the fan. Docked tests showed no consistent energy savings over Balanced.

On other models Legion Power hides profile and download controls and disables the charge switch. The two alert controls require compatible Steam data. Compatibility beyond the Legion Go S is unverified. Steam Deck already offers [display-off low-power downloads](https://www.steamdeck.com/en/news?p=39) and a [charge limit](https://www.steamdeck.com/en/news?p=54).

## Charge limit and alert history

**Steam dialog** is the default on a fresh install. Both **Quiet banner** and **Hide alert** also hide manual openings of the same dialog from battery details. Select **Steam dialog** to restore it and pause observation. Upgrades retain previous preferences and counters when available.

**Limit charging to 80%** reads the current Lenovo setting. Changing it requests Long Life or Standard through UPower. Fast charging is left alone. The plugin refuses changes while Fast is active. If the driver takes too long to confirm a change, reopen the panel to check the actual setting. There is no adjustable percentage. If the device or control is unsupported, the switch is disabled.

With the filter on, open **Alert history…** to see how many popups were hidden on this SteamOS and Steam client build. The three bars show how long the filter has gone without another popup, how often you plugged in and how much time you spent on AC. Each request restarts the quiet period. After **14 calendar days, 15 observed connections and 20 hours on AC** without another request, the panel suggests trying the filter off. It never switches itself off based on those numbers. This is a usage hint, not proof of a fix. See [how observations work](docs/BUILD.md#observation).

## Remove or report a problem

If you want to change the charge limit, do so before removing Legion Power. Uninstall through Decky settings. Restart Steam if a stale panel remains. The local counters may persist. To [report a compatibility issue](https://github.com/RDeckard/decky-legion-power/issues/new), include the plugin version, product code, SteamOS build, Steam client version, Decky version, dock and steps. Omit serial numbers, account IDs and private logs.

## Ideas for the Legion Go S

I love the Legion Go S and I’d be happy to add more features. [Suggest an improvement on GitHub](https://github.com/RDeckard/decky-legion-power/issues/new) and tell me when it would come in handy.

## License

[MIT](LICENSE) for Legion Power. The ZIP bundles Decky API under [LGPL-2.1](licenses/LGPL-2.1.txt). The [notices and rebuild instructions](THIRD_PARTY.md) explain how to modify and relink it. Both ZIPs include corresponding source code.
