"""Menulis kontrak/openapi.json dari kode backend. Dijalankan setelah mengubah endpoint."""
import json
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.main import app  # noqa: E402

tujuan = BACKEND.parent / "kontrak" / "openapi.json"
tujuan.parent.mkdir(exist_ok=True)
tujuan.write_text(
    json.dumps(app.openapi(), ensure_ascii=False, indent=2, sort_keys=True) + "\n",
    encoding="utf-8",
)
print(f"Kontrak ditulis ke {tujuan}")
