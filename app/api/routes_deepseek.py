"""
DeepSeek 深度推理接入路由：
  支持两种答辩与实战模式：
  1. 云端 DeepSeek 官方 API (deepseek-chat / deepseek-reasoner, https://api.deepseek.com/v1)
  2. RK3588 板端完全离线 DeepSeek-R1 (Ollama / RKLLM OpenAI 兼容服务, http://127.0.0.1:11434/v1)

接口：
  - GET  /api/v1/deepseek/status      查看后端 .env 中 DeepSeek 配置状态
  - POST /api/v1/deepseek/test        实测 DeepSeek 连通性与首响延迟
  - POST /api/v1/deepseek/long_report 调度 DeepSeek 生成真实水稻病害长文档诊断报告（含 R1 思考链）
"""
from __future__ import annotations

import os
import time
from typing import Any

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/v1/deepseek", tags=["deepseek"])

DEFAULT_DEEPSEEK_BASE = "https://api.deepseek.com/v1"
DEFAULT_DEEPSEEK_MODEL = "deepseek-chat"


class DeepSeekTestRequest(BaseModel):
    base_url: str = ""
    api_key: str = ""
    model: str = ""


class DeepSeekLongReportRequest(BaseModel):
    plot_name: str = Field(default="东区 1 号田")
    variety: str = Field(default="南粳 9108")
    stage: str = Field(default="拔节期")
    area_mu: float = Field(default=240)
    pest_name: str = Field(default="稻瘟病")
    pest_latin: str = Field(default="Magnaporthe oryzae")
    confidence: float = Field(default=0.95)
    temperature: float = Field(default=27.4)
    humidity: float = Field(default=91.2)
    soil_moisture: float = Field(default=74.8)
    complaint: str = Field(default="叶片出现典型梭形病斑，中央灰白边缘褐色，近期连续阴雨。")
    # 允许前端设置页临时覆写配置（未传时读取服务端 .env）
    base_url: str = ""
    api_key: str = ""
    model: str = ""


def _resolve_config(
    req_base: str = "",
    req_key: str = "",
    req_model: str = "",
) -> tuple[str, str, str]:
    base_url = (
        req_base.strip()
        or os.getenv("DEEPSEEK_BASE_URL", "").strip()
        or os.getenv("OPENAI_BASE_URL", "").strip()
        or DEFAULT_DEEPSEEK_BASE
    ).rstrip("/")
    if not base_url.endswith("/v1"):
        # 兼容填成 https://api.deepseek.com 或 http://127.0.0.1:11434
        if "11434" in base_url or "deepseek.com" in base_url:
            base_url = f"{base_url}/v1"

    api_key = (
        req_key.strip()
        or os.getenv("DEEPSEEK_API_KEY", "").strip()
        or os.getenv("OPENAI_API_KEY", "").strip()
    )
    model = (
        req_model.strip()
        or os.getenv("DEEPSEEK_MODEL", "").strip()
        or DEFAULT_DEEPSEEK_MODEL
    )
    return base_url, api_key, model


def _is_local_endpoint(base_url: str) -> bool:
    low = base_url.lower()
    return "127.0.0.1" in low or "localhost" in low or "192.168." in low or "10.0." in low


def _extract_reasoning_and_content(message_obj: dict[str, Any]) -> tuple[str, str]:
    reasoning = str(message_obj.get("reasoning_content") or "").strip()
    content = str(message_obj.get("content") or "").strip()
    # 兼容本地 Ollama deepseek-r1 输出 <think>...</think>
    if not reasoning and "<think>" in content and "</think>" in content:
        start = content.find("<think>") + len("<think>")
        end = content.find("</think>")
        if end > start:
            reasoning = content[start:end].strip()
            content = (content[: content.find("<think>")] + content[end + len("</think>") :]).strip()
    return reasoning, content


@router.get("/status")
async def deepseek_status() -> dict[str, Any]:
    base_url, api_key, model = _resolve_config()
    is_local = _is_local_endpoint(base_url)
    configured = is_local or bool(api_key)
    masked = f"{api_key[:6]}***{api_key[-4:]}" if len(api_key) >= 12 else ("已配置" if api_key else "")
    return {
        "configured": configured,
        "mode": "rk3588_local" if is_local else ("deepseek_cloud" if api_key else "unconfigured"),
        "base_url": base_url,
        "model": model,
        "api_key_masked": masked,
    }


