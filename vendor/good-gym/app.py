"""
Good-GYM WebSocket API 服务
前后端分离版：接收客户端 Base64 视频帧，复用 RTMPose + ExerciseCounter 推理，返回 JSON 结果。
"""

from __future__ import annotations

import asyncio
import base64
import json
import logging
import os
import sys
from pathlib import Path
from typing import Any, Optional

import cv2
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

# 确保以项目根目录为工作目录（data/、models/ 使用相对路径）
BASE_DIR = Path(__file__).resolve().parent
os.chdir(BASE_DIR)
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from exercise_counters import ExerciseCounter
from core.rtmpose_processor import RTMPoseProcessor

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("good-gym-api")

# COCO 17 关键点名称（与 RTMPose / exercise_counters 一致）
COCO_KEYPOINT_NAMES = [
    "nose",
    "left_eye",
    "right_eye",
    "left_ear",
    "right_ear",
    "left_shoulder",
    "right_shoulder",
    "left_elbow",
    "right_elbow",
    "left_wrist",
    "right_wrist",
    "left_hip",
    "right_hip",
    "left_knee",
    "right_knee",
    "left_ankle",
    "right_ankle",
]

DEFAULT_EXERCISE = os.environ.get("DEFAULT_EXERCISE", "squat")
RTMPOSE_MODE = os.environ.get("RTMPOSE_MODE", "balanced")
RTMPOSE_DEVICE = os.environ.get("RTMPOSE_DEVICE", "cpu")

# 各动作在「上行阶段未完成」时的中文纠正提示
EXERCISE_LOW_PHASE_TIPS: dict[str, str] = {
    "squat": "请再蹲低一些，使大腿尽量与地面平行",
    "pushup": "身体再下放一些，胸部尽量靠近地面",
    "situp": "请继续卷起上半身，完成一次完整起坐",
    "bicep_curl": "请继续弯举，将哑铃/手臂抬至肩部附近",
    "lateral_raise": "请将手臂继续上举至肩部高度",
    "overhead_press": "请继续上推，手臂接近伸直",
    "leg_raise": "请将腿部继续抬高",
    "knee_raise": "请将膝盖继续向胸部方向抬起",
    "knee_press": "请继续完成压膝动作",
    "crunch": "请继续卷起腹部，完成卷腹幅度",
    "pullup": "请继续上拉，下巴尽量高过横杠",
}

