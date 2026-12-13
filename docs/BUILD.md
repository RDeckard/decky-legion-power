# Building Legion Power 0.5.0

Tested locally with Linux, Node 24.22.3, pnpm 11.25.0 and Python 3.14.4. Build as an ordinary user. No Steam installation or elevated privileges are needed.

~~~sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm audit
pnpm run package
(cd artifacts && sha256sum -c SHA256SUMS)
~~~

The package script type-checks, bundles both editions, runs the JS and Python tests, then assembles ZIPs with fixed timestamps and file modes. It checks each manifest, the Python file and the two backend method names. Use only the ZIPs in artifacts. A source folder contains main.py even though its default manifest has empty flags. Copying that folder into Decky is unsupported.

## Rebuilding with a modified Decky API

Extract licenses/CorrespondingSource.zip from an installable package or use the repository checkout. Run the install command above. Edit vendor/decky-api/src/index.ts or its sibling sources, keeping the loader interface compatible. Run pnpm run package again. The esbuild alias compiles this local source directly. The npm API package supplies type declarations during checking. The two archives include your modified sources. If distributing a modified library, document the changes and their dates in the affected files and preserve its license.

The build supplies the host React, JSX and Decky UI globals and bundles @decky/api. The version range stays below 1.2 because that release requests loader API 3 while Decky 3.3.1 provides API 2. Revisit this bound when changing the supported loader. See [third-party notices](../THIRD_PARTY.md).

## Observation

The panel uses Steam’s language setting, then its browser locale if unavailable, then English. See [Steam language codes](https://partner.steamgames.com/doc/store/localization/languages). Both Steam Spanish settings share one translation. Add new catalogs in src/locales, map them in src/language.js and test.mjs, and list them in package.py. Preserve interpolation keys.

The tracker reads Steam’s in-memory AC state every ten seconds. It credits transitions from unplugged to normal or slow AC. Normal-to-slow transitions never count as a new connection. Unknown states, initial samples and gaps longer than 25 seconds earn no AC time. Brief connections can be missed. The 14 days are calendar time, including days when the console is off. Clock changes and Steam API changes can affect the estimate. No direct battery sensor polling is involved.

## Hardware checklist before release

- Install Filter on a fresh profile. Confirm the warning is initially visible, one switch is present and the plugin has no Python backend. Test suppression and restoration with the same dock. Check low-battery notifications independently.
- Test Full on 83N6. Verify initial state against KDE. Under supervision, change and restore the original mode once and verify readback. Avoid rapid repeated changes.
- Test upgrades from 0.3.0, switching editions after uninstall, Steam restart, suspend/resume and each supported language. Verify progress persists and no hook remains after unloading.
- Test the unsupported-model and read-only cases. Check after any Steam update that AC state codes and the dialog route still match.
