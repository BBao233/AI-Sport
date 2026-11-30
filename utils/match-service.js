const MATCH_TIMEOUT_SECONDS = 20
const POLL_INTERVAL_MS = 1200
const ROOM_CONTEXT_KEY = 'buddy-room-context'
const UNREAD_KEY = 'buddy-room-unread-v1'
const DEMO_SUCCESS_MS = 1400
const POLL_FAIL_LIMIT = 3
const plazaApi = require('./plaza-api')

let activeTicket = null
let ticketSeed = 1000

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function createRoomId() {
  return `room_${Date.now()}_${Math.floor(Math.random() * 1000)}`
}

function createMatchedUser(matchKind) {
  const candidates = {
    instant: {
      id: 'u_2002',
      nickname: '小林',
      avatarText: '林',
      level: 13,
      tags: ['夜跑', '篮球'],
      partnerContact: 'lin_run_xmu',
    },
    schedule: {
      id: 'u_2008',
      nickname: '阿晴',
      avatarText: '晴',
      level: 11,
      tags: ['羽毛球', '剧本杀'],
      partnerContact: 'qing_badminton',
    },
  }

  return candidates[matchKind] || candidates.instant
}

function toMatchedResult(ticket, remote) {
  const targetUser = (remote && remote.targetUser) || createMatchedUser(ticket.matchKind)
  return {
    status: 'matched',
    roomId: (remote && remote.roomId) || createRoomId(),
    targetUser,
    matchKind: ticket.matchKind,
    goal: ticket.goal,
    campus: ticket.campus,
    goalKey: ticket.goalKey,
    campusKey: ticket.campusKey,
    userId: ticket.userId,
    shared: !!(remote && remote.roomId),
  }
}

function buildTicketFields(payload) {
  return {
    matchKind: payload.matchKind || 'instant',
    userId: payload.userId || '',
    goal: payload.goal || '',
    campus: payload.campus || '',
    goalKey: payload.goalKey || '',
    campusKey: payload.campusKey || '',
    startedAt: Date.now(),
  }
}

function startDemoTicket(payload = {}) {
  ticketSeed += 1
  activeTicket = Object.assign(buildTicketFields(payload), {
    matchId: `m_${ticketSeed}`,
    remote: false,
    demo: true,
    successAfter: DEMO_SUCCESS_MS,
  })
  return {
    matchId: activeTicket.matchId,
    status: 'matching',
    pollInterval: POLL_INTERVAL_MS,
    timeoutSeconds: MATCH_TIMEOUT_SECONDS,
    source: 'demo',
  }
}

async function startMatch(payload = {}) {
  if (payload.demo) {
    return startDemoTicket(payload)
  }

  const remote = await plazaApi.joinMatch({
    userId: payload.userId || '',
    nickname: payload.nickname || '同学',
    avatarText: payload.avatarText || '同',
    campus: payload.campusKey || '',
    goal: payload.goalKey || '',
  })

  if (remote && remote.matchId) {
    activeTicket = Object.assign(buildTicketFields(payload), {
      matchId: remote.matchId,
      remote: true,
      pendingResult: remote.status === 'matched' ? remote : null,
      pollFails: 0,
    })
    return {
      matchId: remote.matchId,
      status: 'matching',
      pollInterval: 1000,
      timeoutSeconds: MATCH_TIMEOUT_SECONDS,
      source: 'plaza',
    }
  }

  return {
    matchId: '',
    status: 'offline',
    timeoutSeconds: MATCH_TIMEOUT_SECONDS,
    source: 'offline',
    message: '连不上组局服务。确认本机 plaza_server 开着（8787）后再试。',
  }
}

