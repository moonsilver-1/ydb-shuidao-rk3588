from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from app.api.routes_cases import router as cases_router
from app.api.routes_diagnosis import router as diagnosis_router
from app.api.routes_weather import router as weather_router
from app.api.routes_environment import router as environment_router
from app.api.routes_knowledge import router as knowledge_router
from app.api.routes_runs import router as runs_router
from app.api.routes_video import router as video_router
from app.api.routes_text_diagnosis import router as text_diagnosis_router
from app.api.routes_vision import router as vision_router
from app.api.routes_warnings import router as warnings_router
from app.api.routes_models import router as models_router
from app.api.routes_system import router as system_router
from app.api.routes_history import router as history_router
from app.api.routes_rk3588 import router as rk3588_router
from app.api.routes_deepseek import router as deepseek_router
from app.core.config import get_settings
from app.core.pipeline.diagnosis_pipeline import DiagnosisPipeline

APP_ROOT = Path(__file__).resolve().parents[1]
PROJECT_ROOT = APP_ROOT.parent
WEB_DIST_DIR = PROJECT_ROOT / "web" / "dist"
TEMPLATE_DIR = APP_ROOT / "ui" / "templates"
STATIC_DIR = APP_ROOT / "ui" / "static"
UI_VERSION_FILES = [
    TEMPLATE_DIR / "index.html",
    STATIC_DIR / "app.js",
    STATIC_DIR / "styles.css",
]

app = FastAPI(title="稻影知微 RiceGuard · RK3588 双引擎水稻病虫害监测与诊断系统")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
if (WEB_DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(WEB_DIST_DIR / "assets")), name="web-assets")
if (WEB_DIST_DIR / "demo-images").exists():
    app.mount("/demo-images", StaticFiles(directory=str(WEB_DIST_DIR / "demo-images")), name="demo-images")

templates = Jinja2Templates(directory=str(TEMPLATE_DIR))


def _build_static_version() -> str:
    mtimes: list[int] = []
    for file_path in UI_VERSION_FILES:
        try:
            mtimes.append(int(file_path.stat().st_mtime))
        except FileNotFoundError:
            continue
    if not mtimes:
        return "0"
    return str(max(mtimes))


@app.on_event("startup")
def startup_event() -> None:
    settings = get_settings()
    app.state.settings = settings
    app.state.pipeline = DiagnosisPipeline(settings=settings)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(diagnosis_router)
app.include_router(runs_router)
app.include_router(cases_router)
app.include_router(knowledge_router)
app.include_router(vision_router)
app.include_router(video_router)
app.include_router(text_diagnosis_router)
app.include_router(environment_router)
app.include_router(weather_router)
app.include_router(warnings_router)
app.include_router(models_router)
app.include_router(system_router)
app.include_router(history_router)
app.include_router(rk3588_router)
app.include_router(deepseek_router)


@app.get("/", response_class=HTMLResponse)
def index(request: Request):
    """RK3588 单进程一体化托管：若已构建 web/dist 则直接提供全新 React 旗舰前端，否则回退旧模板"""
    dist_index = WEB_DIST_DIR / "index.html"
    if dist_index.exists():
        return FileResponse(str(dist_index))
    static_version = _build_static_version()
    return templates.TemplateResponse(
        request,
        "index.html",
        {
            "request": request,
            "static_version": static_version,
            "ui_version_text": f"v{static_version}",
        },
    )


@app.get("/{full_path:path}")
def spa_fallback(full_path: str):
    """支持 React Router 前端路由直接刷新（排除 /api 与 /docs）"""
    if full_path.startswith(("api/", "docs", "openapi.json", "redoc")):
        return HTMLResponse(status_code=404, content="Not Found")
    candidate = WEB_DIST_DIR / full_path
    if candidate.is_file():
        return FileResponse(str(candidate))
    dist_index = WEB_DIST_DIR / "index.html"
    if dist_index.exists():
        return FileResponse(str(dist_index))
    return HTMLResponse(status_code=404, content="Frontend dist not built yet. Run npm run build in web/.")
