"""Print the OpenAPI document: python scripts/export_openapi.py > ../frontend/openapi.json"""

import json
import sys

from app.core.config import Settings
from app.main import create_app

# No Auth0 values exist where the document is generated (CI, a laptop); the route list and schemas
# do not depend on the provider, so use the one that needs no configuration.
settings = Settings(
    database_url="postgresql+psycopg://u:p@127.0.0.1:1/none",
    auth_provider="disabled",
    _env_file=None,
)
sys.stdout.reconfigure(encoding="utf-8")
print(json.dumps(create_app(settings).openapi(), indent=2, ensure_ascii=False))