@router.post("/test")
async def test_deepseek(req: DeepSeekTestRequest) -> dict[str, Any]:
    base_url, api_key, model = _resolve_config(req.base_url, req.api_key, req.model)
    is_local = _is_local_endpoint(base_url)
    if not is_local and not api_key:
        raise HTTPException(status_code=400, detail="请先填写 DeepSeek API Key，或在 .env 中配置 DEEPSEEK_API_KEY")

    url = f"{base_url}/chat/completions"
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    elif is_local:
        headers["Authorization"] = "Bearer ollama"

    payload: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "user", "content": "请仅回复：DeepSeek 稻影知微农艺引擎连通正常。"}
        ],
        "max_tokens": 64,
        "temperature": 0.1,
    }

    t0 = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code >= 400:
            raise HTTPException(status_code=resp.status_code, detail=f"DeepSeek 返回错误：{resp.text[:300]}")
        data = resp.json()
        msg = data["choices"][0]["message"]
        _, reply = _extract_reasoning_and_content(msg)
        return {
            "ok": True,
            "model": data.get("model", model),
            "base_url": base_url,
            "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
            "reply": reply or "连通正常",
            "mode": "rk3588_local" if is_local else "deepseek_cloud",
        }
    except HTTPException:
        raise
    except Exception as err:
        raise HTTPException(status_code=502, detail=f"无法连接 DeepSeek 接口（{url}）：{err}") from err


@router.post("/long_report")
async def generate_deepseek_long_report(req: DeepSeekLongReportRequest) -> dict[str, Any]:
    """调用真实 DeepSeek（云端 V3/R1 或 RK3588 本地 DeepSeek-R1）生成专业水稻病害深度诊断长文档"""
    base_url, api_key, model = _resolve_config(req.base_url, req.api_key, req.model)
    is_local = _is_local_endpoint(base_url)
    if not is_local and not api_key:
        raise HTTPException(status_code=400, detail="未配置 DeepSeek API Key，请先在系统设置页填写或配置 .env")

    system_prompt = (
        "你是「稻影知微 RiceGuard」智慧水稻植保系统的首席多 Agent 农业病理专家（整合病虫害证据官、鉴别诊断官、植保专家与田间管理官四重角色）。"
        "请基于传入的 RK3588 YOLO 视觉检测结果与田间微气候数据，输出一份严谨、专业、可直接指导大田生产的中文 Markdown 长文档诊断报告。"
        "报告必须结构清晰，依次包含以下 6 个二级标题（##）：\n"
        "## 1. 执行摘要与核心确诊结论\n"
        "## 2. 病理形态学解析与易混病害排他鉴别（含对比要点）\n"
        "## 3. 田间微气候耦合与流行蔓延风险推演\n"
        "## 4. 分阶段精准植保处方与抗药性轮换方案（写清有效成分、亩用量、兑水量、施药时间窗与安全间隔期 PHI）\n"
        "## 5. 水肥调控与 14 天闭环复查计划（D+0、D+1、D+3、D+7、D+14）\n"
        "## 6. 减损保产经济效益测算与风险红线提示\n"
        "要求内容详实专业（约 1800~2800 字），药剂符合中国水稻绿色防控规范，严禁编造不存在的农药名称。"
    )

    user_prompt = (
        f"【地块档案】{req.plot_name}｜品种：{req.variety}｜生育期：{req.stage}｜面积：{req.area_mu} 亩\n"
        f"【RK3588 YOLO 视觉初筛】首要检出：{req.pest_name}（{req.pest_latin}）｜置信度：{req.confidence * 100:.1f}%\n"
        f"【实时田间微气候】气温：{req.temperature:.1f}℃｜相对湿度：{req.humidity:.1f}%RH｜土壤含水率：{req.soil_moisture:.1f}%VWC\n"
        f"【田间主诉与补充观察】{req.complaint}\n\n"
        "请立即生成完整 6 章节深度农艺诊断长文档。"
    )

    url = f"{base_url}/chat/completions"
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    elif is_local:
        headers["Authorization"] = "Bearer ollama"

    payload: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "max_tokens": 3600,
    }
    # DeepSeek-R1 (deepseek-reasoner) 官方接口不建议传 temperature
    if "reasoner" not in model.lower():
        payload["temperature"] = 0.35

    t0 = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code >= 400:
            raise HTTPException(status_code=resp.status_code, detail=f"DeepSeek 生成失败：{resp.text[:300]}")
        data = resp.json()
        msg = data["choices"][0]["message"]
        reasoning, content = _extract_reasoning_and_content(msg)
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)
        usage = data.get("usage", {})
        return {
            "ok": True,
            "model": data.get("model", model),
            "provider": "RK3588 本地离线 DeepSeek" if is_local else "DeepSeek 官方深度推理引擎",
            "elapsed_ms": elapsed_ms,
            "reasoning_content": reasoning,
            "report_markdown": content,
            "word_count": len(content),
            "usage": {
                "prompt_tokens": usage.get("prompt_tokens", 0),
                "completion_tokens": usage.get("completion_tokens", 0),
                "total_tokens": usage.get("total_tokens", 0),
            },
        }
    except HTTPException:
        raise
    except Exception as err:
        raise HTTPException(status_code=502, detail=f"调用 DeepSeek 失败：{err}") from err
