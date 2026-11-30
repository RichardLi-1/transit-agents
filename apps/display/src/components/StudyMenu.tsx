// The study's name, at the top of the workspace, opens a menu of every study, the
// one shown ticked: the viewer's own, New study, then the samples. It works as a
// desktop menu does: up and down move along it, a letter jumps to a study, Enter
// opens one, and Escape closes it, giving focus back to the name.
import { useEffect, useRef, useState } from "preact/hooks";
import type { StudyView } from "@transit-agents/contracts";
import { studyColor } from "../map/views.ts";
import { isSample, ownStudies, stateOf } from "../studies.ts";
import { CheckIcon, LineIcon } from "./icons.tsx";

type Props = {
  studies: StudyView[];
  studyId: string | null;
  title: string;
  onSelect: (id: string) => void;
  // Opens New study, giving the element to come back to. Left out when the viewer can't open one.
  onNew?: (from: HTMLElement) => void;
};

const ITEMS = '[role^="menuitem"]';

function Item({ study, current, onPick }: { study: StudyView; current: boolean; onPick: (id: string) => void }) {
  return (
    <button type="button" role="menuitemradio" aria-checked={current} tabIndex={-1} onClick={() => onPick(study.id)}>
      <span class="swatch" style={{ background: `#${studyColor(study.line)}` }} aria-hidden="true" />
      <span class="words">
        <span class="name">{study.title}</span>
        <span class="state">{stateOf(study)}</span>
      </span>
      <span class="tick" aria-hidden="true">
        {current && <CheckIcon />}
      </span>
    </button>
  );
}

export function StudyMenu({ studies, studyId, title, onSelect, onNew }: Props) {
  const [open, setOpen] = useState(false);
  // Where focus lands as it opens: on the study shown, or on the last item, from the up arrow.
  const [from, setFrom] = useState<"current" | "last">("current");
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const own = ownStudies(studies);
  const samples = studies.filter(isSample);
  const items = () => [...(menu.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])];

  useEffect(() => {
    if (!open) return;
    const all = items();
    const landing = from === "last" ? all.at(-1) : (all.find((item) => item.getAttribute("aria-checked") === "true") ?? all[0]);
    landing?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    // In the capture phase, so a click the map or a pane keeps to itself still closes it.
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const pick = (id: string) => {
    onSelect(id);
    close();
  };
  const show = (at: "current" | "last") => {
    setFrom(at);
    setOpen(true);
  };

  const onButtonKey = (event: KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    show(event.key === "ArrowUp" ? "last" : "current");
  };

  const onMenuKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      return close();
    }
    // Tab leaves the menu, as it leaves any other, and closes it on the way.
    if (event.key === "Tab") return setOpen(false);
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLElement);
    let next: HTMLElement | undefined;
    if (event.key === "ArrowDown") next = all[(at + 1) % all.length];
    else if (event.key === "ArrowUp") next = all[(at - 1 + all.length) % all.length];
    else if (event.key === "Home") next = all[0];
    else if (event.key === "End") next = all.at(-1);
    else if (event.key.length === 1 && /\S/.test(event.key)) {
      const letter = event.key.toLowerCase();
      next = [...all.slice(at + 1), ...all.slice(0, at + 1)].find((item) => item.textContent?.trim().toLowerCase().startsWith(letter));
    }
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  // With nothing to list and nothing to open, the name is only a title.
  if (!studies.length && !onNew) {
    return (
      <h1 id="study-title">
        <span class="name">{title}</span>
      </h1>
    );
  }

  return (
    <>
      <h1 id="study-title">
        <button
          ref={button}
          type="button"
          class="study-switch"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls="study-menu"
          onClick={() => (open ? setOpen(false) : show("current"))}
          onKeyDown={onButtonKey}
        >
          <span class="name">{title}</span>
          <LineIcon name="chevron" size={16} />
        </button>
      </h1>
      <div id="study-menu" ref={menu} role="menu" aria-label="Studies" class="popover study-menu" hidden={!open} onKeyDown={onMenuKey}>
        {own.map((study) => (
          <Item key={study.id} study={study} current={study.id === studyId} onPick={pick} />
        ))}
        {onNew && (
          <button
            type="button"
            role="menuitem"
            class="new"
            tabIndex={-1}
            onClick={() => {
              setOpen(false);
              onNew(button.current as HTMLElement);
            }}
          >
            <LineIcon name="plus" size={18} />
            New study
          </button>
        )}
        {samples.length > 0 && (
          <div role="group" aria-label="Samples" class="samples">
            <span class="label" aria-hidden="true">
              Samples
            </span>
            {samples.map((study) => (
              <Item key={study.id} study={study} current={study.id === studyId} onPick={pick} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
