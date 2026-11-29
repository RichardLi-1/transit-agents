// New study: a title and a line on what it asks. The service opens it, a visitor's
// in their own sandbox, and the display moves to it. A native modal dialog, so
// focus stays in it and Escape closes it.
import { useEffect, useRef, useState } from "preact/hooks";
import type { StudyView } from "@transit-agents/contracts";
import { api } from "../api.ts";
import { refusal } from "../notice.ts";
import { randomSuffix, studyIdFor } from "../studies.ts";

type Props = {
  open: boolean;
  // The ids the viewer can see, which a new one mustn't take.
  taken: string[];
  // A visitor's id gets a few random letters, so it's unlikely to meet one the shared record opens later.
  visitor: boolean;
  onClose: () => void;
  onOpened: (study: StudyView) => void;
};

export function NewStudy({ open, taken, visitor, onClose, onOpened }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      setTitle("");
      setBrief("");
      setError(null);
      element.showModal();
    }
    if (!open && element.open) element.close();
  }, [open]);

  const create = async (event: Event) => {
    event.preventDefault();
    const name = title.trim();
    if (sending || !name) return;
    setSending(true);
    setError(null);
    const id = studyIdFor(name, taken, visitor ? randomSuffix() : undefined);
    const response = await api("/v1/studies", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, title: name, brief: brief.trim() }),
    }).catch(() => undefined);
    setSending(false);
    if (response?.ok) return onOpened((await response.json()) as StudyView);
    setError((await refusal(response)) ?? "The study couldn't be opened. Try again.");
  };

  return (
    <dialog ref={dialog} class="card-dialog new-study" aria-labelledby="new-study-title" onClose={onClose}>
      <form onSubmit={create}>
        <h2 id="new-study-title">New study</h2>
        <label class="field">
          <span>Title</span>
          <input
            type="text"
            name="title"
            required
            maxLength={120}
            autocomplete="off"
            value={title}
            onInput={(event) => setTitle(event.currentTarget.value)}
          />
        </label>
        <label class="field">
          <span>Brief</span>
          <input
            type="text"
            name="brief"
            maxLength={2000}
            autocomplete="off"
            value={brief}
            onInput={(event) => setBrief(event.currentTarget.value)}
          />
        </label>
        {error && (
          <p class="field-error" role="alert">
            {error}
          </p>
        )}
        <div class="actions">
          <button type="button" class="quiet" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button type="submit" class="primary" aria-disabled={sending}>
            Create
          </button>
        </div>
      </form>
    </dialog>
  );
}
