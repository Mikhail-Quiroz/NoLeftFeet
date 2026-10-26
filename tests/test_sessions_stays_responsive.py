"""POST /sessions must not freeze the server while it stores a video.

The Supabase client is synchronous. Called from an async route it ran on the event loop, so while a
long video went up to Storage the server answered nothing else. On Render that failed its health
checks: Render stopped routing traffic to it (the Sessions page read "Failed to fetch") and then
restarted it, mid-save ("Not saved"). Here Storage (mocked) takes 2 seconds to take the video, and
/health must still answer at once.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import time
from pathlib import Path
from unittest.mock import MagicMock

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "backend"))

os.environ.setdefault("SUPABASE_URL", "https://test.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key")

USER = {"id": "user-a-uuid", "email": "a@test.com"}
REPORT = {"version": 2, "duration_s": 85.0, "overall_score": 90, "moves": [{"label": "Arabesque"}]}
UPLOAD_S = 2.0


def test_health_answers_while_a_video_uploads(monkeypatch):
    import httpx
    from main import app
    from core.auth import _admin_client, get_current_user
    from core.config import settings

    monkeypatch.setattr(settings, "local_mode", False)
    supabase = MagicMock()
    supabase.storage.from_.return_value.upload.side_effect = lambda *a, **k: time.sleep(UPLOAD_S)
    supabase.table.return_value.select.return_value.eq.return_value.execute.return_value.data = []
    app.dependency_overrides[get_current_user] = lambda: USER
    app.dependency_overrides[_admin_client] = lambda: supabase

    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            t0 = time.perf_counter()
            save = asyncio.create_task(client.post(
                "/sessions",
                files={"video": ("clip.mp4", b"\x00\x00\x00\x18ftypmp42video-bytes", "video/mp4")},
                data={"report": json.dumps(REPORT)},
            ))
            await asyncio.sleep(0.3)   # the save is storing the video now
            health = await client.get("/health")
            health_at = time.perf_counter() - t0
            saved = await save
            return health, health_at, saved, time.perf_counter() - t0

    try:
        health, health_at, saved, saved_at = asyncio.run(run())
    finally:
        app.dependency_overrides.clear()

    assert saved.status_code == 200, saved.text
    assert health.status_code == 200
    # Blocked, /health answers only once the upload is done (about 2 s in).
    assert health_at < 1.0, f"/health answered {health_at:.2f} s in, the save {saved_at:.2f} s in"
