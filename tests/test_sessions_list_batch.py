"""GET /sessions signs every thumbnail in one Storage request, not one request per session.

Sessions used to wait on a round trip to Storage for each saved session's thumbnail link. Now the
links come from one create_signed_urls call, in the sessions' order; any the batch misses are still
signed one by one.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from unittest.mock import MagicMock

import pytest

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "backend"))

os.environ.setdefault("SUPABASE_URL", "https://test.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key")

USER = {"id": "user-uuid", "email": "u@test.com"}
ROWS = [
    {"id": "s3", "title": "Three", "created_at": "2026-12-03T10:00:00Z", "overall_score": 90, "thumb_path": "user-uuid/s3.jpg"},
    {"id": "s2", "title": "Two", "created_at": "2026-12-02T10:00:00Z", "overall_score": None, "thumb_path": None},
    {"id": "s1", "title": "One", "created_at": "2026-12-01T10:00:00Z", "overall_score": 80, "thumb_path": "user-uuid/s1.jpg"},
]


def _supabase(batch):
    result = MagicMock()
    result.data = ROWS
    chain = MagicMock()
    chain.select.return_value = chain
    chain.eq.return_value = chain
    chain.order.return_value = chain
    chain.execute.return_value = result
    mock = MagicMock()
    mock.table.return_value = chain
    bucket = mock.storage.from_.return_value
    bucket.create_signed_urls.side_effect = batch
    bucket.create_signed_url.side_effect = lambda path, ttl: {"signedURL": f"https://one/{path}"}
    return mock


@pytest.fixture()
def call():
    from fastapi.testclient import TestClient
    from main import app
    from core.auth import _admin_client, get_current_user

    def run(mock):
        app.dependency_overrides[get_current_user] = lambda: USER
        app.dependency_overrides[_admin_client] = lambda: mock
        try:
            return TestClient(app).get("/sessions", headers={"Authorization": "Bearer x"})
        finally:
            app.dependency_overrides.clear()

    return run


def test_one_storage_request_for_all_thumbnails(call):
    mock = _supabase(lambda paths, ttl: [{"path": p, "signedURL": f"https://batch/{p}", "error": None} for p in reversed(paths)])
    res = call(mock)
    assert res.status_code == 200
    body = res.json()
    assert [s["id"] for s in body] == ["s3", "s2", "s1"]
    assert [s["thumb_url"] for s in body] == ["https://batch/user-uuid/s3.jpg", None, "https://batch/user-uuid/s1.jpg"]
    assert all("thumb_path" not in s for s in body)
    bucket = mock.storage.from_.return_value
    bucket.create_signed_urls.assert_called_once()
    assert bucket.create_signed_urls.call_args.args[0] == ["user-uuid/s3.jpg", "user-uuid/s1.jpg"]
    bucket.create_signed_url.assert_not_called()


def test_falls_back_to_one_by_one_when_the_batch_fails(call):
    def broken(paths, ttl):
        raise RuntimeError("storage down")

    res = call(_supabase(broken))
    assert res.status_code == 200
    assert [s["thumb_url"] for s in res.json()] == ["https://one/user-uuid/s3.jpg", None, "https://one/user-uuid/s1.jpg"]
