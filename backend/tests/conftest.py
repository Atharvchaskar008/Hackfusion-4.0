"""Shared pytest fixtures providing isolated dev repository and TestClient."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.db import DatabaseRepository
from app.main import create_app


@pytest.fixture()
def settings() -> Settings:
    return Settings(
        database_url="",
        gemini_api_key="",
        elevenlabs_api_key="",
        langfuse_public_key="",
        langfuse_secret_key="",
        notification_mode="mock",
    )


@pytest.fixture()
def repo(settings: Settings) -> DatabaseRepository:
    return DatabaseRepository(settings)


@pytest.fixture()
def client(settings: Settings, repo: DatabaseRepository) -> TestClient:
    from app import config, db

    config.get_settings.cache_clear()
    db.get_repo.cache_clear()
    app = create_app()
    app.dependency_overrides[config.get_settings] = lambda: settings
    app.dependency_overrides[db.get_repo] = lambda: repo
    return TestClient(app)


@pytest.fixture()
def citizen_headers(client: TestClient) -> dict[str, str]:
    tok = client.post(
        "/api/auth/demo-token",
        json={"role": "citizen", "user_id": "citizen-test-01", "name": "Asha Patil", "phone": "+919876543210"},
    ).json()["access_token"]
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture()
def officer_headers(client: TestClient) -> dict[str, str]:
    tok = client.post(
        "/api/auth/demo-token",
        json={"role": "officer", "user_id": "officer-test-01", "name": "Duty Officer"},
    ).json()["access_token"]
    return {"Authorization": f"Bearer {tok}"}
