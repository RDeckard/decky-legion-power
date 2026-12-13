import en from "./locales/en.js";
import fr from "./locales/fr.js";

export function messages(language) {
  return /^(french|fr(?:[-_].+)?)$/i.test(String(language ?? "")) ? fr : en;
}

export async function resolveMessages(client, fallback) {
  try {
    const language=await client?.Settings?.GetCurrentLanguage?.();
    if (language) return messages(language);
  } catch { /* Older clients may lack a working settings bridge. */ }
  return messages(fallback);
}
