// The credits the map's data asks for, along its foot: OpenStreetMap's always in
// view, as its licence asks of a map drawn from its data; the rest folded behind a
// button, one click or keypress away, as map apps fold their attribution.

export type Credit = { text: string; url: string };

// Whether a credit stays in view while the others fold away.
export const staysShown = ({ text, url }: Credit) => /openstreetmap/i.test(text) || /^https:\/\/(www\.)?openstreetmap\.org\//i.test(url);

// The same credit, however its spaces or capitals fall.
const sameAs = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

// Each credit once, however many layers ask for it, in the order asked: all of
// them, as the folded list shows them; those that stay in view; and the rest.
export function foldCredits(credits: Credit[]): { all: Credit[]; shown: Credit[]; folded: Credit[] } {
  const seen = new Set<string>();
  const all = credits.filter(({ text }) => {
    const key = sameAs(text);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { all, shown: all.filter(staysShown), folded: all.filter((credit) => !staysShown(credit)) };
}
