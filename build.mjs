import {resolve} from "node:path";
import {build} from "esbuild";
import {readFileSync} from "node:fs";
const {name}=JSON.parse(readFileSync("plugin.json","utf8"));
const shims={
  "@decky/manifest":"export default "+JSON.stringify({name}),
  "@decky/ui":"export const {PanelSection,PanelSectionRow,ToggleField,DropdownItem,ButtonItem,Router,Navigation,showModal,ConfirmModal}=DFL",
  "react":"export const {useEffect,useState}=SP_REACT",
  "react/jsx-runtime":"export const {jsx,jsxs}=SP_JSX"
};
for (const full of [false,true]) {
  await build({
    entryPoints:["src/index.tsx"],bundle:true,format:"esm",platform:"browser",target:"es2020",
    outfile:full?"dist/index.js":"dist/filter.js",jsx:"automatic",minifySyntax:true,
    alias:{"@decky/api":resolve("vendor/decky-api/src/index.ts")},
    banner:{js:"/*! Legion Power © 2026 RDeckard (MIT). Includes @decky/api 1.1.3 by SteamDeckHomebrew Team (LGPL-2.1). See THIRD_PARTY.md and licenses/. */"},
    define:{WITH_CHARGE:String(full)},
    plugins:[{name:"decky-host",setup(b){
      b.onResolve({filter:/^(@decky\/(ui|manifest)|react(\/jsx-runtime)?)$/},
        ({path})=>({path,namespace:"decky"}));
      b.onLoad({filter:/.*/,namespace:"decky"},({path})=>({contents:shims[path]}));
    }}]
  });
}
