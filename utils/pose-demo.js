/**
 * 姿态服务连不上时的本机演示。
 * 协议与 backends/pose/pose_server.py 的计数、提示、关键点一致。
 */

function mix(a, b, t) {
  return a + (b - a) * t
}

function pt(x, y) {
  return [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000]
}

function squatKeypoints(t) {
  const noseY = mix(0.14, 0.24, t)
  const shoulderY = mix(0.24, 0.34, t)
  const hipY = mix(0.48, 0.64, t)
  const kneeY = mix(0.68, 0.76, t)
  const kneeXL = mix(0.41, 0.3, t)
  const kneeXR = mix(0.59, 0.7, t)
  return [
    pt(0.5, noseY),
    pt(0.47, noseY - 0.02),
    pt(0.53, noseY - 0.02),
    pt(0.44, noseY),
    pt(0.56, noseY),
    pt(0.36, shoulderY),
    pt(0.64, shoulderY),
    pt(0.3, shoulderY + 0.12),
    pt(0.7, shoulderY + 0.12),
    pt(0.28, shoulderY + 0.22),
    pt(0.72, shoulderY + 0.22),
    pt(0.42, hipY),
    pt(0.58, hipY),
    pt(kneeXL, kneeY),
    pt(kneeXR, kneeY),
    pt(0.38, 0.9),
    pt(0.62, 0.9),
  ]
}

function pushupKeypoints(t) {
  const shoulderY = mix(0.4, 0.54, t)
  const hipY = mix(0.56, 0.64, t)
  return [
    pt(0.5, shoulderY - 0.1),
    pt(0.47, shoulderY - 0.12),
    pt(0.53, shoulderY - 0.12),
    pt(0.44, shoulderY - 0.09),
    pt(0.56, shoulderY - 0.09),
    pt(0.34, shoulderY),
    pt(0.66, shoulderY),
    pt(mix(0.27, 0.36, t), mix(0.54, 0.6, t)),
    pt(mix(0.73, 0.64, t), mix(0.54, 0.6, t)),
    pt(0.24, 0.7),
    pt(0.76, 0.7),
    pt(0.4, hipY),
    pt(0.6, hipY),
    pt(0.38, 0.78),
    pt(0.62, 0.78),
    pt(0.36, 0.9),
    pt(0.64, 0.9),
  ]
}

function buildKeypoints(exercise, frames) {
  const phase = (frames % 16) / 16
  const depth = Math.sin(phase * Math.PI)
  if (exercise === 'pushup') return pushupKeypoints(depth)
  return squatKeypoints(depth)
}

function exerciseLabel(exercise) {
  if (exercise === 'pushup') return '俯卧撑'
  if (exercise === 'squat') return '深蹲'
  return '这个动作'
}

function stepFrame(exercise, frames, count) {
  const label = exerciseLabel(exercise)
  const countIncreased = frames % 8 === 0
  const nextCount = countIncreased ? count + 1 : count
  let feedback = '整个人留在画面里，我看着呢'
  if (countIncreased) {
    feedback = `${label}做完整了，按这个节奏再来一次`
  } else if (frames % 8 === 4) {
    feedback = exercise === 'pushup'
      ? '手肘别张太开，胸口再靠近地面一点'
      : '膝盖别往里扣，脚尖朝外一点'
  }
  return {
    exercise,
    count: nextCount,
    feedback,
    countIncreased,
    keypoints: buildKeypoints(exercise, frames),
  }
}

module.exports = {
  buildKeypoints,
  exerciseLabel,
  stepFrame,
}
