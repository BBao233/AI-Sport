const authService = require('./auth-service')
const studentVerifyService = require('./student-verify-service')

function getCurrentPage() {
  const pages = getCurrentPages()
  return pages[pages.length - 1] || null
}

async function requireLogin(page, copy = {}) {
  if (authService.isLoggedIn()) {
    authService.applySessionToApp(getApp())
    return true
  }

  const target = page || getCurrentPage()
  if (!target || typeof target.openLoginModal !== 'function') {
    return false
  }

  return target.openLoginModal({
    title: copy.title || copy.loginTitle || '',
    desc: copy.desc || copy.loginDesc || '',
  })
}

async function requireStudentVerified(page, copy = {}) {
  const loggedIn = await requireLogin(page, {
    title: copy.loginTitle || '请先登录',
    desc: copy.loginDesc || '登录后需完成学生验证。',
  })
  if (!loggedIn) return false

  if (studentVerifyService.isVerified()) {
    return true
  }

  const target = page || getCurrentPage()
  if (!target || typeof target.openStudentVerifyModal !== 'function') {
    wx.navigateTo({ url: studentVerifyService.getVerifyPageUrl() })
    return false
  }

  return target.openStudentVerifyModal({
    title: copy.title || '',
    desc: copy.desc || '',
  })
}

async function runProtected(page, action, options = {}) {
  const { needStudent = false } = options
  const allowed = needStudent ? await requireStudentVerified(page) : await requireLogin(page)

  if (!allowed) return false

  if (typeof action === 'function') {
    await action()
  }

  return true
}

module.exports = {
  requireLogin,
  requireStudentVerified,
  runProtected,
}
