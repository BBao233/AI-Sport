/**
 * 动作检测结果回写事件总线（E-06）。
 * diet / ledger 等业务页可订阅，本模块不直接改动对方业务逻辑。
 *
 * 用法：
 *   const poseEvent = require('../../utils/pose-event')
 *   poseEvent.onResult((payload) => { ... })
 *   poseEvent.emitResult({ exercise, count, feedback, at })
 */

const RESULT_EVENT = 'pose:result'
const STATUS_EVENT = 'pose:status'

function getBus() {
  if (typeof wx !== 'undefined' && wx && typeof wx.$poseEventBus === 'object' && wx.$poseEventBus) {
    return wx.$poseEventBus
  }

  const bus = {
    resultListeners: [],
    statusListeners: [],
  }

  if (typeof wx !== 'undefined' && wx) {
    wx.$poseEventBus = bus
  }

  return bus
}

function onResult(handler) {
  if (typeof handler !== 'function') return function noop() {}
  const bus = getBus()
  bus.resultListeners.push(handler)
  return function off() {
    bus.resultListeners = bus.resultListeners.filter((fn) => fn !== handler)
  }
}

function onStatus(handler) {
  if (typeof handler !== 'function') return function noop() {}
  const bus = getBus()
  bus.statusListeners.push(handler)
  return function off() {
    bus.statusListeners = bus.statusListeners.filter((fn) => fn !== handler)
  }
}

function emitResult(payload) {
  const event = {
    type: RESULT_EVENT,
    exercise: (payload && payload.exercise) || 'squat',
    count: Number((payload && payload.count) || 0),
    feedback: (payload && payload.feedback) || '',
    countIncreased: !!(payload && payload.countIncreased),
    at: (payload && payload.at) || Date.now(),
  }

  getBus().resultListeners.forEach((handler) => {
    try {
      handler(event)
    } catch (error) {
      console.warn('[pose-event] result listener error', error)
    }
  })

  return event
}

function emitStatus(payload) {
  const event = {
    type: STATUS_EVENT,
    status: (payload && payload.status) || 'unknown',
    message: (payload && payload.message) || '',
    at: (payload && payload.at) || Date.now(),
  }

  getBus().statusListeners.forEach((handler) => {
    try {
      handler(event)
    } catch (error) {
      console.warn('[pose-event] status listener error', error)
    }
  })

  return event
}

module.exports = {
  RESULT_EVENT,
  STATUS_EVENT,
  onResult,
  onStatus,
  emitResult,
  emitStatus,
}
