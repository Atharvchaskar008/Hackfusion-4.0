"""Reference data endpoints for categories, departments, and historical grievances."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.db import DatabaseRepository, get_repo
from app.schemas import CategoryOut, DepartmentOut, HistoricalGrievanceOut
from app.security import AuthenticatedUser, require_officer

router = APIRouter(prefix="/api", tags=["reference"])


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(repo: DatabaseRepository = Depends(get_repo)) -> list[dict]:
    """Return all 30 policy categories from grievance_category_master."""
    return repo.get_categories()


@router.get("/departments", response_model=list[DepartmentOut])
def list_departments(repo: DatabaseRepository = Depends(get_repo)) -> list[dict]:
    """Return all 20 synthetic departments and mock webhook mappings."""
    return repo.get_departments()


@router.get("/grievances/history", response_model=list[HistoricalGrievanceOut])
def list_historical_grievances(
    category_id: str | None = Query(default=None),
    taluka: str | None = Query(default=None),
    status: str | None = Query(default=None),
    q: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    _officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> list[dict]:
    """Query the 800 seeded historical grievance records (officer access)."""
    return repo.list_historical_grievances(
        category_id=category_id,
        taluka=taluka,
        status=status,
        q=q,
        limit=limit,
    )
