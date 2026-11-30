"""
AI 网关：代理 DeepSeek，供小程序调用 /api/chat 与 /api/nutrition/estimate。
密钥只读环境变量 DEEPSEEK_API_KEY，绝不下发到小程序。
"""

from __future__ import annotations

import json
import os
import re
from typing import Any

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()

DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "").strip()
DEEPSEEK_BASE_URL = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com").rstrip("/")
DEEPSEEK_MODEL = os.getenv("DEEPSEEK_MODEL", "deepseek-chat")

app = FastAPI(title="AI Sports Gateway", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=1000)


class NutritionRequest(BaseModel):
    description: str = Field(..., min_length=1, max_length=500)


def _require_key() -> None:
    if not DEEPSEEK_API_KEY:
        raise RuntimeError("DEEPSEEK_API_KEY is missing")


async def _chat_completion(system: str, user: str) -> str:
    _require_key()
    url = f"{DEEPSEEK_BASE_URL}/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {DEEPSEEK_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": DEEPSEEK_MODEL,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": 0.4,
    }

    async with httpx.AsyncClient(timeout=50.0) as client:
        response = await client.post(url, headers=headers, json=payload)
        response.raise_for_status()
        data = response.json()
        return data["choices"][0]["message"]["content"].strip()


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "ok": True,
        "deepseek_configured": bool(DEEPSEEK_API_KEY),
    }


@app.post("/api/chat")
async def api_chat(body: ChatRequest) -> dict[str, Any]:
    system = (
        "你是校园场景下的 AI 健身教练。回答简洁，先给结论再给下一步。"
        "涉及持续疼痛、伤病时提醒就医或找专业老师。不要编造医疗诊断。"
    )
    try:
        answer = await _chat_completion(system, body.question)
        return {"answer": answer, "mode": "remote"}
    except Exception as exc:  # noqa: BLE001
        return {
            "answer": "",
            "mode": "error",
            "error": str(exc),
        }


def _extract_json_object(text: str) -> dict[str, Any]:
    match = re.search(r"\{[\s\S]*\}", text)
    if not match:
        raise ValueError("no json object in model output")
    return json.loads(match.group(0))


@app.post("/api/nutrition/estimate")
async def api_nutrition_estimate(body: NutritionRequest) -> dict[str, Any]:
    system = (
        "你是营养估算助手。根据中文餐食描述估算一份的 kcal/protein/carb/fat。"
        "只输出 JSON：{\"name\":\"\",\"kcal\":0,\"protein\":0,\"carb\":0,\"fat\":0,\"note\":\"\"}。"
        "数值为整数；不确定时给出保守估算并在 note 说明。"
    )
    try:
        raw = await _chat_completion(system, body.description)
        estimate = _extract_json_object(raw)
        return {
            "estimate": {
                "name": str(estimate.get("name") or body.description)[:28],
                "kcal": int(estimate.get("kcal") or 0),
                "protein": int(estimate.get("protein") or 0),
                "carb": int(estimate.get("carb") or 0),
                "fat": int(estimate.get("fat") or 0),
                "note": str(estimate.get("note") or "来自 DeepSeek 估算"),
            },
            "mode": "remote",
        }
    except Exception as exc:  # noqa: BLE001
        # 返回非 200，让小程序走本地 fallback
        from fastapi import HTTPException

        raise HTTPException(status_code=503, detail=f"nutrition estimate failed: {exc}") from exc


if __name__ == "__main__":
    import uvicorn

    host = os.getenv("AI_GATEWAY_HOST", "127.0.0.1")
    port = int(os.getenv("AI_GATEWAY_PORT", "8787"))
    uvicorn.run("ai_gateway:app", host=host, port=port, reload=False)
