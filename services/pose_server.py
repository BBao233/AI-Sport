"""
最小可运行姿态检测 Mock 服务。
协议对齐小程序 pages/index：WebSocket /ws/pose
- 客户端发送 {"action":"config","exercise_type":"squat"}
- 客户端发送 {"action":"frame", ...}
- 服务端返回 {"type":"result","success":true,"count":N,"feedback":"...","count_increased":bool}
无真实模型时用计数模拟，便于联调失败态与成功态。
"""

from __future__ import annotations

import json
import math
import os
from typing import Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect

app = FastAPI(title="Pose Mock Service", version="1.0.0")

EXERCISE_LABELS = {
    "squat": "深蹲",
    "pushup": "俯卧撑",
}


def _pt(x: float, y: float) -> list[float]:
    return [round(x, 4), round(y, 4)]


def _mix(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def _squat_keypoints(t: float) -> list[list[float]]:
    # t=0 站直，t=1 蹲到底。坐标是画面内 0~1，方便小程序直接画。
    nose_y = _mix(0.14, 0.24, t)
    shoulder_y = _mix(0.24, 0.34, t)
    hip_y = _mix(0.48, 0.64, t)
    knee_y = _mix(0.68, 0.76, t)
    knee_x_l = _mix(0.41, 0.30, t)
    knee_x_r = _mix(0.59, 0.70, t)
    return [
        _pt(0.50, nose_y),
        _pt(0.47, nose_y - 0.02),
        _pt(0.53, nose_y - 0.02),
        _pt(0.44, nose_y),
        _pt(0.56, nose_y),
        _pt(0.36, shoulder_y),
        _pt(0.64, shoulder_y),
        _pt(0.30, shoulder_y + 0.12),
        _pt(0.70, shoulder_y + 0.12),
        _pt(0.28, shoulder_y + 0.22),
        _pt(0.72, shoulder_y + 0.22),
        _pt(0.42, hip_y),
        _pt(0.58, hip_y),
        _pt(knee_x_l, knee_y),
        _pt(knee_x_r, knee_y),
        _pt(0.38, 0.90),
        _pt(0.62, 0.90),
    ]


def _pushup_keypoints(t: float) -> list[list[float]]:
    # t=0 手臂撑直，t=1 胸口靠近地面
    shoulder_y = _mix(0.40, 0.54, t)
    hip_y = _mix(0.56, 0.64, t)
    return [
        _pt(0.50, shoulder_y - 0.10),
        _pt(0.47, shoulder_y - 0.12),
        _pt(0.53, shoulder_y - 0.12),
        _pt(0.44, shoulder_y - 0.09),
        _pt(0.56, shoulder_y - 0.09),
        _pt(0.34, shoulder_y),
        _pt(0.66, shoulder_y),
        _pt(_mix(0.27, 0.36, t), _mix(0.54, 0.60, t)),
        _pt(_mix(0.73, 0.64, t), _mix(0.54, 0.60, t)),
        _pt(0.24, 0.70),
        _pt(0.76, 0.70),
        _pt(0.40, hip_y),
        _pt(0.60, hip_y),
        _pt(0.38, 0.78),
        _pt(0.62, 0.78),
        _pt(0.36, 0.90),
        _pt(0.64, 0.90),
    ]


def build_keypoints(exercise: str, frames: int) -> list[list[float]]:
    phase = (frames % 16) / 16.0
    depth = math.sin(phase * math.pi)
    if exercise == "pushup":
        return _pushup_keypoints(depth)
    return _squat_keypoints(depth)


def exercise_label(exercise: str) -> str:
    return EXERCISE_LABELS.get(exercise, "这个动作")


@app.get("/health")
async def health() -> dict[str, Any]:
    return {"ok": True, "endpoint": "/ws/pose"}


@app.websocket("/ws/pose")
async def ws_pose(websocket: WebSocket) -> None:
    await websocket.accept()
    exercise = "squat"
    count = 0
    frames = 0

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                message = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_json(
                    {"type": "error", "message": "消息不是合法 JSON，请检查客户端协议"}
                )
                continue

            action = message.get("action")
            if action == "config":
                next_exercise = message.get("exercise_type") or exercise
                if next_exercise != exercise:
                    exercise = next_exercise
                    count = 0
                    frames = 0
                label = exercise_label(exercise)
                await websocket.send_json(
                    {
                        "type": "result",
                        "success": True,
                        "exercise_type": exercise,
                        "count": count,
                        "feedback": f"好，现在做{label}，整个人留在画面里",
                        "count_increased": False,
                        "angle": 0,
                        "stage": "ready",
                        "keypoints": build_keypoints(exercise, frames),
                    }
                )
                continue

            if action == "frame":
                frames += 1
                exercise = message.get("exercise_type") or exercise
                label = exercise_label(exercise)
                # 每约 8 帧模拟完成一次，便于演示计数
                count_increased = frames % 8 == 0
                if count_increased:
                    count += 1
                    feedback = f"{label}做完整了，按这个节奏再来一次"
                elif frames % 8 == 4:
                    feedback = (
                        "手肘别张太开，胸口再靠近地面一点"
                        if exercise == "pushup"
                        else "膝盖别往里扣，脚尖朝外一点"
                    )
                else:
                    feedback = "我看着呢，整个人留在画面里"

                await websocket.send_json(
                    {
                        "type": "result",
                        "success": True,
                        "exercise_type": exercise,
                        "count": count,
                        "feedback": feedback,
                        "count_increased": count_increased,
                        "angle": 90 + (frames % 40),
                        "stage": "down" if frames % 8 < 4 else "up",
                        "keypoints": build_keypoints(exercise, frames),
                    }
                )
                continue

            await websocket.send_json(
                {
                    "type": "error",
                    "message": f"未知 action: {action or 'empty'}，支持 config / frame",
                }
            )
    except WebSocketDisconnect:
        return


if __name__ == "__main__":
    import uvicorn

    host = os.getenv("POSE_HOST", "127.0.0.1")
    port = int(os.getenv("POSE_PORT", "8000"))
    uvicorn.run("pose_server:app", host=host, port=port, reload=False)
