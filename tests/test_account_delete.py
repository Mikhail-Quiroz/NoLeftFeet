"""DELETE /account: a user deletes their account and everything saved in it.

The App Store requires account deletion inside the app. In local mode the user's sessions and their
folders go and another user's stay; against Supabase (mocked) every saved file, every row and then
the user are deleted, in an order the foreign keys allow, and only ever the caller's own.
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

USER = {"id": "user-a-uuid", "email": "a@test.com"}


def _override(app, user: dict, supabase_mock: MagicMock) -> None:
    from core.auth import _admin_client, get_current_user

    async def fake_user():
        return user

    app.dependency_overrides[get_current_user] = fake_user
    app.dependency_overrides[_admin_client] = lambda: supabase_mock


# ── Local mode ───────────────────────────────────────────────────────────────

@pytest.fixture()
def local(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    from main import app
    from core import local_store
    from core.config import settings
    from routers import sessions as sessions_router

    monkeypatch.setattr(settings, "local_mode", True)
    monkeypatch.setattr(sessions_router, "JOB_RESULTS_DIR", tmp_path)
    monkeypatch.setattr(local_store, "JOB_RESULTS_DIR", tmp_path)
    monkeypatch.setattr(local_store, "_INDEX_FILE", tmp_path / "sessions_index.json")
    _override(app, USER, MagicMock())
    yield TestClient(app, raise_server_exceptions=False), tmp_path
    app.dependency_overrides.clear()


def test_local_delete_removes_only_the_users_sessions(local):
    from core import local_store

    client, root = local
    for sid, owner in [("s-mine-1", USER["id"]), ("s-mine-2", USER["id"]), ("s-theirs", "user-b-uuid")]:
        (root / sid).mkdir()
        (root / sid / "report.json").write_text("{}", encoding="utf-8")
        local_store.add_session({"id": sid, "user_id": owner, "title": sid})

    resp = client.delete("/account")

    assert resp.status_code == 200, resp.text
    assert [e["id"] for e in local_store.list_sessions(USER["id"])] == []
    assert [e["id"] for e in local_store.list_sessions("user-b-uuid")] == ["s-theirs"]
    assert not (root / "s-mine-1").exists() and not (root / "s-mine-2").exists()
    assert (root / "s-theirs" / "report.json").exists()


# ── Supabase (mocked) ────────────────────────────────────────────────────────

ROWS = [
    {"video_path": "user-a-uuid/s1.mp4", "thumb_path": "user-a-uuid/s1.jpg"},
    {"video_path": None, "thumb_path": None},  # a live session saved without a reel
]
LISTED = {
    "videos": [{"name": "s1.mp4"}, {"name": "s1.pose.json.gz"}, {"name": "orphan.webm"}],
    "thumbs": [{"name": "s1.jpg"}],
}


def _mock_supabase(events: list[str], fail_user_delete: bool = False) -> MagicMock:
    """Tables, buckets and the admin API, each call recorded in `events` in the order made."""
    mock = MagicMock()
    tables: dict[str, MagicMock] = {}

    def table(name: str) -> MagicMock:
        if name not in tables:
            chain = MagicMock()
            chain.select.return_value = chain
            chain.eq.side_effect = lambda col, val, n=name: (events.append(f"{n}.eq({col}={val})"), chain)[1]
            chain.execute.return_value = MagicMock(data=ROWS if name == "sessions" else [])
            deleting = MagicMock()
            deleting.eq.side_effect = lambda col, val, n=name: (events.append(f"{n}.delete where {col}={val}"), deleting)[1]
            deleting.execute.return_value = MagicMock(data=[])
            chain.delete.return_value = deleting
            tables[name] = chain
        return tables[name]

    buckets: dict[str, MagicMock] = {}

    def bucket(name: str) -> MagicMock:
        if name not in buckets:
            b = MagicMock()
            b.list.side_effect = lambda path, opts, n=name: (events.append(f"{n}.list({path})"), LISTED[n])[1]
            b.remove.side_effect = lambda paths, n=name: events.append(f"{n}.remove({','.join(paths)})")
            buckets[name] = b
        return buckets[name]

    def delete_user(uid: str) -> None:
        if fail_user_delete:
            raise RuntimeError("auth service down")
        events.append(f"auth.delete_user({uid})")

    mock.table.side_effect = table
    mock.storage.from_.side_effect = bucket
    mock.auth.admin.delete_user.side_effect = delete_user
    return mock


@pytest.fixture()
def cloud(monkeypatch):
    from fastapi.testclient import TestClient
    from main import app
    from core.config import settings

    monkeypatch.setattr(settings, "local_mode", False)
    yield app, TestClient(app, raise_server_exceptions=False)
    app.dependency_overrides.clear()


def test_every_file_row_and_the_user_are_deleted_in_order(cloud):
    app, client = cloud
    events: list[str] = []
    _override(app, USER, _mock_supabase(events))

    resp = client.delete("/account")

    assert resp.status_code == 200, resp.text
    # The files a session points at and everything in the user's folders, the orphan included.
    assert "videos.remove(user-a-uuid/orphan.webm,user-a-uuid/s1.mp4,user-a-uuid/s1.pose.json.gz)" in events
    assert "thumbs.remove(user-a-uuid/s1.jpg)" in events
    # Rows before the user (their foreign keys have no ON DELETE action), jobs before sessions.
    order = [e for e in events if "delete" in e]
    assert order == [
        "jobs.delete where user_id=user-a-uuid",
        "sessions.delete where user_id=user-a-uuid",
        "auth.delete_user(user-a-uuid)",
    ]
    # Never anyone else's: every filter is on the caller's own id.
    assert all("user-a-uuid" in e for e in events if ".eq(" in e or "where" in e or ".list(" in e)


def test_a_failed_user_delete_is_reported(cloud):
    app, client = cloud
    events: list[str] = []
    _override(app, USER, _mock_supabase(events, fail_user_delete=True))

    resp = client.delete("/account")

    assert resp.status_code == 500
    assert "Deleting the account failed" in resp.json()["detail"]


def test_signed_out_requests_are_refused(cloud):
    from core.auth import _admin_client

    app, client = cloud
    supabase = MagicMock()
    app.dependency_overrides[_admin_client] = lambda: supabase  # the real sign-in check runs

    resp = client.delete("/account")

    assert resp.status_code == 401
    supabase.auth.admin.delete_user.assert_not_called()
