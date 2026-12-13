"""Produce two mutually exclusive, deterministic local Decky packages."""
import hashlib
from io import BytesIO
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo

pkg = json.loads(Path("package.json").read_text())
manifest = json.loads(Path("plugin.json").read_text())
assert manifest["flags"] == []
version = pkg["version"]
out = Path("artifacts")
out.mkdir(exist_ok=True)
def put(archive, name, data):
    info = ZipInfo(name)
    info.external_attr = 0o100644 << 16
    archive.writestr(info, data)


# Keep the sources inert, separate from Decky's executable plugin files.
# Only include reviewed build inputs, never a recursive checkout or local metadata.
inputs = """
LICENSE THIRD_PARTY.md licenses/LGPL-2.1.txt docs/BUILD.md docs/images/full-en.png
README.md README.fr.md CHANGELOG.md SECURITY.md
main.py package.py build.mjs package.json plugin.json pnpm-lock.yaml tsconfig.json
test.mjs test.py src/filter.js src/index.tsx src/language.js src/observation.js
src/tracker.ts src/signals.js src/downloads.js src/screen.tsx display.py src/locales/en.js src/locales/fr.js src/locales/de.js src/locales/es.js
src/locales/it.js src/locales/pt.js src/locales/pt-BR.js src/locales/ja.js
src/locales/ko.js src/locales/zh-Hans.js src/locales/zh-Hant.js
vendor/decky-api/LICENSE vendor/decky-api/README.md vendor/decky-api/package.json
vendor/decky-api/tsconfig.json vendor/decky-api/global.d.ts
vendor/decky-api/src/index.ts vendor/decky-api/src/types.ts vendor/decky-api/src/types.d.ts
""".split()
source = BytesIO()
with ZipFile(source, "w") as archive:
    for name in sorted(inputs):
        put(archive, name, Path(name).read_bytes())
sums = []
for edition in ["Filter", "Full"]:
    full = edition == "Full"
    meta = dict(manifest)
    if full:
        meta["flags"] = ["root"]
        meta["publish"] = {"tags": ["battery"], "description": "Charger alerts, conservation, profiles and display-off downloads on Lenovo 83N6 (root)."}
    files = {
        "plugin.json": json.dumps(meta, indent=2).encode(),
        "package.json": json.dumps({k: pkg[k] for k in ("name", "version", "type", "private", "license", "author")}).encode(),
        "dist/index.js": Path("dist/index.js" if full else "dist/filter.js").read_bytes(),
        "LICENSE": Path("LICENSE").read_bytes(),
        "licenses/CorrespondingSource.zip": source.getvalue(),
        "licenses/LGPL-2.1.txt": Path("licenses/LGPL-2.1.txt").read_bytes(),
        "THIRD_PARTY.md": Path("THIRD_PARTY.md").read_bytes(),
    }
    if full:
        files["main.py"] = Path("main.py").read_bytes()
        files["display.py"] = Path("display.py").read_bytes()
    target = out / f"LegionPower-{edition}-{version}.zip"
    with ZipFile(target, "w") as archive:
        for name, data in files.items():
            put(archive, "LegionPower/" + name, data)
    with ZipFile(target) as archive:
        assert archive.testzip() is None
        assert ("LegionPower/display.py" in archive.namelist()) == full
        assert ("LegionPower/main.py" in archive.namelist()) == full
        assert json.loads(archive.read("LegionPower/plugin.json"))["flags"] == (["root"] if full else [])
        for method in (b'"set_limit"', b'"charge_status"', b'"display_session"', b'"power_profile"'):
            assert (method in archive.read("LegionPower/dist/index.js")) == full
    sums.append(hashlib.sha256(target.read_bytes()).hexdigest() + "  " + target.name)
(out / "SHA256SUMS").write_text("\n".join(sums)+"\n")
print(*sums,sep="\n")
