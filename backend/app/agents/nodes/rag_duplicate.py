"""LangGraph Node 2: Cross-modal RAG case memory & non-destructive duplicate clustering."""

from __future__ import annotations

from typing import Any

from app.agents.state import GrievanceAgentState
from app.config import Settings
from app.db import DatabaseRepository
from app.services.embedding_service import EmbeddingService
from app.services.observability import TraceSession


def make_rag_duplicate_node(
    repo: DatabaseRepository,
    settings: Settings,
    embedder: EmbeddingService,
    tracer: TraceSession,
):
    """Build Node 2 querying historical RAG precedents and grouping live duplicates."""

    def rag_duplicate_node(state: GrievanceAgentState) -> dict[str, Any]:
        with tracer.span(
            name="node_2_rag_and_duplicate_clustering",
            as_type="retriever",
            input_data={
                "grievance_id": state["grievance_id"],
                "taluka": state["broad_location_taluka"],
                "category_id": state["category_id"],
                "english_complaint_text": state["english_complaint_text"],
            },
        ) as span_out:
            embedding = embedder.embed_complaint(
                english_text=state["english_complaint_text"],
                audio_base64=state.get("audio_base64"),
                audio_mime_type=state.get("audio_mime_type"),
                task_type="RETRIEVAL_QUERY",
            )

            hist_matches = repo.match_historical_grievances(
                embedding,
                query_text=state["english_complaint_text"],
                top_k=5,
            )
            retrieved_refs = [
                {
                    "grievance_id": m["grievance_id"],
                    "category_id": m["category_id"],
                    "taluka": m["broad_location_taluka"],
                    "status": m["status"],
                    "resolution_actor": m["resolution_actor"],
                    "similarity": round(float(m.get("similarity", 0.0)), 4),
                }
                for m in hist_matches
            ]

            live_matches = repo.match_live_grievances(
                embedding,
                taluka=state["broad_location_taluka"],
                window_days=settings.duplicate_time_window_days,
                query_text=state["english_complaint_text"],
                top_k=5,
            )

            threshold = settings.duplicate_similarity_threshold
            strong_dups = [
                m
                for m in live_matches
                if m["grievance_id"] != state["grievance_id"]
                and (
                    float(m.get("similarity", 0.0)) >= threshold
                    or (
                        m["category_id"] == state["category_id"]
                        and m["broad_location_locality"].lower()
                        == state["broad_location_locality"].lower()
                        and float(m.get("similarity", 0.0)) >= 0.45
                    )
                )
            ]

            duplicate_group_id: str | None = None
            candidate_ids = [m["grievance_id"] for m in strong_dups]
            cluster_size = 1 + len(strong_dups)

            if strong_dups:
                existing_group = next(
                    (m["duplicate_group_id"] for m in strong_dups if m.get("duplicate_group_id")),
                    None,
                )
                if existing_group:
                    duplicate_group_id = str(existing_group)
                else:
                    duplicate_group_id = repo.create_duplicate_group(
                        title=(
                            f"Cluster: {state['category_row']['subcategory']} "
                            f"({state['broad_location_locality']}, {state['broad_location_taluka']})"
                        ),
                        category_id=state["category_id"],
                        taluka=state["broad_location_taluka"],
                        locality=state["broad_location_locality"],
                    )
                    # Link prior matched tickets to the suggested group without modifying their own IDs
                    for prior in strong_dups:
                        repo.update_grievance(
                            prior["grievance_id"],
                            {"duplicate_group_id": duplicate_group_id},
                        )

            out = {
                "embedding": embedding,
                "retrieved_cases": hist_matches,
                "retrieved_case_ids": retrieved_refs,
                "duplicate_group_id": duplicate_group_id,
                "duplicate_cluster_size": cluster_size,
                "duplicate_candidate_ids": candidate_ids,
            }
            span_out.update(
                {
                    "retrieved_case_ids": [r["grievance_id"] for r in retrieved_refs],
                    "duplicate_group_id": duplicate_group_id,
                    "duplicate_cluster_size": cluster_size,
                    "duplicate_candidate_ids": candidate_ids,
                }
            )
            return out

    return rag_duplicate_node
