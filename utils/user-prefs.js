const CAMPUS_KEY = 'user-campus-v1'
const WEEK_GOAL_KEY = 'user-week-goal-v1'
const FEEDBACK_KEY = 'user-feedback-v1'

const CAMPUSES = [
  { key: 'all', name: '全部' },
  { key: 'siming', name: '思明' },
  { key: 'xiangan', name: '翔安' },
  { key: 'zhangzhou', name: '漳州' },
]

const WEEK_GOALS = [2, 3, 4, 5]

function getCampus() {
  const value = wx.getStorageSync(CAMPUS_KEY)
  return CAMPUSES.some((item) => item.key === value) ? value : 'all'
}

function getCampusName() {
  const key = getCampus()
  const found = CAMPUSES.find((item) => item.key === key)
  return found ? found.name : '全部'
}

function saveCampus(key) {
  const next = CAMPUSES.some((item) => item.key === key) ? key : 'all'
  wx.setStorageSync(CAMPUS_KEY, next)
  return next
}

function getWeekGoal() {
  const value = Number(wx.getStorageSync(WEEK_GOAL_KEY))
  return WEEK_GOALS.includes(value) ? value : 3
}

function saveWeekGoal(value) {
  const next = WEEK_GOALS.includes(Number(value)) ? Number(value) : 3
  wx.setStorageSync(WEEK_GOAL_KEY, next)
  return next
}

function loadFeedback() {
  const list = wx.getStorageSync(FEEDBACK_KEY)
  return Array.isArray(list) ? list : []
}

function saveFeedback(text) {
  const content = String(text || '').trim().slice(0, 200)
  if (!content) return { ok: false, reason: 'empty', message: '先写两句' }
  const list = loadFeedback()
  const entry = { text: content, at: Date.now() }
  try {
    wx.setStorageSync(FEEDBACK_KEY, [entry].concat(list).slice(0, 20))
    return { ok: true, entry }
  } catch (err) {
    return { ok: false, reason: 'storage', message: '没发出去，请稍后再试' }
  }
}

module.exports = {
  CAMPUSES,
  WEEK_GOALS,
  getCampus,
  getCampusName,
  saveCampus,
  getWeekGoal,
  saveWeekGoal,
  loadFeedback,
  saveFeedback,
}
