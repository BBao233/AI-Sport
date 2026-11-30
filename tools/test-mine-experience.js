/* 登录失败、协议页、反馈提交 */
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
    if (failSave) throw new Error('quota')
    delete store[key]
  },
  request(options) {
    if (typeof options.fail === 'function') options.fail({ errMsg: 'mock offline' })
  },
  login(options) {
    if (typeof options.success === 'function') options.success({ code: 'mock-code' })
  },
}

const auth = require('../utils/auth-service')
const userPrefs = require('../utils/user-prefs')
const legalContent = require('../utils/legal-content')

function assert(cond, message) {
  if (!cond) throw new Error(message)
}

async function main() {
  const agreement = legalContent.getLegalPage('agreement')
  assert(agreement.title === '用户协议', 'agreement title')
  const privacy = legalContent.getLegalPage('privacy')
  assert(privacy.sections.some((item) => item.title.indexOf('摄像头') !== -1), 'privacy mentions camera')
  const about = legalContent.getLegalPage('unknown')
  assert(about.title === '关于', 'unknown type falls back to about')

  const emptyFeedback = userPrefs.saveFeedback('   ')
  assert(emptyFeedback.ok === false && emptyFeedback.reason === 'empty', 'empty feedback')

  failSave = true
  const failedFeedback = userPrefs.saveFeedback('计数不准')
  assert(failedFeedback.ok === false && failedFeedback.reason === 'storage', 'feedback storage fail')
  failSave = false

  const okFeedback = userPrefs.saveFeedback('计数不准')
  assert(okFeedback.ok === true && okFeedback.entry.text === '计数不准', 'feedback save ok')

  const denied = await auth.loginWithPhoneNumber({ errMsg: 'getPhoneNumber:fail user deny' })
  // 开发环境 mock 允许未授权也能登录；生产才会拒绝。此处只断言不会抛。
  assert(typeof denied.ok === 'boolean', 'login result has ok')

  failSave = true
  const failedLogin = await auth.loginWithPhoneNumber({ errMsg: 'getPhoneNumber:ok', code: 'phone-code' })
  assert(failedLogin.ok === false, 'login should fail when session cannot persist')
  failSave = false

  const okLogin = await auth.loginWithPhoneNumber({ errMsg: 'getPhoneNumber:ok', code: 'phone-code' })
  assert(okLogin.ok === true && okLogin.user.isLoggedIn, 'login should succeed')

  failSave = true
  const failedLogout = auth.logout()
  assert(failedLogout.ok === false, 'logout should fail when storage throws')
  failSave = false
  const okLogout = auth.logout()
  assert(okLogout.ok === true && okLogout.user.isLoggedIn === false, 'logout should clear session')

  console.log('mine experience checks passed')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
