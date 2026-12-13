# Legion Power

[Français](README.fr.md) · [Security and permissions](SECURITY.md) · [Build and test](docs/BUILD.md) · [Changes](CHANGELOG.md)

I built Legion Power for the **Lenovo Legion Go S running SteamOS**. This Decky plugin lets you hide the **Slow Charger** popup, count how often Steam tries to show it and see when it might be worth turning the filter off.

**Device support** · Tested on the Legion Go S (83N6) running SteamOS. Compatibility with other Legion Go models is unknown.

**[Download the 0.5.0 pre-release](https://github.com/RDeckard/decky-legion-power/releases/tag/v0.5.0)** · Choose Filter or Full. This is an independent project with AI-assisted development. It has not been reviewed by the Decky store, Valve or Lenovo.

> A weak charger can still drain the battery during play. Check the power source first. Leave the warning visible if the charge level is falling or the cause is unclear. The plugin cannot change USB-C power delivery.

<img src="docs/images/full-en.png" width="360" alt="Legion Power Full in Decky with the Slow Charger filter and 80% charge limit enabled">

**Languages in 0.5.0** · English, French, German, Spanish, Italian, Portuguese (Portugal and Brazil), Japanese, Korean and Chinese (simplified and traditional). Both ZIPs include all 11 locales.

## Which ZIP should I use?

| Edition | What appears in Decky | Plugin permissions |
| --- | --- | --- |
| **Filter** · recommended | Slow Charger switch and local counters | No Python backend or root flag |
| **Full** | Also adds Lenovo’s 80% conservation switch | Python backend runs as root while loaded |

Choose **Filter** if you only want fewer interruptions. Both packages have the same plugin identity. Install one at a time. Full supports the charge switch only on **LENOVO 83N6**. Switching to Filter leaves the firmware setting as it was.

### Compatibility

I’ve tested **Full 0.5.0** and both 0.4.0 editions on the 83N6 with SteamOS 3.9.8 and Decky Loader 3.3.1. The screenshot shows Full 0.4.0. Steam Deck compatibility is also unverified. A Steam update may change how the dialog or power status works.

## Installation

1. Install [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader) first. Review the [permissions](SECURITY.md) and [build the ZIP](docs/BUILD.md) or [download a plugin ZIP](https://github.com/RDeckard/decky-legion-power/releases/tag/v0.5.0). GitHub’s automatic source ZIP cannot be installed directly.
2. Copy one versioned ZIP to the handheld. Check its hash against the trusted SHA256SUMS file. When changing editions, uninstall the previous edition first to avoid leaving a backend behind.
3. Enable developer mode in Decky settings. Open **Developer → Install from ZIP**, select the file and review the prompt.
4. Open **… → Decky → Legion Power**. The UI follows Steam’s language, with English as the fallback.

## During play

**Hide “Slow Charger”** starts off on fresh installs. Turn it on to suppress the modal, including a manual opening from battery details. Low-battery notifications use a different path. Turning the switch off restores the dialog and pauses observation. Upgrades retain the 0.2/0.3 preference and counters when available.

**Limit charging to 80%** in Full reads the current Lenovo setting. Changing it requests conservation or normal mode. There is no adjustable percentage. If the device or control is unsupported, the switch is disabled.

The counter covers hidden dialog requests on the current SteamOS and Steam client build. Each request restarts the quiet period. After **14 calendar days, 15 observed connections and 20 hours on AC** without another request, the panel suggests trying the filter off. It never switches itself off based on those numbers. This is a usage hint, not proof of a fix. See [how observations work](docs/BUILD.md#observation).

## Remove or report a problem

If you want to change the charge limit, do so before removing Full. Uninstall through Decky settings. Restart Steam if a stale panel remains. The local counters may persist. To [report a compatibility issue](https://github.com/RDeckard/decky-legion-power/issues/new), include the edition, product code, SteamOS build, Steam client version, Decky version, dock and steps. Omit serial numbers, account IDs and private logs.

## Ideas for the Legion Go S

I love the Legion Go S and I’d be happy to add more features. [Suggest an improvement on GitHub](https://github.com/RDeckard/decky-legion-power/issues/new) and tell me when it would come in handy.

## License

[MIT](LICENSE) for Legion Power. Both editions bundle Decky API under [LGPL-2.1](licenses/LGPL-2.1.txt). The [notices and rebuild instructions](THIRD_PARTY.md) explain how to modify and relink it. Both ZIPs include corresponding source code.
