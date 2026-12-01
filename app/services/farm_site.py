import json
from pathlib import Path

SITE = json.loads(Path(__file__).with_name("farm_site.json").read_text(encoding="utf-8"))
