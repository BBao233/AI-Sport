/* 学生验证 / 台账 / 饮食：提交失败、校验字段、本地估算 */
const store = {}
let failSave = false

global.wx = {
  getStorageSync(key) {
    return store[key]
  },
  setStorageSync(key, value) {
    if (failSave) throw new Error('quota')
    store[key] = value
  },
  removeStorageSync(key) {
    delete store[key]
  },
  request(options) {
    if (typeof options.fail === 'function') options.fail({ errMsg: 'mock offline' })
  },
}

const studentVerifyService = require('../utils/student-verify-service')
const nutritionService = require('../utils/nutrition-service')
const nutritionAiService = require('../utils/nutrition-ai-service')

function assert(cond, message) {
  if (!cond) throw new Error(message)
}

function main() {
  const launch = studentVerifyService.describeUnionPayLaunch()
  assert(launch.ok === false, 'empty unionpay url should be unavailable')
  assert(launch.message.indexOf('学生证') !== -1, 'unionpay copy should point to photo')

  failSave = true
  const failedSubmit = studentVerifyService.submitVerification({ method: 'photo', photoPath: '/tmp/a.jpg' })
  assert(failedSubmit.ok === false, 'verify submit should fail when storage throws')
  assert(failedSubmit.message.indexOf('失败') !== -1, 'verify fail should have message')
  failSave = false

  const okSubmit = studentVerifyService.submitVerification({ method: 'photo', photoPath: '/tmp/a.jpg' })
  assert(okSubmit.ok === true, 'verify submit should succeed after storage recovers')
  assert(okSubmit.record.status === 'pending', 'verify submit should enter pending')

  const missingName = nutritionService.validateTrainingEntry({
    kind: 'strength',
    name: '',
    sets: 3,
    reps: 10,
  })
  assert(missingName.ok === false && missingName.field === 'name', 'training validation should mark name')

  const missingMinutes = nutritionService.validateTrainingEntry({
    kind: 'cardio',
    name: '夜跑',
    minutes: '',
  })
  assert(missingMinutes.ok === false && missingMinutes.field === 'minutes', 'cardio validation should mark minutes')

  failSave = true
  const failedMeal = nutritionService.addMealEntry({ name: '黄焖鸡', kcal: 650, protein: 32, carb: 70, fat: 24 }, 'lunch')
  assert(failedMeal === null, 'meal save should return null when storage throws')
  const failedTraining = nutritionService.addTrainingEntry({
    kind: 'strength',
    name: '深蹲',
    sets: 3,
    reps: 12,
  })
  assert(failedTraining === null, 'training save should return null when storage throws')
  failSave = false

  const savedMeal = nutritionService.addMealEntry({ name: '黄焖鸡', kcal: 650, protein: 32, carb: 70, fat: 24 }, 'lunch')
  assert(savedMeal && savedMeal.meals.length === 1, 'meal should persist after storage recovers')

  const local = nutritionAiService.getLocalEstimate({ name: '黄焖鸡米饭' })
  assert(local.source === 'local', 'local estimate source')
  assert(local.kcal === 650, `local 黄焖鸡 kcal, got ${local.kcal}`)

  console.log('record experience checks passed')
}

main()
