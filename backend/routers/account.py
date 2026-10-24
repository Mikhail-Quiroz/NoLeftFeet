"""DELETE /account: the signed-in user deletes their account and everything saved in it.

The App Store requires that an account made in an app can be deleted from inside it. The user's
saved files go (videos, pose tracks, thumbnails), then their rows, then the sign-in itself. Only the
service-role key can delete a Supabase user, which is why this runs on the server.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException
from supabase import Client

from core.auth import _admin_client, get_current_user
from core.config import settings
from routers.sessions import _pose_storage_path

logger = logging.getLogger(__name__)
router = APIRouter()

_PAGE = 1000  # objects per Storage list or remove call


def _stored_paths(supabase: Client, bucket: str, user_id: str) -> set[str]:
    """Every object in the user's folder of a bucket, where all their uploads are saved."""
    paths: set[str] = set()
    offset = 0
    while True:
        items = supabase.storage.from_(bucket).list(user_id, {"limit": _PAGE, "offset": offset})
        paths |= {f"{user_id}/{item['name']}" for item in items if item.get("name")}
        if len(items) < _PAGE:
            return paths
        offset += len(items)


@router.delete("/account", status_code=200)
async def delete_account(
    user: dict = Depends(get_current_user),
    supabase: Client = Depends(_admin_client),
) -> dict:
    """Delete the user's saved files, their sessions and jobs, then the user.

    sessions.user_id and jobs.user_id reference auth.users with no ON DELETE action, and
    jobs.session_id references sessions, so the rows go before the user: jobs, then sessions.
    Files are removed best-effort: one left behind can't be reached once the account is gone.
    """
    if settings.local_mode:
        from core.local_store import delete_session, list_sessions

        for entry in list_sessions(user["id"]):
            delete_session(entry["id"])
        return {"ok": True}

    uid = user["id"]
    try:
        rows = supabase.table("sessions").select("video_path, thumb_path").eq("user_id", uid).execute().data or []
    except Exception as exc:
        logger.exception("DELETE /account: SELECT sessions failed for user %s", uid)
        raise HTTPException(500, f"Failed to fetch sessions: {exc}")

    # The user's folders, plus any file a session points at outside them.
    files = {
        "videos": {p for r in rows if r.get("video_path") for p in (r["video_path"], _pose_storage_path(r["video_path"]))},
        "thumbs": {r["thumb_path"] for r in rows if r.get("thumb_path")},
    }
    for bucket, paths in files.items():
        try:
            paths |= _stored_paths(supabase, bucket, uid)
        except Exception:
            logger.exception("DELETE /account: listing %s failed for user %s", bucket, uid)
        ordered = sorted(paths)
        for i in range(0, len(ordered), _PAGE):
            try:
                supabase.storage.from_(bucket).remove(ordered[i:i + _PAGE])
            except Exception:
                logger.exception("DELETE /account: %s remove failed for user %s", bucket, uid)

    try:
        supabase.table("jobs").delete().eq("user_id", uid).execute()
        supabase.table("sessions").delete().eq("user_id", uid).execute()
    except Exception as exc:
        logger.exception("DELETE /account: deleting rows failed for user %s", uid)
        raise HTTPException(500, f"Deleting your sessions failed: {exc}")

    try:
        supabase.auth.admin.delete_user(uid)
    except Exception as exc:
        logger.exception("DELETE /account: deleting user %s failed", uid)
        raise HTTPException(500, f"Deleting the account failed: {exc}")

    return {"ok": True}
