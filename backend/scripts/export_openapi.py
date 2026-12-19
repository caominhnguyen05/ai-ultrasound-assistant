"""Print the OpenAPI document: python scripts/export_openapi.py > ../frontend/openapi.json"""

import json
import sys

from app.core.config import Settings
from app.main import create_app

settings = Settings(database_url="postgresql+psycopg://u:p@127.0.0.1:1/none", _env_file=None)
sys.stdout.reconfigure(encoding="utf-8")
print(json.dumps(create_app(settings).openapi(), indent=2, ensure_ascii=False))
