# License and third-party notices

Legion Power's original code and documentation are copyright © 2026 RDeckard and released under the [MIT License](LICENSE). Third-party works retain their own licenses and notices.

## Decky API · LGPL-2.1

Both editions use and bundle **@decky/api 1.1.3** by the SteamDeckHomebrew Team. The library and its use are covered by the [GNU Lesser General Public License version 2.1](licenses/LGPL-2.1.txt). The library is provided without warranty, including any implied warranty of merchantability or fitness for a particular purpose. The MIT license does not replace the library's license.

The unmodified library sources, original license, declarations, package metadata and compiler configuration are in [vendor/decky-api](vendor/decky-api). They correspond to [loader-api commit d1b7f16](https://github.com/SteamDeckHomebrew/loader-api/tree/d1b7f16070777a0ada939cbacd3606eeba0574f5). The plugin builds directly from these TypeScript sources. The build supplies the plugin manifest and the host UI bindings.

Each installable ZIP produced here includes the complete buildable sources in **licenses/CorrespondingSource.zip**, including both editions, the library and build scripts. Extract that inner archive to a separate directory. Follow [docs/BUILD.md](docs/BUILD.md) inside it. Edit vendor/decky-api/src, then run pnpm run package to relink the plugin with your modified library. You may modify the application for your own use and reverse engineer it to debug such modifications. Preserve these notices and the complete source materials when redistributing the bundles.

## Host and build tools

[@decky/ui 5.0.4](https://www.npmjs.com/package/@decky/ui/v/5.0.4) by SteamDeckHomebrew Team, LGPL-2.1, supplies build-time types. Its implementation and React are provided by the host rather than copied into the plugin. The build tools are not distributed as executables in these ZIPs.
