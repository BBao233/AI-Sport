const fs = require('fs')
const path = require('path')

const STATE_PATH = path.join(__dirname, '..', 'data', 'plaza-state.json')

const activities = []
const messagesByRoom = {}
let seeded = false
const waitingMatches = []
const matchResults = {}

function activityHealthy(item) {
  return !!(
    item &&
    item.id &&
    item.title &&
    item.sport &&
    item.campus &&
    item.roomId &&
    Array.isArray(item.members) &&
    Number(item.maxMembers) > 0
  )
}

function listActivities() {
  return activities
}

function seedActivities(list) {
  if (!Array.isArray(list)) {
    seeded = true
    saveState()
    return activities
  }

  const indexById = {}
  activities.forEach((item, index) => {
    if (item && item.id) indexById[item.id] = index
  })

  list.forEach((item) => {
    if (!item || !item.id) return
    if (Object.prototype.hasOwnProperty.call(indexById, item.id)) {
      const current = activities[indexById[item.id]]
      if (activityHealthy(item) && !activityHealthy(current)) {
        activities[indexById[item.id]] = item
      }
      return
    }
    activities.push(item)
    indexById[item.id] = activities.length - 1
  })

  // 丢掉无法在广场展示的残缺记录，避免污染客户端
  const healthyOnly = activities.filter(activityHealthy)
  activities.splice(0, activities.length, ...healthyOnly)
  seeded = true
  saveState()
  return activities
}

function saveActivity(activity) {
  if (!activity || !activity.id) return null
  const index = activities.findIndex((item) => item.id === activity.id)
  if (index >= 0) activities[index] = activity
  else activities.unshift(activity)
  seeded = true
  saveState()
  return activity
}

function listMessages(roomId) {
  return messagesByRoom[roomId] ? messagesByRoom[roomId].slice() : []
}

function addMessage(roomId, message) {
  if (!roomId || !message) return []
  if (!messagesByRoom[roomId]) messagesByRoom[roomId] = []
  const exists = messagesByRoom[roomId].some(
    (item) => item.id === message.id && item.content === message.content
  )
  if (!exists) messagesByRoom[roomId].push(message)
  saveState()
  return messagesByRoom[roomId].slice()
}

function userCard(ticket) {
  const goal = ticket.goal || ''
  return {
    id: ticket.userId,
    nickname: ticket.nickname || '同学',
    avatarText: ticket.avatarText || '同',
    tags: goal ? [goal] : ['现在有空'],
  }
}

function matchedPayload(me, other, roomId) {
  return {
    status: 'matched',
    matchId: me.matchId,
    roomId,
    targetUser: userCard(other),
    goal: me.goal || '',
    campus: me.campus || '',
  }
}

function joinMatch(body) {
  const userId = String((body && body.userId) || '')
  if (!userId) return null

  for (let i = waitingMatches.length - 1; i >= 0; i -= 1) {
    if (waitingMatches[i].userId === userId) waitingMatches.splice(i, 1)
  }

  const me = {
    matchId: `srv_${Date.now()}_${Math.floor(Math.random() * 900) + 100}`,
    userId,
    nickname: (body && body.nickname) || '同学',
    avatarText: (body && body.avatarText) || '同',
    campus: (body && body.campus) || '',
    goal: (body && body.goal) || '',
  }

  for (let i = 0; i < waitingMatches.length; i += 1) {
    const other = waitingMatches[i]
    if (me.campus && other.campus && me.campus !== other.campus) continue
    waitingMatches.splice(i, 1)
    const roomId = `room_${me.matchId}`
    matchResults[me.matchId] = matchedPayload(me, other, roomId)
    matchResults[other.matchId] = matchedPayload(other, me, roomId)
    saveState()
    return matchResults[me.matchId]
  }

  waitingMatches.push(me)
  matchResults[me.matchId] = { status: 'matching', matchId: me.matchId }
  saveState()
  return matchResults[me.matchId]
}

function matchStatus(matchId) {
  return matchResults[matchId] || { status: 'cancelled', matchId }
}

function cancelMatch(matchId) {
  for (let i = waitingMatches.length - 1; i >= 0; i -= 1) {
    if (waitingMatches[i].matchId === matchId) waitingMatches.splice(i, 1)
  }
  const current = matchResults[matchId]
  if (current && current.status === 'matching') {
    matchResults[matchId] = { status: 'cancelled', matchId }
  }
  saveState()
  return matchResults[matchId] || { status: 'cancelled', matchId }
}

function saveState() {
  const folder = path.dirname(STATE_PATH)
  fs.mkdirSync(folder, { recursive: true })
  const payload = {
    activities,
    messages: messagesByRoom,
    seeded,
    waiting: waitingMatches,
    matches: matchResults,
  }
  const tempPath = `${STATE_PATH}.tmp`
  fs.writeFileSync(tempPath, JSON.stringify(payload), 'utf8')
  fs.renameSync(tempPath, STATE_PATH)
}

function loadState() {
  if (!fs.existsSync(STATE_PATH)) return
  try {
    const data = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'))
    activities.splice(0, activities.length, ...(data.activities || []))
    Object.keys(messagesByRoom).forEach((key) => delete messagesByRoom[key])
    Object.assign(messagesByRoom, data.messages || {})
    waitingMatches.splice(0, waitingMatches.length, ...(data.waiting || []))
    Object.keys(matchResults).forEach((key) => delete matchResults[key])
    Object.assign(matchResults, data.matches || {})
    seeded = !!(data.seeded || activities.length)
  } catch (error) {
    // ignore corrupt state; start empty
  }
}

loadState()

module.exports = {
  listActivities,
  seedActivities,
  saveActivity,
  listMessages,
  addMessage,
  joinMatch,
  matchStatus,
  cancelMatch,
}
