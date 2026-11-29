// The computer-use demos: old desktop software an agent works by sight, as a
// person would. Each opens in a window over the app, with New window beside its
// close button. Only the intersection simulator is served: the trip scheduler in
// apps/legacy-mock is opened from disk by agents/computer_use.py.
import { useEffect, useRef } from "preact/hooks";
import { LineIcon } from "./icons.tsx";

export type Demo = { id: string; title: string; detail: string; icon: string; src: string };

export const DEMOS: Demo[] = [
  { id: "simulator", title: "Intersection Simulator 4.2", detail: "Don Mills & Eglinton, sample data", icon: "simulator", src: "/simulator/" },
];

// The demo open in its window, at an address that may ask it to replay a run. A
// new key loads it afresh.
export type OpenDemo = { id: string; src: string; key: number };

export function Demos({ onOpen }: { onOpen: (id: string) => void }) {
  return (
    <div class="demos">
      <ul class="tiles">
        {DEMOS.map((demo) => (
          <li key={demo.id}>
            <button type="button" aria-haspopup="dialog" onClick={() => onOpen(demo.id)}>
              <span class="mark" aria-hidden="true">
                <LineIcon name={demo.icon} size={18} />
              </span>
              <span class="name">{demo.title}</span>
              <span class="brief">{demo.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// A native modal dialog, so focus stays in it and Escape closes it, unless the
// demo itself has the focus: Escape is then the demo's, as in its own window.
export function DemoWindow({ opened, onClose }: { opened: OpenDemo | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const from = useRef<HTMLElement | null>(null);
  const demo = opened ? DEMOS.find((d) => d.id === opened.id) : undefined;

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (opened && !element.open) {
      from.current = document.activeElement as HTMLElement | null;
      element.showModal();
    }
    if (!opened && element.open) element.close();
  }, [opened]);

  const close = () => dialog.current?.close();
  const closed = () => {
    onClose();
    if (from.current?.isConnected) from.current.focus();
  };

  return (
    <dialog ref={dialog} class="quicklook demo-window" aria-labelledby="demo-title" onClose={closed} onClick={(event) => event.target === dialog.current && close()}>
      {opened && demo && (
        <div class="sheet">
          <header>
            <h2 id="demo-title">
              {demo.title}
              <span class="place"> {demo.detail}</span>
            </h2>
            {/* Moves the demo to a window of its own, so it doesn't run twice. */}
            <a class="icon-link wide" href={opened.src} target="_blank" rel="noopener" onClick={close}>
              <LineIcon name="open" size={16} />
              New window
            </a>
            <button type="button" class="close" aria-label="Close" onClick={close}>
              ×
            </button>
          </header>
          <iframe key={opened.key} src={opened.src} title={demo.title} />
        </div>
      )}
    </dialog>
  );
}
