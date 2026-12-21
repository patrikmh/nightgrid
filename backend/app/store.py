from __future__ import annotations

import json
from datetime import datetime, timezone

import redis
from sqlalchemy import DateTime, Integer, String, Text, create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from .settings import DATABASE_URL, REDIS_URL

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, future=True, connect_args=connect_args)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)
secret_store = redis.Redis.from_url(REDIS_URL, decode_responses=True, socket_timeout=5) if REDIS_URL else None


class Base(DeclarativeBase):
    pass


class Document(Base):
    __tablename__ = "documents"
    kind: Mapped[str] = mapped_column(String(32), primary_key=True)
    doc_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    version: Mapped[int] = mapped_column(Integer, primary_key=True)
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class CommandLog(Base):
    __tablename__ = "command_log"
    request_id: Mapped[str] = mapped_column(String(80), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    result: Mapped[str] = mapped_column(String(32))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


def init_db() -> None:
    Base.metadata.create_all(engine)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def save_doc(kind: str, doc_id: str, body: dict) -> dict:
    with SessionLocal() as db:
        latest = db.scalars(
            select(Document.version).where(Document.kind == kind, Document.doc_id == doc_id).order_by(Document.version.desc())
        ).first()
        version = (latest or 0) + 1
        db.add(Document(kind=kind, doc_id=doc_id, version=version, body=json.dumps(body), created_at=utcnow()))
        old = db.scalars(
            select(Document).where(Document.kind == kind, Document.doc_id == doc_id).order_by(Document.version.desc())
        ).all()
        for row in old[20:]:
            db.delete(row)
        db.commit()
        return {**body, "version": version}


def get_doc(kind: str, doc_id: str) -> dict | None:
    with SessionLocal() as db:
        row = db.scalars(
            select(Document).where(Document.kind == kind, Document.doc_id == doc_id).order_by(Document.version.desc())
        ).first()
        if not row:
            return None
        body = json.loads(row.body)
        body["version"] = row.version
        return body


def list_docs(kind: str) -> list[dict]:
    with SessionLocal() as db:
        rows = db.scalars(select(Document).where(Document.kind == kind).order_by(Document.doc_id, Document.version.desc())).all()
        seen: set[str] = set()
        out: list[dict] = []
        for row in rows:
            if row.doc_id in seen:
                continue
            seen.add(row.doc_id)
            body = json.loads(row.body)
            body["version"] = row.version
            out.append(body)
        return out


def delete_doc(kind: str, doc_id: str) -> bool:
    with SessionLocal() as db:
        rows = db.scalars(select(Document).where(Document.kind == kind, Document.doc_id == doc_id)).all()
        if not rows:
            return False
        for row in rows:
            db.delete(row)
        db.commit()
        return True


def remember_request(request_id: str, name: str, result: str) -> bool:
    with SessionLocal() as db:
        existing = db.get(CommandLog, request_id)
        if existing:
            return False
        db.add(CommandLog(request_id=request_id, name=name, result=result, created_at=utcnow()))
        db.commit()
        return True


def prior_result(request_id: str) -> str | None:
    with SessionLocal() as db:
        row = db.get(CommandLog, request_id)
        return None if row is None else row.result


class Secret(Base):
    __tablename__ = "secrets"
    name: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(Text)


def save_secret(name: str, value: str) -> None:
    if secret_store is not None:
        secret_store.set(f"nightgrid:secret:{name}", value)
        return
    with SessionLocal() as db:
        row = db.get(Secret, name)
        if row is None:
            db.add(Secret(name=name, value=value))
        else:
            row.value = value
        db.commit()


def load_secret(name: str) -> str | None:
    if secret_store is not None:
        value = secret_store.get(f"nightgrid:secret:{name}")
        return None if value is None else str(value)
    with SessionLocal() as db:
        row = db.get(Secret, name)
        return None if row is None else row.value
