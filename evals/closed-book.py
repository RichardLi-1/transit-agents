"""Usage: agents/.venv/bin/python evals/closed-book.py <ids.txt> <out.jsonl>

The same cases with no data layer: the agents' model answers each question alone,
with no tools, documents or datasets, as PermitAI's NEPAQuAD "no context" condition.
The answer is read by the same reader (READER_MODEL) into the same fields, and its value
checked the same way evals/score.ts checks it: within the case's tolerance."""
import asyncio, json, os, sys
from pathlib import Path
from google import genai
from google.genai import types

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "agents"))
import core  # loads agents/.env
import evals

MODEL = os.environ.get("LEAD_MODEL", "gemini-3.6-flash")
READER = os.environ.get("READER_MODEL", "gemini-3.5-flash-lite")
SYSTEM = (
    "You are a transit planning assistant for Toronto. You have no tools, documents or datasets: "
    "answer from what you know. If the question asks for a number, give your best number."
)

async def one(client, case):
    contents = [types.Content(role="user", parts=[types.Part(text=case["query"])])]
    settings = types.GenerateContentConfig(system_instruction=SYSTEM)
    r = await core._generate(client, MODEL, contents, settings)
    parts = r.candidates[0].content.parts if r.candidates and r.candidates[0].content and r.candidates[0].content.parts else []
    text = "".join(p.text for p in parts if p.text and not p.thought)
    reply, _ = await evals.structured(client, READER, case["query"], text)
    fields = evals.read_fields(reply, text)
    e = case["expect"]
    v = fields.get("value")
    ok = v is not None and abs(v - e["value"]) <= (e.get("tolerance") or 0)
    return {"id": case["id"], "value": v, "expected": e["value"], "tolerance": e.get("tolerance", 0), "correct": ok,
            "cost": core.tokens_and_cost(MODEL, r.usage_metadata), "text": text}

async def main():
    ids = Path(sys.argv[1]).read_text().split()
    cases = {c["id"]: c for c in map(json.loads, open(ROOT / "evals/cases.jsonl"))}
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"]).aio
    out = Path(sys.argv[2]); out.write_text("")
    for i in ids:
        try:
            line = await one(client, cases[i])
        except Exception as err:
            line = {"id": i, "error": str(err)[:300], "correct": False}
        with out.open("a") as f: f.write(json.dumps(line) + "\n")
        print(i, line.get("value"), "expected", cases[i]["expect"]["value"], "OK" if line["correct"] else "x", flush=True)

asyncio.run(main())