app = FastAPI(
    title="Good-GYM Pose API",
    description="WebSocket 姿态检测与运动计数服务",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 全局推理锁：ONNX 推理非线程安全，串行化 GPU/CPU 调用
_inference_lock = asyncio.Lock()
_pose_processor: Optional[RTMPoseProcessor] = None


def get_pose_processor() -> RTMPoseProcessor:
    global _pose_processor
    if _pose_processor is None:
        counter = ExerciseCounter()
        logger.info(
            "初始化 RTMPose (mode=%s, device=%s)...",
            RTMPOSE_MODE,
            RTMPOSE_DEVICE,
        )
        _pose_processor = RTMPoseProcessor(
            exercise_counter=counter,
            mode=RTMPOSE_MODE,
            backend="onnxruntime",
            device=RTMPOSE_DEVICE,
        )
        if not hasattr(_pose_processor, "wholebody") or _pose_processor.wholebody is None:
            raise RuntimeError("RTMPose 模型初始化失败，请检查 models/ 目录或网络下载")
    return _pose_processor


def decode_base64_frame(image_b64: str) -> np.ndarray:
    """将 Base64 字符串解码为 OpenCV BGR 图像。"""
    if not image_b64:
        raise ValueError("空的 image/frame 字段")

    if "," in image_b64:
        image_b64 = image_b64.split(",", 1)[1]

    raw = base64.b64decode(image_b64, validate=False)
    buf = np.frombuffer(raw, dtype=np.uint8)
    frame = cv2.imdecode(buf, cv2.IMREAD_COLOR)
    if frame is None:
        raise ValueError("无法解码图像，请确认 Base64 为 JPEG/PNG 格式")
    return frame


def keypoints_to_coco_list(keypoints: Optional[np.ndarray]) -> list[list[float]]:
    """将 (17, 2) 关键点转为可 JSON 序列化的列表。"""
    if keypoints is None:
        return []
    kp = np.asarray(keypoints, dtype=np.float64)
    if kp.shape[0] < 17:
        padded = np.zeros((17, 2), dtype=np.float64)
        padded[: kp.shape[0]] = kp[:, :2]
        kp = padded
    return [[round(float(x), 2), round(float(y), 2)] for x, y in kp[:17]]


def load_exercise_meta() -> dict[str, dict[str, Any]]:
    """读取 exercises.json 元数据，用于纠正提示。"""
    path = BASE_DIR / "data" / "exercises.json"
    if not path.exists():
        return {}
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    return data.get("exercises", {})


EXERCISE_META = load_exercise_meta()
VALID_EXERCISES = set(EXERCISE_META.keys()) or {
    "squat",
    "pushup",
    "situp",
    "bicep_curl",
    "lateral_raise",
    "overhead_press",
    "leg_raise",
    "knee_raise",
    "knee_press",
    "crunch",
    "pullup",
}


def _is_keypoint_valid(point: np.ndarray) -> bool:
    return not (point[0] == 0 and point[1] == 0)


def _exercise_keypoints_visible(
    keypoints: np.ndarray, exercise_type: str, conf_threshold: float = 0.5
) -> bool:
    """检查当前动作所需关键点是否有效。"""
    configs = ExerciseCounter().exercise_configs
    cfg = configs.get(exercise_type)
    if not cfg:
        return True
    indices: set[int] = set()
    for side in ("left", "right"):
        indices.update(cfg["keypoints"].get(side, []))
    for idx in indices:
        if idx >= len(keypoints):
            return False
        if not _is_keypoint_valid(keypoints[idx]):
            return False
    return True


def build_feedback(
    exercise_type: str,
    keypoints: Optional[np.ndarray],
    angle: Optional[float],
    stage: Optional[str],
    count_increased: bool,
    exercise_counter: ExerciseCounter,
) -> str:
    """
    根据角度、阶段与阈值生成纠正提示语。
    原桌面版暂无独立纠正模块，此处基于 exercises.json 阈值推导。
    """
    if keypoints is None:
        return "未检测到人体，请确保全身入镜并保持光线充足"

    if not _exercise_keypoints_visible(keypoints, exercise_type):
        return "动作关键点不清晰，请调整站位或靠近镜头"

    if angle is None:
        return "无法计算关节角度，请检查是否遮挡关键部位"

    meta = EXERCISE_META.get(exercise_type, {})
    down_angle = meta.get("down_angle")
    up_angle = meta.get("up_angle")
    name_zh = meta.get("name_zh", exercise_type)

    if count_increased:
        return f"很好！完成 1 次{name_zh}，共 {exercise_counter.counter} 次"

    if down_angle is None or up_angle is None:
        return ""

    # 腿部独立计数动作
    if exercise_type in exercise_counter.leg_exercises:
        if exercise_counter.check_rep_timing():
            low_tip = EXERCISE_LOW_PHASE_TIPS.get(
                exercise_type, "请继续完成动作幅度"
            )
            left_stage = exercise_counter.leg_stages.get("left")
            right_stage = exercise_counter.leg_stages.get("right")
            if left_stage == "up" or right_stage == "up":
                mid = (up_angle + down_angle) / 2
                if angle > mid:
                    return low_tip
        return ""

    # 常规动作：stage == "up" 表示处于伸展位，需进入 down 阈值才算一次
    if stage == "up":
        # 反向动作（如弯举、引体）：up_angle < down_angle
        if up_angle < down_angle:
            if angle > down_angle:
                return EXERCISE_LOW_PHASE_TIPS.get(
                    exercise_type, "请继续完成动作幅度"
                )
        else:
            mid = (up_angle + down_angle) / 2
            if angle > mid:
                return EXERCISE_LOW_PHASE_TIPS.get(
                    exercise_type, "请继续完成动作幅度"
                )

    if stage == "down":
        return "保持节奏，准备下一次"

    return ""


def process_frame_sync(
    frame_bgr: np.ndarray,
    exercise_type: str,
    exercise_counter: ExerciseCounter,
) -> dict[str, Any]:
    """在 worker 线程中执行同步推理（避免阻塞 asyncio 事件循环）。"""
    processor = get_pose_processor()
    processor.exercise_counter = exercise_counter

    prev_count = exercise_counter.counter
    _, angle, _angle_point, keypoints = processor.process_frame(
        frame_bgr, exercise_type
    )

    count = exercise_counter.counter
    count_increased = count > prev_count
    stage = exercise_counter.stage

    feedback = build_feedback(
        exercise_type=exercise_type,
        keypoints=keypoints,
        angle=float(angle) if angle is not None else None,
        stage=stage,
        count_increased=count_increased,
        exercise_counter=exercise_counter,
    )

    return {
        "success": True,
        "exercise_type": exercise_type,
        "count": count,
        "stage": stage,
        "angle": round(float(angle), 1) if angle is not None else None,
        "keypoints": keypoints_to_coco_list(keypoints),
        "keypoint_names": COCO_KEYPOINT_NAMES,
        "feedback": feedback,
        "count_increased": count_increased,
    }


class PoseSession:
    """每个 WebSocket 连接独立的运动会话。"""

    def __init__(self, exercise_type: str = DEFAULT_EXERCISE) -> None:
        self.exercise_type = exercise_type
        self.counter = ExerciseCounter()

    def set_exercise(self, exercise_type: str) -> None:
        if exercise_type not in VALID_EXERCISES:
            raise ValueError(
                f"未知运动类型: {exercise_type}，可选: {sorted(VALID_EXERCISES)}"
            )
        self.exercise_type = exercise_type
        self.counter.reset_counter()

    def reset(self) -> None:
        self.counter.reset_counter()


def parse_client_message(raw: str) -> dict[str, Any]:
    try:
        return json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ValueError(f"无效的 JSON: {exc}") from exc


def extract_frame_b64(msg: dict[str, Any]) -> str:
    for key in ("frame", "image", "data", "img"):
        val = msg.get(key)
        if val:
            return str(val)
    raise ValueError("消息中缺少 frame / image 字段")


def extract_action(msg: dict[str, Any]) -> str:
    return str(msg.get("action") or msg.get("type") or "frame").lower()


@app.get("/")
async def root():
    return {
        "service": "Good-GYM Pose API",
        "websocket": "/ws/pose",
        "default_exercise": DEFAULT_EXERCISE,
        "valid_exercises": sorted(VALID_EXERCISES),
        "client_message_examples": {
            "frame": {
                "action": "frame",
                "exercise_type": "squat",
                "frame": "<base64 JPEG/PNG>",
            },
            "config": {"action": "config", "exercise_type": "pushup"},
            "reset": {"action": "reset"},
        },
    }


@app.get("/health")
async def health():
    try:
        get_pose_processor()
        return {"status": "ok", "model_loaded": True}
    except Exception as exc:
        return {"status": "degraded", "model_loaded": False, "error": str(exc)}


@app.websocket("/ws/pose")
async def websocket_pose(websocket: WebSocket):
    await websocket.accept()
    session = PoseSession(DEFAULT_EXERCISE)
    loop = asyncio.get_running_loop()

    await websocket.send_json(
        {
            "type": "connected",
            "message": "已连接 Good-GYM 姿态服务",
            "exercise_type": session.exercise_type,
            "valid_exercises": sorted(VALID_EXERCISES),
        }
    )

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = parse_client_message(raw)
                action = extract_action(msg)

                if action in ("ping", "heartbeat"):
                    await websocket.send_json({"type": "pong"})
                    continue

                if action in ("config", "set_exercise", "exercise"):
                    exercise_type = msg.get("exercise_type") or msg.get("exercise")
                    if not exercise_type:
                        raise ValueError("config 消息需包含 exercise_type")
                    session.set_exercise(str(exercise_type))
                    await websocket.send_json(
                        {
                            "type": "config_ack",
                            "success": True,
                            "exercise_type": session.exercise_type,
                            "count": 0,
                            "message": f"已切换为 {session.exercise_type}，计数已重置",
                        }
                    )
                    continue

                if action == "reset":
                    session.reset()
                    await websocket.send_json(
                        {
                            "type": "reset_ack",
                            "success": True,
                            "count": 0,
                            "message": "计数已重置",
                        }
                    )
                    continue

                if action not in ("frame", "image", "infer", "predict"):
                    raise ValueError(f"未知的 action: {action}")

                # 允许单帧消息覆盖运动类型（不重置计数）
                if msg.get("exercise_type"):
                    et = str(msg["exercise_type"])
                    if et not in VALID_EXERCISES:
                        raise ValueError(f"未知运动类型: {et}")
                    session.exercise_type = et

                frame_b64 = extract_frame_b64(msg)
                frame_bgr = decode_base64_frame(frame_b64)

                async with _inference_lock:
                    result = await loop.run_in_executor(
                        None,
                        process_frame_sync,
                        frame_bgr,
                        session.exercise_type,
                        session.counter,
                    )

                await websocket.send_json({"type": "result", **result})

            except ValueError as exc:
                await websocket.send_json(
                    {"type": "error", "success": False, "message": str(exc)}
                )
            except Exception as exc:
                logger.exception("处理帧时出错")
                await websocket.send_json(
                    {
                        "type": "error",
                        "success": False,
                        "message": f"服务器处理失败: {exc}",
                    }
                )

    except WebSocketDisconnect:
        logger.info("WebSocket 客户端断开")
    except Exception:
        logger.exception("WebSocket 会话异常结束")


@app.on_event("startup")
async def on_startup():
    loop = asyncio.get_running_loop()
    await loop.run_in_executor(None, get_pose_processor)
    logger.info("Good-GYM API 已启动，WebSocket 端点: /ws/pose")


if __name__ == "__main__":
    import uvicorn

    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run(
        "app:app",
        host=host,
        port=port,
        reload=False,
        log_level="info",
    )
