// Every JSON report language. Imported by ./index.ts on Node and Workers; the bookmarklet build replaces this
// module with an empty one and loads the reader's language as a separate file (scripts/cli/build.mjs).
import de from "./locales/de.json";
import es from "./locales/es.json";
import fr from "./locales/fr.json";
import ko from "./locales/ko.json";
import ptBR from "./locales/pt-BR.json";
import zhTW from "./locales/zh-TW.json";
import it from "./locales/it.json";
import nl from "./locales/nl.json";
import pl from "./locales/pl.json";
import ru from "./locales/ru.json";
import tr from "./locales/tr.json";
import vi from "./locales/vi.json";
import id from "./locales/id.json";
import ar from "./locales/ar.json";

export const LOCALES = { "de": de, "es": es, "fr": fr, "ko": ko, "pt-BR": ptBR, "zh-TW": zhTW, "it": it, "nl": nl, "pl": pl, "ru": ru, "tr": tr, "vi": vi, "id": id, "ar": ar };
