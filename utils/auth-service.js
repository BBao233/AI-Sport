const SESSION_KEY = 'user-session-v1'

const runtimeConfig = require('./runtime-config')

// 开发环境走本地 mock；生产环境走 loginApi，由服务端用 code 换手机号。
const USE_LOCAL_MOCK = runtimeConfig.isDevelopment()
const LOGIN_API = runtimeConfig.getEndpoint('loginApi')

const GUEST_USER = {
  id: 'guest',
  nickname: '未登录',
  phone: '',
  phoneMasked: '',
  avatarText: '登',
  level: 1,
  tags: [],
  isLoggedIn: false,
}

function maskPhone(phone) {
  if (!phone || phone.length < 7) return phone
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`
}

function buildNickname(phoneMasked) {
  return `用户${phoneMasked.slice(-4)}`
}

function loadSession() {
  return wx.getStorageSync(SESSION_KEY) || null
}

function saveSession(session) {
  try {
    wx.setStorageSync(SESSION_KEY, session)
    return true
  } catch (err) {
    return false
  }
}

function clearSession() {
  try {
    wx.removeStorageSync(SESSION_KEY)
    return true
  } catch (err) {
    return false
  }
}

function isLoggedIn() {
  const session = loadSession()
  return !!(session && session.isLoggedIn && session.phone)
}

function getCurrentUser() {
  const session = loadSession()
  if (session && session.isLoggedIn) {
    return session
  }
  return Object.assign({}, GUEST_USER)
}

function applySessionToApp(app) {
  if (!app || !app.globalData) return getCurrentUser()
  const user = getCurrentUser()
  app.globalData.userInfo = user
  return user
}

function createMockPhone(code) {
  const seed = (code || '').replace(/\D/g, '').slice(-8) || String(Date.now()).slice(-8)
  return `138${seed.padStart(8, '0').slice(0, 8)}`
}

function requestPhoneByCode(phoneCode, wxCode) {
  return new Promise((resolve, reject) => {
    if (!LOGIN_API) {
      reject(new Error('未配置手机号登录接口'))
      return
    }

    wx.request({
      url: LOGIN_API,
      method: 'POST',
      header: { 'content-type': 'application/json' },
      data: { phoneCode, wxCode },
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300 && res.data && res.data.phone) {
          resolve(res.data.phone)
          return
        }
        reject(new Error((res.data && res.data.message) || '登录失败'))
      },
      fail: () => reject(new Error('网络异常，请稍后重试')),
    })
  })
}

async function resolvePhoneNumber(detail, wxLoginCode) {
  if (USE_LOCAL_MOCK || !LOGIN_API) {
    return createMockPhone(detail.code)
  }
  return requestPhoneByCode(detail.code, wxLoginCode)
}

async function loginWithPhoneNumber(detail) {
  const authorized = !!(detail && detail.errMsg === 'getPhoneNumber:ok' && detail.code)

  // 生产环境必须拿到真实手机号授权；开发 mock 可跳过
  if (!authorized && !USE_LOCAL_MOCK) {
    return {
      ok: false,
      message: detail && detail.errno === 1400001 ? '请先配置隐私保护指引' : '需要授权手机号才能登录',
    }
  }

  try {
    const loginResult = await new Promise((resolve, reject) => {
      wx.login({
        success: resolve,
        fail: reject,
      })
    })

    if (!loginResult.code) {
      return { ok: false, message: '微信登录失败，请重试' }
    }

    // mock 下即使没有真实 code，也用本地种子生成手机号，方便演示
    const phoneDetail = authorized ? detail : { code: loginResult.code }
    const phone = await resolvePhoneNumber(phoneDetail, loginResult.code)
    const phoneMasked = maskPhone(phone)
    const session = {
      id: `u_${phone.slice(-4)}_${Date.now()}`,
      nickname: buildNickname(phoneMasked),
      phone,
      phoneMasked,
      avatarText: phoneMasked.slice(-1),
      level: 12,
      tags: ['跑步', '健身', '篮球'],
      isLoggedIn: true,
      loginAt: Date.now(),
      wxLoginCode: loginResult.code,
    }

    if (!saveSession(session)) {
      return { ok: false, message: '登录状态没存上，请稍后再试' }
    }

    return {
      ok: true,
      message: '登录成功',
      user: session,
    }
  } catch (error) {
    return {
      ok: false,
      message: error.message || '登录失败，请稍后重试',
    }
  }
}

function logout() {
  if (!clearSession()) {
    return {
      ok: false,
      message: '退出失败，请稍后再试',
      user: getCurrentUser(),
    }
  }
  return {
    ok: true,
    message: '已退出登录',
    user: Object.assign({}, GUEST_USER),
  }
}

function ensureLogin(app, options = {}) {
  const page = getCurrentPages().pop()
  if (page && typeof page.openLoginModal === 'function') {
    return page.openLoginModal()
  }
  return null
}

module.exports = {
  SESSION_KEY,
  GUEST_USER,
  isLoggedIn,
  getCurrentUser,
  applySessionToApp,
  loginWithPhoneNumber,
  logout,
  ensureLogin,
  maskPhone,
}
