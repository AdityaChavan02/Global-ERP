import { useEffect, useState } from "react";
import { getLang, LANGUAGES, onLang, savedLang, setLang, translate, type Lang } from "./engine";

/** EN | मरा | हिं. Choosing changes the whole app at once, then asks whether to keep it. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const [lang, show] = useState<Lang>(getLang());
  const [asking, setAsking] = useState(false);
  useEffect(() => onLang(() => show(getLang())), []);

  const choose = (next: Lang) => {
    if (next === lang) return;
    setLang(next);
    setAsking(next !== savedLang());
  };
  // The question is shown in the language just chosen.
  const say = (english: string) => translate(english, lang) ?? english;

  return (
    <div className={`relative ${className}`} translate="no">
      <div role="radiogroup" aria-label="Language" className="flex items-center rounded-full bg-muted p-0.5">
        {LANGUAGES.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={lang === l.id}
            title={l.name}
            onClick={() => choose(l.id)}
            className={`h-7 min-w-9 rounded-full px-2 text-[12px] font-bold transition-colors ${lang === l.id ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            {l.short}
          </button>
        ))}
      </div>
      {asking && (
        <div role="dialog" aria-label={say("Save this language?")} className="absolute right-0 top-10 z-[400] w-56 rounded-card border border-border bg-card p-3 shadow-overlay">
          <div className="mb-2 text-label font-semibold text-foreground">{say("Save this language?")}</div>
          <div className="flex gap-2">
            <button type="button" className="h-9 flex-1 rounded-field bg-primary text-label font-semibold text-primary-foreground" onClick={() => { setLang(lang, true); setAsking(false); }}>{say("Save")}</button>
            <button type="button" className="h-9 flex-1 rounded-field border border-border text-label text-foreground" onClick={() => setAsking(false)}>{say("Not now")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
