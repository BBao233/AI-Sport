const VERIFY_KEY = 'student-verify-v1'

const STATUS = {
  UNVERIFIED: 'unverified',
  PENDING: 'pending',
  VERIFIED: 'verified',
}

const METHOD_LABELS = {
  unionpay: '云闪付大学生认证',
  photo: '实体学生证照片',
}

// 正式接入时替换为云闪付大学生认证 H5 / 小程序跳转地址。
const UNIONPAY_VERIFY_URL = ''

function loadRecord() {
  return wx.getStorageSync(VERIFY_KEY) || {
    status: STATUS.UNVERIFIED,
    method: '',
    submittedAt: 0,
    verifiedAt: 0,
    photoPath: '',
  }
}

function saveRecord(record) {
  try {
    wx.setStorageSync(VERIFY_KEY, record)
    return true
  } catch (err) {
    return false
  }
}

function isVerified() {
  return loadRecord().status === STATUS.VERIFIED
}

function isPending() {
  return loadRecord().status === STATUS.PENDING
}

function getStatusMeta() {
  const record = loadRecord()

  if (record.status === STATUS.VERIFIED) {
    return {
      status: record.status,
      label: '已验证',
      desc: '可以找搭子、组局、即时约了',
      tone: 'success',
    }
  }

  if (record.status === STATUS.PENDING) {
    return {
      status: record.status,
      label: '审核中',
      desc: '审核通过后就能用找搭子功能，不用重复提交',
      tone: 'pending',
    }
  }

  return {
    status: STATUS.UNVERIFIED,
    label: '未验证',
    desc: '找搭子需要先确认一次学生身份',
    tone: 'default',
  }
}

function getVerifyPageUrl() {
  return '/package-extra/verify/student'
}

function submitVerification(payload = {}) {
  const method = payload.method || 'photo'
  const record = {
    status: STATUS.PENDING,
    method,
    methodLabel: METHOD_LABELS[method] || '学生身份验证',
    submittedAt: Date.now(),
    verifiedAt: 0,
    photoPath: payload.photoPath || '',
  }

  if (!saveRecord(record)) {
    return {
      ok: false,
      message: '提交失败，请稍后再试',
      record: loadRecord(),
    }
  }

  return {
    ok: true,
    message: '已提交验证，审核通过后将自动解锁',
    record,
  }
}

function markVerified(method) {
  const current = loadRecord()
  const record = Object.assign({}, current, {
    status: STATUS.VERIFIED,
    method: method || current.method || 'unionpay',
    methodLabel: METHOD_LABELS[method || current.method] || '学生身份验证',
    verifiedAt: Date.now(),
  })

  if (!saveRecord(record)) {
    return {
      ok: false,
      message: '验证状态没存上，请稍后再试',
      record: current,
    }
  }

  return {
    ok: true,
    message: '学生身份验证已通过',
    record,
  }
}

function resetVerification() {
  try {
    wx.removeStorageSync(VERIFY_KEY)
    return true
  } catch (err) {
    return false
  }
}

function describeUnionPayLaunch() {
  if (UNIONPAY_VERIFY_URL) {
    return {
      ok: true,
      mode: 'webview',
      url: UNIONPAY_VERIFY_URL,
      message: '正在打开云闪付认证',
    }
  }

  return {
    ok: false,
    mode: 'unavailable',
    message: '云闪付暂未开通，请改用学生证照片',
  }
}

module.exports = {
  STATUS,
  METHOD_LABELS,
  UNIONPAY_VERIFY_URL,
  isVerified,
  isPending,
  getStatusMeta,
  getVerifyPageUrl,
  loadRecord,
  submitVerification,
  markVerified,
  resetVerification,
  describeUnionPayLaunch,
}
