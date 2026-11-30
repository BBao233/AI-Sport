const runtimeConfig = require('./runtime-config')

let lastError = ''

function getLastError() {
  return lastError
}

function request(path, method, data) {
  const base = runtimeConfig.getEndpoint('apiBase')
  if (!base || typeof wx === 'undefined' || !wx.request) {
    lastError = 'offline'
    return Promise.resolve(null)
  }

  return new Promise((resolve) => {
    wx.request({
      url: `${base}${path}`,
      method,
      data: method === 'GET' ? undefined : (data || {}),
      timeout: 4000,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          lastError = ''
          resolve(res.data || {})
          return
        }
        lastError = 'http'
        resolve(null)
      },
      fail() {
        lastError = 'network'
        resolve(null)
      },
    })
  })
}

function pingHealth() {
  return request('/health', 'GET').then((data) => !!(data && data.ok))
}

function listActivities() {
  return request('/api/activities', 'GET').then((data) => {
    if (!data || !Array.isArray(data.activities)) return null
    return data.activities
  })
}

function seedActivities(activities) {
  return request('/api/activities/seed', 'POST', { activities })
}

function pushActivity(activity) {
  if (!activity || !activity.id) return Promise.resolve(null)
  return request('/api/activities', 'POST', { activity })
}

function listMessages(roomId) {
  if (!roomId) return Promise.resolve(null)
  return request(`/api/rooms/${encodeURIComponent(roomId)}/messages`, 'GET').then((data) => {
    if (!data || !Array.isArray(data.messages)) return null
    return data.messages
  })
}

function pushMessage(roomId, message) {
  if (!roomId || !message) return Promise.resolve(null)
  return request(`/api/rooms/${encodeURIComponent(roomId)}/messages`, 'POST', { message })
}

function joinMatch(payload) {
  return request('/api/match/join', 'POST', payload || {})
}

function matchStatus(matchId) {
  if (!matchId) return Promise.resolve(null)
  return request(`/api/match/${encodeURIComponent(matchId)}`, 'GET')
}

function cancelMatchTicket(matchId) {
  if (!matchId) return Promise.resolve(null)
  return request('/api/match/cancel', 'POST', { matchId })
}

module.exports = {
  listActivities,
  seedActivities,
  pushActivity,
  listMessages,
  pushMessage,
  joinMatch,
  matchStatus,
  cancelMatchTicket,
  pingHealth,
  getLastError,
}
