// Where someone starts with no study of their own: New study first, then the
// samples to look round, each opening as any study does.
import type { StudyView } from "@transit-agents/contracts";
import { studyColor } from "../map/views.ts";
import { LineIcon } from "./icons.tsx";

type Props = {
  samples: StudyView[];
  // Opens New study, giving the element to come back to. Left out when the viewer can't open one.
  onNew?: (from: HTMLElement) => void;
  onSelect: (id: string) => void;
};

export function Start({ samples, onNew, onSelect }: Props) {
  return (
    <div class="start-page">
      {onNew && (
        <button type="button" class="start-new" aria-haspopup="dialog" onClick={(event) => onNew(event.currentTarget)}>
          <LineIcon name="plus" size={20} />
          New study
        </button>
      )}
      {samples.length > 0 && (
        <section class="part" aria-labelledby="samples-title">
          <h2 id="samples-title">Samples</h2>
          <ul class="sample-list">
            {samples.map((study) => (
              <li key={study.id}>
                <a
                  href={`#${study.id}`}
                  onClick={(event) => {
                    event.preventDefault();
                    onSelect(study.id);
                  }}
                >
                  <span class="swatch" style={{ background: `#${studyColor(study.line)}` }} aria-hidden="true" />
                  <span class="name">{study.title}</span>
                  {study.brief && <span class="brief">{study.brief}</span>}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
