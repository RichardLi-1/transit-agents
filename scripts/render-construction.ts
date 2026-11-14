// One illustrative render for each step of the construction scout's scenario, from
// Gemini's image model over REST, as municipal-agents' construction lens made its own
// (lenses/construction/render.ts). The model and its price are the media agent's
// (agents/media.py: gemini-3.1-flash-image, about US$0.067 an image at 1K).
//
//   node --env-file=agents/.env scripts/render-construction.ts [stepId ...]
//
// Writes apps/display/public/construction/<step>-<hash>.jpg (made 1600 px wide and
// under 350 KB with macOS sips) and renders.json beside them: each step's file,
// prompt, model and cost. A step that already has a render is skipped, so a second
// run spends nothing. Spend stops at CAP_USD for all of them. The key comes from
// GEMINI_API_KEY and is never printed.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OUT = join(import.meta.dirname, "../apps/display/public/construction");
const MANIFEST = join(OUT, "renders.json");
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
export const MODEL = "gemini-3.1-flash-image";
export const PRICE_USD = 0.067;
export const CAP_USD = 0.6;
const MAX_BYTES = 350 * 1024;

export const STYLE =
  "Illustration in the clean, smooth style transit agencies and engineering consultancies use on public information boards: " +
  "soft natural daylight, gentle shadows, realistic proportions and accurate construction equipment, calm muted colours with a few safety-orange and blue accents, tidy and believable, " +
  "not fantasy, not dramatic, not an AI-art look, no lens flare. Setting: Don Mills in north Toronto, Ontario, Canada, in late autumn: a wide suburban arterial road with concrete curbs and tall streetlights, " +
  "mid-century modernist low-rise office and industrial buildings, slab apartment towers set back on lawns, surface parking lots, mature maples and oaks with orange and bare branches. " +
  "Workers wear hard hats and high-visibility vests and are small in the frame, with no faces in close-up. " +
  "Absolutely no text, no letters, no numbers, no signs with words, no logos, no agency branding, no watermarks. Wide 16:9 composition.";

export const PROMPTS: Record<string, string> = {
  investigate:
    "Scene: a geotechnical investigation for a future subway tunnel. A white truck-mounted drill rig with its mast raised drills a borehole in a coned-off curb lane of a wide six-lane suburban arterial road, " +
    "with a concrete highway overpass carrying a busy freeway in the distance. A small track-mounted drill rig works on the grassy boulevard. Two workers lay soil cores in long wooden core boxes on a pickup's tailgate. " +
    "Orange cones and a lane-closure arrow board trailer. Eye-level view from the sidewalk.",
  "set-up":
    "Scene: a large paved surface parking lot beside mid-century modern low-rise office buildings being turned into a tunnel work site. Tall plain grey acoustic hoarding panels form the site fence, " +
    "two-storey stacked site office trailers, a truck wheel-wash bay at the gate, a mini excavator digging a shallow trench to move a buried utility line with orange pipe stacked beside it, " +
    "concrete barriers shifting traffic lanes on the arterial road beside the lot. Elevated three-quarter view from about 30 metres up.",
  portal:
    "Scene: an open-cut tunnel portal being dug in a fenced work site beside a suburban arterial road. A long rectangular excavation steps down into the ground, about 24 m wide and 22 m deep at its far end, " +
    "its walls a row of interlocking round concrete secant piles braced by horizontal steel walers and big tubular steel struts. In the background an elevated concrete light-metro guideway on round columns ends at a buffer stop. " +
    "An excavator works at the bottom, a long-reach clamshell lifts soil out, dewatering pumps and a water treatment tank sit at the edge, dump trucks wait at the gate. Aerial three-quarter view looking down into the portal.",
  launch:
    "Scene: tunnel boring machine assembly. A large crawler crane lowers the round steel cutterhead of an earth pressure balance tunnel boring machine, about 6.5 m across and covered in disc cutters, " +
    "into a deep rectangular launch box. A yellow gantry crane on rails spans the box. On the box floor the cylindrical steel shield sits on a launch cradle facing a reinforced tunnel eye in the wall. " +
    "Neat stacks of curved precast concrete tunnel lining segments wait in the yard. Elevated view from the edge of the box, late morning light.",
  bore:
    "Scene: a clean technical cutaway illustration. The top third shows the ground surface: a suburban arterial road with cars and trees, and a wooded river valley crossed by a road bridge, with a freeway overpass beyond. " +
    "The lower two thirds show a cross-section of the earth in layered glacial soils (sandy silt, clay till, gravel) in muted earth tones, the ground dipping into the valley. " +
    "Deep below, two parallel round tunnels run side by side, deepest under the valley; in each a tunnel boring machine advances, one slightly ahead of the other, " +
    "the finished tunnel behind each lined with grey precast concrete rings, a conveyor belt carrying soil back. Side-on view, crisp and diagrammatic, with no labels.",
  breakthrough:
    "Scene: the breakthrough inside a deep rectangular concrete reception shaft with straight vertical walls. The round cutterhead of a tunnel boring machine pushes through the flat end wall, " +
    "a little dust and broken concrete falling onto a steel receiving cradle on the shaft floor. Beside it, the round opening of the first finished tunnel, lined with grey precast concrete rings. " +
    "A few workers in hard hats watch from a steel platform at a safe distance. At the top of the shaft a yellow gantry crane spans the opening against a pale blue sky. View from the shaft floor.",
  restore:
    "Scene: the same suburban corner a few years later, finished. A small modern station entrance and ventilation building in pale brick and glass with a green roof stands where the work site was, " +
    "with new paving, planted young trees, bike racks and a restored parking lot. A city bus passes on the tree-lined arterial road. People walk and cycle on a wide sidewalk. Warm late-afternoon light. Eye-level view.",
};

