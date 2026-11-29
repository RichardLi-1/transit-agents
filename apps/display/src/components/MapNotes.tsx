// Along the map's foot, on one line: what the study line's solid and dashed parts
// stand for, and the credits its data asks for. OpenStreetMap's stays in view, as
// its licence asks; the rest fold behind an i at the end, as map apps fold their
// attribution. The i unfolds every credit above it, each a link to its source, and
// folds them again, as Escape or a click elsewhere does.
import { useEffect, useRef, useState } from "preact/hooks";
import { foldCredits, type Credit } from "../map/credits.ts";
import { LineIcon } from "./icons.tsx";

type Props = {
  // What the line's solid and dashed parts stand for, where it has both.
  legend?: [solid: string, dashed: string];
  // The study line's colour, as hex without its #.
  color: string;
  credits: Credit[];
};

const glyph = { fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round" } as const;

export function MapNotes({ legend, color, credits }: Props) {
  const { all, shown, folded } = foldCredits(credits);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const notes = useRef<HTMLDivElement>(null);
  const unfolded = open && folded.length > 0;
  // Nothing left to unfold, as layers are hidden, folds the list for next time.
  useEffect(() => {
    if (!folded.length) setOpen(false);
  }, [folded.length]);
  useEffect(() => {
    if (!unfolded) return;
    const outside = (event: PointerEvent) => {
      if (!notes.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [unfolded]);
  if (!legend && !all.length) return null;
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    // A disclosure: the list follows its button in the tab order, and Escape folds it.
    <div ref={notes} class="map-notes-wrap" onKeyDown={(event) => event.key === "Escape" && unfolded && close()}>
      <div class={legend || shown.length ? "map-notes" : "map-notes lone"}>
        {legend && (
          <p class="key" style={{ "--line": `#${color}` }}>
            <span>
              <span class="swatch" aria-hidden="true" />
              <span class="sr-only">Solid line: </span>
              {legend[0]}
            </span>
            <span>
              <span class="swatch dashed" aria-hidden="true" />
              <span class="sr-only">Dashed line: </span>
              {legend[1]}
            </span>
          </p>
        )}
        {shown.map((credit) => (
          <a key={credit.text} class="credit" href={credit.url} target="_blank" rel="noopener noreferrer">
            {credit.text}
          </a>
        ))}
        {folded.length > 0 && (
          <button ref={button} type="button" class="credits-toggle" aria-label="Data credits" title="Data credits" aria-expanded={unfolded} aria-controls="map-credits" onClick={() => setOpen(!unfolded)}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" {...glyph} />
              <path d="M12 11v5.5" {...glyph} />
              <circle cx="12" cy="7.6" r="1.2" fill="currentColor" />
            </svg>
          </button>
        )}
      </div>
      {folded.length > 0 && (
        <div id="map-credits" class="popover credits-menu" hidden={!unfolded}>
          <p id="map-credits-head" class="head">
            Data credits
          </p>
          <ul aria-labelledby="map-credits-head">
            {all.map((credit) => (
              <li key={credit.text}>
                <a href={credit.url} target="_blank" rel="noopener noreferrer">
                  <span>
                    {credit.text}
                    <span class="sr-only">, opens in a new tab</span>
                  </span>
                  <LineIcon name="open" size={14} />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
