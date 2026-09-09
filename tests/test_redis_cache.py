"""
Track C — Redis hot-session cache tests.

Unit tests: a fake in-memory cache injected into SessionStore keeps the DB
out of the picture; the DB session is a small fake async object. One
additional test verifies graceful degradation of the real cache wrapper
when Redis itself cannot be constructed.
"""

import asyncio
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

import src.oneclaro.cache as cache_module
from src.oneclaro.session_store import SessionStore


class FakeCache:
    """In-memory dict-based cache implementing the same interface."""

    def __init__(self):
        self.data = {}
        self.sets = []
        self.deletes = []

    async def get(self, session_id):
        return self.data.get(session_id)

    async def set(self, session_id, payload):
        self.data[session_id] = payload
        self.sets.append((session_id, payload))

    async def delete(self, session_id):
        self.data.pop(session_id, None)
        self.deletes.append(session_id)

    async def close(self):
        pass


class FakeDB:
    """Minimal async DB stand-in returning a configured record."""

    def __init__(self, record=None, commit_error=None):
        self._record = record
        self.commit_error = commit_error
        self.commits = 0
        self.added = []

    async def execute(self, stmt):
        result = MagicMock()
        result.scalar_one_or_none.return_value = self._record
        return result

    def add(self, record):
        self.added.append(record)

    async def commit(self):
        if self.commit_error is not None:
            raise self.commit_error
        self.commits += 1

    async def refresh(self, record):
        pass


class NoHitDB(FakeDB):
    """FakeDB that fails loudly if execute is called."""

    async def execute(self, stmt):
        raise AssertionError("DB must not be hit when cache has the payload")


def make_record(session_id="s1", context=None, channel="web"):
    return SimpleNamespace(
        session_id=session_id,
        channel=channel,
        status="active",
        context=context if context is not None else {"history": []},
        last_intent=None,
        handoff_pending=False,
        handoff_reason=None,
        last_activity=datetime.now(timezone.utc),
        ended_at=None,
    )


def cached_payload(history=None):
    return {
        "context": {"history": history or []},
        "last_intent": None,
        "last_activity": datetime.now(timezone.utc).isoformat(),
        "channel": "web",
        "handoff_pending": False,
    }


@pytest.mark.unit
async def test_append_history_writes_cache_after_commit():
    db = FakeDB(record=make_record())
    cache = FakeCache()
    store = SessionStore(db, cache=cache)

    entry = {"id": "msg-1", "role": "user", "content": "ola", "created_at": datetime.now(timezone.utc).isoformat()}
    await store.append_history("s1", entry)

    assert db.commits >= 1
    payload = cache.data["s1"]
    assert payload["context"]["history"] == [entry]
    assert payload["channel"] == "web"
    assert payload["last_activity"]


@pytest.mark.unit
async def test_update_context_writes_cache_after_commit():
    db = FakeDB(record=make_record(context={"history": [], "plan": "Claro Fibra 500MB"}))
    cache = FakeCache()
    store = SessionStore(db, cache=cache)

    await store.update_context("s1", "tenure", "38 meses")

    assert db.commits >= 1
    payload = cache.data["s1"]
    assert payload["context"]["tenure"] == "38 meses"
    assert payload["context"]["plan"] == "Claro Fibra 500MB"


@pytest.mark.unit
async def test_get_status_reads_from_cache_without_db():
    cache = FakeCache()
    cache.data["s1"] = {
        "context": {"plan": "Claro Fibra 500MB", "history": []},
        "last_intent": "billing_dispute",
        "last_activity": datetime.now(timezone.utc).isoformat(),
        "channel": "web",
        "handoff_pending": True,
    }
    store = SessionStore(NoHitDB(), cache=cache)

    status = await store.get_status("s1")

    assert status is not None
    assert status.session_id == "s1"
    assert status.active is True
    assert status.current_intent == "billing_dispute"
    assert status.handoff_pending is True
    assert status.context["plan"] == "Claro Fibra 500MB"


@pytest.mark.unit
async def test_get_history_reads_from_cache_without_db():
    cache = FakeCache()
    cache.data["s1"] = {
        "context": {"history": [{"id": "m1", "content": "oi"}]},
        "last_intent": None,
        "last_activity": datetime.now(timezone.utc).isoformat(),
        "channel": "web",
    }
    store = SessionStore(NoHitDB(), cache=cache)

    history = await store.get_history("s1")

    assert history == [{"id": "m1", "content": "oi"}]


@pytest.mark.unit
async def test_get_status_falls_back_to_db_on_cache_miss():
    record = make_record(context={"plan": "Claro Fibra 500MB"})
    record.last_intent = "support_technical"
    db = FakeDB(record=record)
    store = SessionStore(db, FakeCache())

    status = await store.get_status("s1")

    assert status is not None
    assert status.current_intent == "support_technical"
    assert db.commits == 0


@pytest.mark.unit
async def test_deactivate_deletes_cache_key():
    cache = FakeCache()
    cache.data["s1"] = cached_payload()
    db = FakeDB(record=make_record())
    store = SessionStore(db, cache=cache)

    await store.deactivate("s1")

    assert db.commits == 1
    assert "s1" in cache.deletes
    assert "s1" not in cache.data


@pytest.mark.unit
async def test_set_handoff_writes_cache_after_commit():
    db = FakeDB(record=make_record())
    cache = FakeCache()
    store = SessionStore(db, cache=cache)

    await store.set_handoff("s1", True, "Escalar para humano")

    assert db.commits >= 1
    payload = cache.data["s1"]
    assert payload["handoff_pending"] is True


@pytest.mark.unit
async def test_get_or_create_writes_cache_on_create():
    db = FakeDB(record=None)
    cache = FakeCache()
    store = SessionStore(db, cache=cache)

    record = await store.get_or_create("new-session", channel="whatsapp")

    assert db.commits == 1
    assert record.session_id == "new-session"
    assert len(db.added) == 1
    assert cache.data["new-session"]["context"] == {"history": []}
    assert cache.data["new-session"]["channel"] == "whatsapp"


@pytest.mark.unit
async def test_cache_not_written_when_db_commit_fails():
    entry = {"id": "msg-1", "role": "user", "content": "oi"}
    cache = FakeCache()
    cache.data["s1"] = cached_payload()
    db = FakeDB(record=make_record(), commit_error=RuntimeError("commit failed"))
    store = SessionStore(db, cache=cache)

    with pytest.raises(RuntimeError):
        await store.append_history("s1", entry)

    assert cache.data["s1"]["context"]["history"] == []


@pytest.mark.unit
def test_cache_get_returns_none_when_redis_init_raises(monkeypatch):
    class BoomRedis:
        @classmethod
        def from_url(cls, *args, **kwargs):
            raise RuntimeError("redis down")

    monkeypatch.setattr(cache_module, "Redis", BoomRedis)
    cache_module._cache = None

    cache = cache_module.get_cache()

    assert asyncio.run(cache.get("x")) is None
    assert asyncio.run(cache.set("x", {"a": 1})) is None
    assert asyncio.run(cache.delete("x")) is None
    assert asyncio.run(cache.close()) is None