async function getMatchStatus(matchId) {
  if (!activeTicket || activeTicket.matchId !== matchId) {
    return { status: 'cancelled' }
  }

  if (activeTicket.remote) {
    if (activeTicket.pendingResult) {
      const ticket = activeTicket
      const remote = ticket.pendingResult
      activeTicket = null
      return toMatchedResult(ticket, remote)
    }

    const remote = await plazaApi.matchStatus(matchId)
    if (remote && remote.status === 'matched') {
      const ticket = activeTicket
      activeTicket = null
      return toMatchedResult(ticket, remote)
    }
    if (remote && remote.status === 'cancelled') {
      activeTicket = null
      return { status: 'cancelled' }
    }
    if (remote && remote.status === 'matching') {
      activeTicket.pollFails = 0
      return { status: 'matching' }
    }
    if (!remote) {
      activeTicket.pollFails = (activeTicket.pollFails || 0) + 1
      if (activeTicket.pollFails >= POLL_FAIL_LIMIT) {
        activeTicket = null
        return {
          status: 'error',
          message: '匹配状态连不上了，请检查网络后再试。',
        }
      }
    }
    return { status: 'matching' }
  }

  await wait(260)

  const elapsedMs = Date.now() - activeTicket.startedAt
  if (elapsedMs >= (activeTicket.successAfter || DEMO_SUCCESS_MS)) {
    const ticket = activeTicket
    activeTicket = null
    return toMatchedResult(ticket, null)
  }

  return { status: 'matching' }
}

async function cancelMatch(matchId) {
  if (activeTicket && activeTicket.remote && activeTicket.matchId === matchId) {
    activeTicket = null
    await plazaApi.cancelMatchTicket(matchId)
    return { status: 'cancelled' }
  }

  await wait(180)
  if (activeTicket && activeTicket.matchId === matchId) {
    activeTicket = null
  }
  return { status: 'cancelled' }
}

function buildInstantRoomContext(result, options = {}, previousContext) {
  const matchedUser = result.targetUser || options.matchedUser || null
  const roomId = result.roomId || (previousContext && previousContext.roomId) || ''
  const goal = options.goal || result.goal || ''
  const campus = options.campus || result.campus || ''
  const sameRoom =
    previousContext &&
    previousContext.roomId === roomId &&
    Array.isArray(previousContext.messages) &&
    previousContext.messages.length > 0

  const tagsText =
    matchedUser && Array.isArray(matchedUser.tags) ? matchedUser.tags.join(' / ') : ''

  const messages = sameRoom
    ? previousContext.messages
    : [
        {
          id: 1,
          role: 'system',
          content: `匹配成功！已为你和${matchedUser ? matchedUser.nickname : '搭子'}建好聊天室，可以先约见面地点。`,
        },
      ]

  return {
    roomId,
    activityId: '',
    activityTitle: '',
    isGroup: false,
    matchedUser: matchedUser
      ? Object.assign({}, matchedUser, { tagsText: matchedUser.tagsText || tagsText })
      : null,
    groupMembers: [],
    memberCount: 0,
    maxMembers: 0,
    matchKind: result.matchKind || options.matchKind || 'instant',
    goal,
    time: options.time || '今天',
    campus,
    location: '',
    myContact: (previousContext && sameRoom && previousContext.myContact) || '',
    partnerContact:
      (matchedUser && matchedUser.partnerContact) ||
      (previousContext && sameRoom && previousContext.partnerContact) ||
      '',
    currentUserId: options.userId || result.userId || '',
    messages,
  }
}

function saveRoomContext(context) {
  wx.setStorageSync(ROOM_CONTEXT_KEY, context)
}

function getRoomContext() {
  return wx.getStorageSync(ROOM_CONTEXT_KEY) || null
}

function clearRoomContext() {
  wx.removeStorageSync(ROOM_CONTEXT_KEY)
}

function clearRoomContextIfActivity(activityId) {
  if (!activityId) return
  const context = getRoomContext()
  if (context && context.activityId === activityId) {
    clearRoomContext()
  }
}

function getHourBaseOnline(hour) {
  if (hour >= 7 && hour < 11) return 96
  if (hour >= 11 && hour < 14) return 138
  if (hour >= 14 && hour < 18) return 152
  if (hour >= 18 && hour < 22) return 168
  if (hour >= 22 || hour < 1) return 88
  return 54
}

