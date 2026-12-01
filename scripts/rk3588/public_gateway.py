"""Serve the board monitor through a protected, loopback-only presentation gateway."""
import hmac
import os
from pathlib import Path
from urllib.parse import urlsplit

import httpx
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, Response, StreamingResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from fastapi.staticfiles import StaticFiles

AUTH = HTTPBasic()
PASSWORD = Path(os.environ["RICEGUARD_ACCESS_FILE"]).read_bytes().strip()
if len(PASSWORD) < 20:
    raise RuntimeError("A strong presentation password is required")
DIST = Path(os.environ["RICEGUARD_DIST"]).resolve()
UPSTREAM = "http://127.0.0.1:8000"
MAX_BODY = 8 * 1024 * 1024


def authorize(credentials: HTTPBasicCredentials = Depends(AUTH)):
    if not (hmac.compare_digest(credentials.username, "riceguard")
            and hmac.compare_digest(credentials.password.encode(), PASSWORD)):
        raise HTTPException(401, headers={"WWW-Authenticate": 'Basic realm="RiceGuard"'})


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, dependencies=[Depends(authorize)])
assets = StaticFiles(directory=DIST)
PAGES = {"", "rk3588", "identify", "consult", "live", "dashboard", "environment",
         "warnings", "knowledge", "devices", "history", "map", "settings"}
GET = {"rk3588/telemetry", "vision/models", "environment/current", "environment/series",
       "environment/devices", "environment/simulator/status"}
POST = {"vision/image", "diagnosis/run_stream", "rk3588/infer_frame", "rk3588/benchmark",
        "weather/briefing", "multimodal/text"}


@app.get("/{path:path}")
async def page(request: Request, path: str):
    if path in PAGES:
        html = (DIST / "index.html").read_text().replace("<head>", '<head><meta name="riceguard-access" content="remote">')
        return HTMLResponse(html, headers={"Cache-Control": "private, no-store"})
    if path.startswith(("assets/", "demo-images/")):
        return await assets.get_response(path, request.scope)
    api = path.removeprefix("api/v1/")
    if path == "api/v1/" + api and api in GET:
        async with httpx.AsyncClient(timeout=12) as client:
            res = await client.get(UPSTREAM + "/" + path, params=request.query_params)
        return Response(res.content, res.status_code, media_type="application/json", headers={"Cache-Control": "no-store"})
    raise HTTPException(404)


def check_origin(request: Request):
    origin = request.headers.get("origin")
    if request.headers.get("sec-fetch-site") == "cross-site" or (origin and urlsplit(origin).netloc != request.headers.get("host")):
        raise HTTPException(403)


@app.api_route("/api/v1/rk3588/display_session", methods=["POST", "DELETE"])
async def presentation_session(request: Request):
    check_origin(request)
    headers = {}
    if request.method == "DELETE":
        headers["X-Display-Session"] = request.headers.get("X-Display-Session", "")
    async with httpx.AsyncClient(timeout=8) as client:
        response = await client.request(request.method, UPSTREAM + "/api/v1/rk3588/display_session", headers=headers)
    return Response(response.content, response.status_code, media_type="application/json",
                    headers={"Cache-Control": "private, no-store"})


@app.post("/api/v1/{path:path}")
async def submit(request: Request, path: str):
    if path not in POST:
        raise HTTPException(404)
    check_origin(request)
    size = request.headers.get("content-length", "")
    if not size.isdecimal() or int(size) > MAX_BODY:
        raise HTTPException(413)
    query = {}
    if path == "rk3588/benchmark":
        query["runs"] = "20"
    if path == "vision/image" and request.query_params.get("model_id") == "rice_cls_sota":
        query["model_id"] = "rice_cls_sota"
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > MAX_BODY:
            raise HTTPException(413)
    headers = {"content-type": request.headers.get("content-type", "")}
    if path == "rk3588/infer_frame" and "X-Display-Session" in request.headers:
        headers["X-Display-Session"] = request.headers["X-Display-Session"]
    client = httpx.AsyncClient(timeout=httpx.Timeout(240, connect=5))
    try:
        req = client.build_request("POST", UPSTREAM + "/api/v1/" + path, params=query, content=bytes(body), headers=headers)
        upstream = await client.send(req, stream=True)
    except httpx.HTTPError:
        await client.aclose()
        raise HTTPException(502, "板端服务暂不可用")

    async def chunks():
        try:
            async for data in upstream.aiter_bytes():
                yield data
        finally:
            await upstream.aclose()
            await client.aclose()
    return StreamingResponse(chunks(), status_code=upstream.status_code,
                             headers={"Cache-Control": "private, no-store"},
                             media_type=upstream.headers.get("content-type", "application/json"))
