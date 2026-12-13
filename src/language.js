import en from "./locales/en.js";
import fr from "./locales/fr.js";
import de from "./locales/de.js";
import es from "./locales/es.js";
import it from "./locales/it.js";
import pt from "./locales/pt.js";
import br from "./locales/pt-BR.js";
import ja from "./locales/ja.js";
import ko from "./locales/ko.js";
import hans from "./locales/zh-Hans.js";
import hant from "./locales/zh-Hant.js";

// Steam API names plus browser locale fallback.
const byName = new Map(Object.entries({
  english:en, french:fr, german:de, spanish:es, latam:es, italian:it,
  portuguese:pt, brazilian:br, japanese:ja, koreana:ko, korean:ko,
  schinese:hans, tchinese:hant, en,fr,de,es,it,pt,ja,ko
}));

export function messages(language) {
  const [base,...tags]=String(language??"").trim().toLowerCase().replaceAll("_","-").split("-");
  if(base==="pt" && tags.includes("br")) return br;
  if(base==="zh") {
    if(tags.includes("hans")) return hans;
    return tags.some(tag=>["hant","tw","hk","mo"].includes(tag)) ? hant : hans;
  }
  return byName.get(base) ?? en;
}

export async function resolveMessages(client, fallback) {
  try {
    const language=await client?.Settings?.GetCurrentLanguage?.();
    if (language) return messages(language);
  } catch { /* Older clients may lack a working settings bridge. */ }
  return messages(fallback);
}