type Manifest = Record<string, { file: string; prompt: string; model: string; usd: number; at: string }>;
const read = (): Manifest => (existsSync(MANIFEST) ? (JSON.parse(readFileSync(MANIFEST, "utf8")) as Manifest) : {});
const spent = (m: Manifest) => Object.values(m).reduce((sum, r) => sum + r.usd, 0);

async function generate(prompt: string): Promise<Buffer> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set (run with node --env-file=agents/.env)");
  const response = await fetch(`${ENDPOINT}/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "16:9", imageSize: "1K" } },
    }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${MODEL}: HTTP ${response.status} ${text.slice(0, 300).replaceAll(key, "[key]")}`);
  const data = JSON.parse(text) as { candidates?: { finishReason?: string; content?: { parts?: { inlineData?: { data?: string } }[] } }[] };
  const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) throw new Error(`${MODEL}: no image in the response (${data.candidates?.[0]?.finishReason ?? "?"})`);
  return Buffer.from(part.inlineData.data, "base64");
}

// 1600 px wide, as JPEG, stepping the quality down until it is under 350 KB.
function toJpeg(src: string, dst: string) {
  for (const q of [82, 74, 66, 58, 50]) {
    execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", String(q), "--resampleWidth", "1600", src, "--out", dst], { stdio: "ignore" });
    if (statSync(dst).size <= MAX_BYTES) return;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const asked = process.argv.slice(2);
  const steps = asked.length ? asked : Object.keys(PROMPTS);
  mkdirSync(OUT, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), "construction-render-"));
  try {
    // One at a time, so the spend is counted before the next image is asked for.
    for (const step of steps) {
      const manifest = read();
      if (manifest[step] && existsSync(join(OUT, manifest[step].file))) {
        console.log(`${step}: already made (${manifest[step].file})`);
        continue;
      }
      if (!PROMPTS[step]) throw new Error(`No prompt for step ${step}`);
      if (spent(manifest) + PRICE_USD > CAP_USD) {
        console.log(`${step}: skipped, the cap of $${CAP_USD} would be passed ($${spent(manifest).toFixed(3)} spent)`);
        continue;
      }
      const prompt = `${PROMPTS[step]} ${STYLE}`;
      try {
        const png = await generate(prompt);
        const hash = createHash("sha256").update(png).digest("hex").slice(0, 8);
        const raw = join(work, `${step}.png`);
        writeFileSync(raw, png);
        const file = `${step}-${hash}.jpg`;
        toJpeg(raw, join(OUT, file));
        manifest[step] = { file, prompt, model: MODEL, usd: PRICE_USD, at: new Date().toISOString() };
        writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
        console.log(`${step}: ${file} (~$${PRICE_USD}; ~$${spent(manifest).toFixed(3)} in all)`);
      } catch (error) {
        // A refused or failed call: stop, rather than spend on the rest blind.
        console.error(`${step}: ${String(error).slice(0, 400)}`);
        process.exitCode = 1;
        break;
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  console.log(`Spent ~$${spent(read()).toFixed(3)} of $${CAP_USD}`);
}
