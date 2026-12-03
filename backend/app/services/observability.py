"""Langfuse observability wrapper enforcing PII scrubbing and public judge trace links."""

from __future__ import annotations

from contextlib import contextmanager
import threading
from typing import Any, Iterator
import uuid

from langfuse import Langfuse


def _safe_flush(client: Langfuse) -> None:
    """Flush buffered Langfuse telemetry without blocking API responses."""
    try:
        client.flush()
    except Exception:
        pass

from app.config import Settings
from app.security import scrub_dict_for_trace


class TraceSession:
    """Manages one end-to-end grievance pipeline trace with child node spans."""

    def __init__(self, settings: Settings, *, grievance_id: str) -> None:
        self.settings = settings
        self.grievance_id = grievance_id
        self.trace_id: str = f"local-{uuid.uuid4().hex[:16]}"
        self.trace_url: str | None = None
        self._client: Langfuse | None = (
            Langfuse(
                public_key=settings.langfuse_public_key,
                secret_key=settings.langfuse_secret_key,
                host=settings.langfuse_host,
            )
            if settings.has_langfuse
            else None
        )
        self._root_cm: Any = None
        self._root_span: Any = None

    def __enter__(self) -> TraceSession:
        if self._client is not None:
            try:
                self._root_cm = self._client.start_as_current_observation(
                    name="nivaran_grievance_pipeline",
                    as_type="agent",
                    input={"grievance_id": self.grievance_id},
                    metadata={"project": "HackFusion-4.0", "brand": "Nivaran"},
                )
                self._root_span = self._root_cm.__enter__()
                self._client.set_current_trace_as_public()
                tid = self._client.get_current_trace_id()
                if tid:
                    self.trace_id = tid
                    self.trace_url = self._client.get_trace_url(trace_id=tid)
            except Exception:
                self._root_cm = None
                self._root_span = None
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        if self._root_cm is not None:
            try:
                self._root_cm.__exit__(exc_type, exc, tb)
            finally:
                if self._client is not None:
                    client_ref = self._client
                    # Flush traces off the request thread so HTTP responses return without network stall
                    threading.Thread(
                        target=lambda: _safe_flush(client_ref),
                        daemon=True,
                    ).start()

    @contextmanager
    def span(
        self,
        *,
        name: str,
        as_type: str = "chain",
        input_data: dict[str, Any] | None = None,
    ) -> Iterator[dict[str, Any]]:
        """Record a child span with automatic PII scrubbing on inputs and outputs."""
        safe_in = scrub_dict_for_trace(input_data or {})
        output_bucket: dict[str, Any] = {}
        if self._client is None or self._root_span is None:
            yield output_bucket
            return

        cm = None
        obs = None
        try:
            cm = self._client.start_as_current_observation(
                name=name,
                as_type=as_type,  # type: ignore[arg-type]
                input=safe_in,
            )
            obs = cm.__enter__()
        except Exception:
            cm = None
            obs = None

        try:
            yield output_bucket
        finally:
            if cm is not None:
                if obs is not None and output_bucket:
                    try:
                        obs.update(output=scrub_dict_for_trace(output_bucket))
                    except Exception:
                        pass
                try:
                    cm.__exit__(None, None, None)
                except Exception:
                    pass

    def finalize_output(self, output_data: dict[str, Any]) -> None:
        """Attach sanitized final pipeline outcome to the root trace span."""
        if self._root_span is not None:
            try:
                self._root_span.update(output=scrub_dict_for_trace(output_data))
            except Exception:
                pass
