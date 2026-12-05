"""The construction-scout skill: a scenario, never a plan, said first; its tool calls the
service's construction scout for the specialist's own study, only with the skill; its
quotes are on their pages; and the lead sends construction questions to it."""

import importlib.util
import os
import re
import unittest
import uuid
from unittest import mock

import lead
import skills
import specialists
from tests import support
from tests.support import AGENT, FakeGemini, reply
from tests.test_equity_analysis import spelled_out
from tests.test_skills import SOURCES, normalize


def setUpModule():
    support.service.start()


def load():
    spec = importlib.util.spec_from_file_location("construction_scout_tools", skills.SKILLS_DIR / "construction-scout" / "tools.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


TOOLS = {"list_datasets", "list_layers", "summarise_layer", "construction_scout"}

# The words the skill quotes, and the page each is on.
QUOTES = [
    ("ontario-line-pdbc-2020", 60, "Tail track may be provided for reversing and storing trains north of Science Centre station, aligned to protect for a possible northward future extension"),
    ("ontario-line-eiar-2022", 155, "The elevated guideway then travels north crossing from the west side to the east side of Don Mills Road to Science Centre Station"),
    ("ontario-line-eiar-2022", 155, "North of Science Centre Station, a crossover will be constructed for maintenance and emergency diversion purposes"),
    ("ontario-line-eiar-2022", 152, "The Gerrard portal will be excavated using an open cut method"),
    ("ontario-line-eiar-2022", 152, "The TBM launch site will be located at the Gerrard portal. TBM will excavate two twin tunnels from Gerrard portal to the Minton Place portal."),
    ("ontario-line-eiar-2022", 152, "Spoils will be conveyed from the tunnel portal and temporarily stored in the staging areas prior to daily removal"),
    ("ontario-line-eiar-2022", 156, "The TBM will be extracted through the Minton Place portal. Adjacent staging areas will be utilized to facilitate the extraction of the TBM."),
    ("ontario-line-eiar-2022", 157, "The portal face will be located on the southern valley wall of the Don Valley, north of the Minton Place/Hopedale Avenue intersection"),
    ("ontario-line-eiar-2022", 157, "The laydown and staging areas are proposed on the east of Don Mills Road to Gervais Drive, north of Eglinton Avenue East, south of Wynford Drive"),
    ("ontario-line-eiar-2022", 71, "Enclosed conveyors and drives"),
    ("ontario-line-eiar-2022", 71, "a minimum surface density (mass per unit of face area) of 20 kg/m2 (4 lb/ft2) or an acoustic performance of STC 32"),
    ("ontario-line-eiar-2022", 73, "Heavily-loaded trucks and equipment should be routed away from residential streets and vibration-sensitive sites"),
    ("ontario-line-ibc-2019", 84, "Tunnel boring machine launch sites need to be identified"),
    (
        "ontario-line-pdbc-2020",
        134,
        "Tunnels are likely to be constructed mostly using Tunnel Boring Machines (TBMs) but might also be built with a Sequential Excavation Mining (SEM) and open-cut construction methods",
    ),
    ("toronto-municipal-code-591", 6, "From 7 p.m. to 7 a.m. the next day, except until 9 a.m. on Saturdays; and/or"),
    ("toronto-municipal-code-591", 6, "All day on Sundays and statutory holidays."),
    ("toronto-municipal-code-591", 3, "conducted by the City, the Province of Ontario, the Government of Canada and any of its agencies or agents"),
    ("toronto-municipal-code-591", 13, "within a 120 metre radius of the activity at least 7 days prior"),
    (
        "ontario-line-eiar-2022",
        485,
        "Confirmation that Metrolinx is exempt from City of Toronto noise by-laws but will sequence construction activities and implement mitigation measures to reduce potential impacts caused by construction",
    ),
    (
        "ontario-line-eiar-2022",
        3,
        "The Project is being assessed in accordance with Ontario Regulation 341/20: Ontario Line Project (the Ontario Line Regulation) under the Environmental Assessment Act",
    ),
    ("ontario-line-eiar-2022", 91, "Metrolinx will consult with Toronto and Region Conservation Authority with respect to construction activities in regulated areas"),
]


class SkillTest(unittest.TestCase):
    def setUp(self):
        self.skill = skills.load_skill("construction-scout")

    def test_quotes_each_fact_from_its_page(self):
        body = normalize(self.skill.body)
        for source, page, quote in QUOTES:
            with self.subTest(quote=quote[:50]):
                self.assertIn(normalize(quote), body)
                self.assertIn(normalize(quote), normalize(SOURCES[source][page] + " " + SOURCES[source].get(page + 1, "")))

    def test_says_first_it_is_a_scenario_and_never_that_a_site_is_chosen(self):
        body = self.skill.body
        self.assertIn("**It is a scenario, not a plan.**", body)
        self.assertIn('Say so in the first sentence of anything you write about it, in plain words: "This is an illustrative scenario, not a Metrolinx or City plan."', body)
        self.assertIn('Never write that a site "is chosen"', body)
        self.assertIn("Never name a business or an owner.", body)
        self.assertIn("Never say which site, method or option is better.", body)
        self.assertLess(body.index("It is a scenario, not a plan."), body.index("## The tools"))

    def test_names_who_to_ask_only_where_a_page_does_and_no_owner(self):
        body = self.skill.body
        # Each contact, the page that names it, and the words on that page that do.
        for contact, cite, named in [
            ("Metrolinx engineering", "ontario-line-pdbc-2020 p. 60", "Science Centre station"),
            ("City of Toronto Engineering & Construction Services", "ontario-line-pdbc-2020 p. 134", "city infrastructure"),
            ("Toronto and Region Conservation Authority", "ontario-line-eiar-2022 p. 91", "Toronto and Region Conservation Authority"),
            ("Ministry of Transportation", "ontario-line-eiar-2022 p. 68", "Ministry of Transportation"),
            ("Municipal Licensing and Standards", "toronto-municipal-code-591 p. 3", "Municipal Licensing and Standards"),
        ]:
            with self.subTest(contact):
                self.assertRegex(body, rf"Contact: [^\n]*{re.escape(contact)} \({re.escape(cite)}\)")
                source, page = cite.split(" p. ")
                self.assertIn(normalize(named), normalize(SOURCES[source][int(page)]))
        self.assertIn("ask it as a question for the planner, such as a title search, and name no contact", body)

    def test_gives_the_scenarios_rules_without_a_page_and_says_it_doesnt_cost(self):
        body = self.skill.body
        self.assertIn("never with a page", body)
        self.assertIn("Cost is not estimated.", body)
        self.assertNotRegex(body, r"\bp\. 3-16\b")

    def test_says_when_another_skill_fits_better(self):
        for other in ("gis-analyst", "equity-analysis", "transit-cost-benchmark", "metrolinx-bca", "tpap-brief"):
            self.assertIn(other, self.skill.description)

    def test_the_cases_it_spells_out_are_dev(self):
        spelled_out(self, "construction-scout", {"build-006": r"Never write that a site \"is chosen\"", "build-008": r"Cost is not estimated"})

    def test_offers_construction_scout_and_the_layer_tools(self):
        script = load()
        self.assertEqual(set(script.SPECS), TOOLS)
        self.assertEqual(script.arguments("construction_scout", "s", {}), {"studyId": "s"})
        self.assertEqual(script.arguments("construction_scout", "s", {"option": "A"}), {"studyId": "s", "option": "A"})
        with self.assertRaisesRegex(ValueError, "^Unknown inputs: metres."):
            script.arguments("construction_scout", "s", {"metres": 400})
        for name in TOOLS:
            self.assertNotIn("studyId", script.parameters(name)["properties"], name)

    def test_the_lead_sends_construction_questions_to_it_and_says_scenario_first(self):
        self.assertIn("construction-scout for how the extension could be built as a tunnel", lead.INSTRUCTIONS)
        self.assertIn('the answer\'s first words say so, as "This is an illustrative scenario, not a Metrolinx or City plan."', lead.INSTRUCTIONS)
        self.assertIn("it never says a site is chosen", lead.INSTRUCTIONS)


class ServiceTest(unittest.IsolatedAsyncioTestCase):
    """The skill's tool on the real service, which refuses a study with no option A."""

    def setUp(self):
        self.study = f"cs-{uuid.uuid4().hex[:6]}"
        support.api("POST", "/v1/studies", {"id": self.study, "title": "Construction"}, token=AGENT)
        env = {"SPECIALIST_MODEL": "specialist-model", "SPECIALIST_CONCURRENCY": "2", "MAX_MODEL_CALLS": ""}
        self.enterContext(mock.patch.dict(os.environ, env))

    async def test_passes_on_the_services_refusal_for_a_study_with_no_option_a(self):
        async with support.session() as session:
            tools = {tool.name: tool.function for tool in specialists.script_tools(skills.load_skill("construction-scout"), session, self.study)}
            with self.assertRaisesRegex(ValueError, "no_alignment: The construction scout works on the study's alignment option A"):
                await tools["construction_scout"]()
            datasets = await tools["list_datasets"]()
        ids = {d["id"] for d in datasets["datasets"]}
        self.assertLessEqual({"osm-construction-corridor", "trca-regulated-area-corridor", "nrcan-cdem-don-mills"}, ids)

    async def test_a_specialist_gets_the_tool_only_with_the_skill(self):
        with_skill = FakeGemini(lambda request: reply(("list_datasets", {})) if request.turn == 0 else reply(text="Done."))
        async with support.session() as session:
            await specialists.run_specialist(session, with_skill, self.study, "Scout launch sites", "Scout them.", skill="construction-scout")
        self.assertLessEqual(TOOLS, with_skill.requests[0].tools)

        without = FakeGemini(lambda request: reply(("construction_scout", {})) if request.turn == 0 else reply(text="Done."))
        async with support.session() as session:
            await specialists.run_specialist(session, without, self.study, "Scout launch sites", "Scout them.")
        self.assertNotIn("construction_scout", without.requests[0].tools)


if __name__ == "__main__":
    unittest.main()
