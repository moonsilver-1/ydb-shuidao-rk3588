"""Fetch the farm's current weather and generate a DeepSeek briefing at entry."""
import json
from datetime import datetime

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.api.routes_deepseek import _extract_reasoning_and_content, _is_local_endpoint, _resolve_config
from app.services.farm_site import SITE

router = APIRouter(prefix="/api/v1/weather", tags=["weather"])

CONDITIONS = {
    0: "晴", 1: "大部晴朗", 2: "局部多云", 3: "阴", 45: "雾", 48: "雾凇",
    51: "小毛毛雨", 53: "毛毛雨", 55: "强毛毛雨", 56: "轻冻毛毛雨", 57: "强冻毛毛雨",
    61: "小雨", 63: "中雨", 65: "大雨", 66: "轻冻雨", 67: "强冻雨",
    71: "小雪", 73: "中雪", 75: "大雪", 77: "雪粒", 80: "小阵雨",
    81: "阵雨", 82: "强阵雨", 85: "小阵雪", 86: "强阵雪", 95: "雷暴",
    96: "雷暴伴小冰雹", 99: "雷暴伴冰雹",
}


class CurrentWeather(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    time: datetime
    temperature_2m: float
    relative_humidity_2m: float = Field(ge=0, le=100)
    precipitation: float = Field(ge=0)
    weather_code: int


@router.post("/briefing")
async def weather_briefing():
    async with httpx.AsyncClient(timeout=9) as client:
        try:
            result = await client.get("https://api.open-meteo.com/v1/forecast", params={
                "latitude": SITE["latitude"], "longitude": SITE["longitude"],
                "timezone": "Asia/Shanghai", "current": "temperature_2m,relative_humidity_2m,precipitation,weather_code",
            })
            result.raise_for_status()
            current = CurrentWeather.model_validate(result.json()["current"])
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as err:
            raise HTTPException(503, "暂时无法获取杭州天气") from err

        weather = {
            "region": SITE["region"], "time": current.time.isoformat(timespec="minutes"),
            "condition": CONDITIONS.get(current.weather_code, "天气类型未知"),
            "temperature": current.temperature_2m, "humidity": current.relative_humidity_2m,
            "precipitation": current.precipitation,
        }
        reply = {"weather": weather, "briefing": None}
        base, key, model = _resolve_config()
        if not key and not _is_local_endpoint(base):
            return reply
        try:
            result = await client.post(f"{base}/chat/completions", timeout=35,
                headers={"Authorization": f"Bearer {key or 'ollama'}"},
                json={"model": model, "messages": [
                    {"role": "system", "content": "根据所给杭州当前天气，用一两句简短中文给出水稻田间巡检建议。仅描述当前条件，不推测未来天气，不诊断病害，不给用药建议。不加标题。temperature 为摄氏度、humidity 为相对湿度百分比、precipitation 为当前时段降水毫米。"},
                    {"role": "user", "content": json.dumps(weather, ensure_ascii=False)},
                ], "max_tokens": 512})
            result.raise_for_status()
            _, content = _extract_reasoning_and_content(result.json()["choices"][0]["message"])
            reply["briefing"] = content or None
        except (httpx.HTTPError, ValueError, IndexError, KeyError, TypeError, AttributeError):
            pass
        return reply