function getFakeOnlineStats() {
  const now = new Date()
  const hour = now.getHours()
  const minuteBucket = Math.floor(now.getMinutes() / 5)
  const jitter = ((hour * 17 + minuteBucket * 3 + now.getDate()) % 17) - 8
  const onlineCount = Math.max(28, getHourBaseOnline(hour) + jitter)
  const discussRatio = 0.15 + ((minuteBucket % 5) * 0.04)
  const discussingCount = Math.max(3, Math.round(onlineCount * discussRatio))

  return {
    onlineCount,
    discussingCount,
  }
}

function loadUnreadMap() {
  try {
    return wx.getStorageSync(UNREAD_KEY) || {}
  } catch (err) {
    return {}
  }
}

function saveUnreadMap(map) {
  try {
    wx.setStorageSync(UNREAD_KEY, map || {})
  } catch (err) {
    // ignore storage errors in preview
  }
}

function markRoomRead(roomId, lastMessageAt) {
  if (!roomId) return
  const map = loadUnreadMap()
  map[roomId] = {
    lastReadAt: lastMessageAt || Date.now(),
  }
  saveUnreadMap(map)
}

function getRoomLastReadAt(roomId) {
  if (!roomId) return 0
  const item = loadUnreadMap()[roomId]
  return (item && item.lastReadAt) || 0
}

function countUnreadMessages(messages, options = {}) {
  const userId = options.userId || ''
  const lastReadAt = Number(options.lastReadAt) || 0
  if (!Array.isArray(messages) || lastReadAt <= 0) return 0

  return messages.filter((item) => {
    if (!item || item.role === 'system') return false
    if (userId && item.senderId && item.senderId === userId) return false
    return (Number(item.sentAt) || 0) > lastReadAt
  }).length
}

function mergeRoomMessages(localMessages, remoteMessages) {
  const kept = {}
  ;(localMessages || []).forEach((item) => {
    if (!item) return
    if (item.role === 'system') {
      kept[`system-${item.id}`] = item
      return
    }
    if (item.id != null) kept[item.id] = item
  })
  ;(remoteMessages || []).forEach((item) => {
    if (!item || item.id == null) return
    const existing = kept[item.id]
    if (existing && (existing.sendStatus === 'failed' || existing.sendStatus === 'sending')) {
      return
    }
    kept[item.id] = item
  })
  const next = Object.keys(kept).map((key) => kept[key])
  next.sort((a, b) => (Number(a.sentAt) || 0) - (Number(b.sentAt) || 0))
  return next
}

function latestMessageAt(messages) {
  if (!Array.isArray(messages) || !messages.length) return Date.now()
  return messages.reduce((latest, item) => {
    const sentAt = Number(item && item.sentAt) || 0
    return sentAt > latest ? sentAt : latest
  }, 0) || Date.now()
}

async function countUnreadForRoom(roomId, userId) {
  if (!roomId) return 0
  const lastReadAt = getRoomLastReadAt(roomId)
  if (lastReadAt <= 0) return 0

  const remote = await plazaApi.listMessages(roomId)
  if (remote) {
    return countUnreadMessages(remote, { userId, lastReadAt })
  }

  const context = getRoomContext()
  if (context && context.roomId === roomId) {
    return countUnreadMessages(context.messages, { userId, lastReadAt })
  }
  return 0
}

module.exports = {
  MATCH_TIMEOUT_SECONDS,
  POLL_INTERVAL_MS,
  ROOM_CONTEXT_KEY,
  startMatch,
  getMatchStatus,
  cancelMatch,
  buildInstantRoomContext,
  saveRoomContext,
  getRoomContext,
  clearRoomContext,
  clearRoomContextIfActivity,
  getFakeOnlineStats,
  markRoomRead,
  getRoomLastReadAt,
  countUnreadMessages,
  countUnreadForRoom,
  mergeRoomMessages,
  latestMessageAt,
}
