"""construction-scout's tools: an illustrative construction scenario, worked out by the service.

The specialist gets construction_scout, which computes a tunnel scenario for the Don
Mills extension's alignment option A from open data and saves it as map layers on the
study, and gis-analyst's tools to read the study's layers and the datasets. The service
does the geometry and every number; the model reads the results and computes nothing.
Ported from municipal-agents' construction scout.
"""

import importlib.util
from pathlib import Path
from typing import Any


def _gis_analyst() -> Any:
    """gis-analyst's tools.py, whose specs and plumbing these tools share."""
    path = Path(__file__).resolve().parent.parent / "gis-analyst" / "tools.py"
    spec = importlib.util.spec_from_file_location("skill_gis_analyst_shared", path)
    if spec is None or spec.loader is None:
        raise ImportError(f"can't load {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


GIS = _gis_analyst()
BASE = ("list_datasets", "list_layers", "summarise_layer")

SPECS: dict[str, tuple[str, dict[str, Any]]] = {name: GIS.SPECS[name] for name in BASE} | {
    "construction_scout": (
        "An illustrative scenario, never a plan, for building the study's alignment option A (Don Mills Road) as a "
        "twin-bore tunnel: candidate launch, reception and laydown sites scored out of 100 by stated weights, with "
        "reasons and concerns; the bores' length and depth under the crossings; boreholes and cross-passages; seven "
        "construction steps with durations and what residents would notice; spoil, trucks and the Noise By-law; limits "
        "and references. Saves seven layers on the study's map and records the main numbers as figures. Call it first.",
        {"option": {"type": "string", "enum": ["A"], "description": "The alignment option to tunnel: A, the study's own along Don Mills Road"}},
    ),
}
REQUIRED = {name: GIS.REQUIRED[name] for name in BASE if name in GIS.REQUIRED}


def parameters(name: str) -> dict[str, Any]:
    return GIS.parameters(name, SPECS, REQUIRED)


def arguments(name: str, study: str, given: dict[str, Any]) -> dict[str, Any]:
    """The service tool's arguments: the model's, checked, in this run's study."""
    return GIS.arguments(name, study, given, SPECS, REQUIRED)


def tools(session: Any, study: str) -> list[Any]:
    """This skill's tools, for a specialist working on this study."""
    return GIS.tools(session, study, SPECS, REQUIRED)
