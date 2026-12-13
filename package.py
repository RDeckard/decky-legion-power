"""Produce one deterministic, unprivileged Decky package."""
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
main.py charge.py package.py build.mjs package.json plugin.json pnpm-lock.yaml tsconfig.json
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

files = {
    "plugin.json": json.dumps(manifest, indent=2).encode(),
    "package.json": json.dumps({k: pkg[k] for k in (
        "name", "version", "type", "private", "license", "author", "repository")}).encode(),
    "dist/index.js": Path("dist/index.js").read_bytes(),
    "LICENSE": Path("LICENSE").read_bytes(),
    "licenses/CorrespondingSource.zip": source.getvalue(),
    "licenses/LGPL-2.1.txt": Path("licenses/LGPL-2.1.txt").read_bytes(),
    "THIRD_PARTY.md": Path("THIRD_PARTY.md").read_bytes(),
}
for name in ("main.py", "charge.py", "display.py"):
    files[name] = Path(name).read_bytes()

target = out / f"LegionPower-{version}.zip"
with ZipFile(target, "w") as archive:
    for name, data in files.items():
        put(archive, "LegionPower/" + name, data)
with ZipFile(target) as archive:
    assert archive.testzip() is None
    assert set(archive.namelist()) == {"LegionPower/" + name for name in files}
    assert json.loads(archive.read("LegionPower/plugin.json"))["flags"] == []
    assert json.loads(archive.read("LegionPower/package.json"))["version"] == version
    for method in (b'"set_limit"', b'"charge_status"', b'"display_session"', b'"power_profile"'):
        assert method in archive.read("LegionPower/dist/index.js")
    with ZipFile(BytesIO(archive.read("LegionPower/licenses/CorrespondingSource.zip"))) as src:
        assert src.testzip() is None
        for name in ("main.py", "charge.py", "display.py"):
            assert src.read(name) == archive.read("LegionPower/" + name)

digest = hashlib.sha256(target.read_bytes()).hexdigest() + "  " + target.name
(out / "SHA256SUMS").write_text(digest + "\n")
print(digest)
