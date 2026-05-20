const MATCH_TIMEOUT_SECONDS = 20
const POLL_INTERVAL_MS = 1200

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

function createMatchedUser(mode) {
  const candidates = {
    quick: {
      id: 'u_2002',
      nickname: '小林',
      avatarText: '林',
      level: 13,
      tags: ['夜跑', '健身房'],
    },
    interest: {
      id: 'u_2008',
      nickname: '阿晴',
      avatarText: '晴',
      level: 11,
      tags: ['羽毛球', '瑜伽'],
    },
    level: {
      id: 'u_2016',
      nickname: '木子',
      avatarText: '木',
      level: 12,
      tags: ['篮球', '体能训练'],
    },
  }

  return candidates[mode] || candidates.quick
}

async function startMatch(payload) {
  await wait(300)

  ticketSeed += 1
  activeTicket = {
    matchId: `m_${ticketSeed}`,
    mode: payload.mode,
    startedAt: Date.now(),
    successAfter: payload.mode === 'quick' ? 3600 : 5600,
  }

  return {
    matchId: activeTicket.matchId,
    status: 'matching',
    pollInterval: POLL_INTERVAL_MS,
    timeoutSeconds: MATCH_TIMEOUT_SECONDS,
  }
}

async function getMatchStatus(matchId) {
  await wait(260)

  if (!activeTicket || activeTicket.matchId !== matchId) {
    return {
      status: 'cancelled',
    }
  }

  const elapsedMs = Date.now() - activeTicket.startedAt

  if (elapsedMs >= activeTicket.successAfter) {
    const targetUser = createMatchedUser(activeTicket.mode)
    activeTicket = null

    return {
      status: 'matched',
      roomId: createRoomId(),
      targetUser,
    }
  }

  return {
    status: 'matching',
  }
}

async function cancelMatch(matchId) {
  await wait(180)

  if (activeTicket && activeTicket.matchId === matchId) {
    activeTicket = null
  }

  return {
    status: 'cancelled',
  }
}

module.exports = {
  MATCH_TIMEOUT_SECONDS,
  POLL_INTERVAL_MS,
  startMatch,
  getMatchStatus,
  cancelMatch,
}
