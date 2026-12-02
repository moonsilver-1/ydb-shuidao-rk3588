"""Read-only LAN receiver for a capture service running on loopback."""
import os
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.background import BackgroundTask

DIST = Path(__file__).resolve().parents[2] / "web/dist"
UPSTREAM = os.environ.get("RICEGUARD_UPSTREAM", "http://127.0.0.1:8000").rstrip("/")
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
for folder in ("assets", "fonts"):
    if (DIST / folder).is_dir():
        app.mount("/" + folder, StaticFiles(directory=DIST / folder))


@app.get("/mobile/live")
def monitor():
    return FileResponse(DIST / "index.html")


@app.get("/health")
async def health():
    try:
        async with httpx.AsyncClient(trust_env=False, timeout=3) as client:
            response = await client.get(UPSTREAM + "/health")
            response.raise_for_status()
    except httpx.HTTPError as err:
        raise HTTPException(503, "采集服务未连接") from err
    return {"status": "ok"}


@app.get("/api/v1/rk3588/live_results")
async def results():
    client = httpx.AsyncClient(trust_env=False, timeout=httpx.Timeout(20, connect=3))
    try:
        response = await client.send(client.build_request("GET", UPSTREAM + "/api/v1/rk3588/live_results"), stream=True)
        response.raise_for_status()
    except httpx.HTTPError as err:
        await client.aclose()
        raise HTTPException(503, "采集服务未连接") from err
    return StreamingResponse(response.aiter_bytes(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
                             background=BackgroundTask(client.aclose))
