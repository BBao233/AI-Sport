/* 找搭子体验：未读计数、空列表、匹配离线/超时路径的纯逻辑检查 */
const store = {}
global.wx = {
  getStorageSync(key) {
    return store[key]
  },
  setStorageSync(key, value) {
    store[key] = value
  },
  removeStorageSync(key) {
    delete store[key]
  },
  request(options) {
    if (typeof options.fail === 'function') options.fail({ errMsg: 'mock offline' })
  },
}

const matchService = require('../utils/match-service')
const scheduleService = require('../utils/schedule-activity-service')

function assert(cond, message) {
  if (!cond) throw new Error(message)
}

async function main() {
  const emptySearch = scheduleService.resolvePlazaEmptyState({ keyword: '篮球', onlineCount: 30 })
  assert(emptySearch.primaryAction === 'clearSearch', 'search empty should clear search')
  assert(emptySearch.title.indexOf('篮球') !== -1, 'search empty title includes keyword')

  const emptyDefault = scheduleService.resolvePlazaEmptyState({ onlineCount: 12 })
  assert(emptyDefault.primaryAction === 'create', 'default empty should go create')
  assert(emptyDefault.secondaryAction === 'goInstant', 'default empty should offer instant match')

  const unreadNone = matchService.countUnreadMessages(
    [{ role: 'partner', senderId: 'u2', sentAt: 200 }],
    { userId: 'u1', lastReadAt: 0 }
  )
  assert(unreadNone === 0, 'never-opened room should not count historical unread')

  const unreadSome = matchService.countUnreadMessages(
    [
      { role: 'system', sentAt: 150 },
      { role: 'me', senderId: 'u1', sentAt: 180 },
      { role: 'partner', senderId: 'u2', sentAt: 210 },
      { role: 'partner', senderId: 'u2', sentAt: 250 },
    ],
    { userId: 'u1', lastReadAt: 200 }
  )
  assert(unreadSome === 2, `expected 2 unread, got ${unreadSome}`)

  matchService.markRoomRead('room_a', 300)
  assert(matchService.getRoomLastReadAt('room_a') === 300, 'markRoomRead should persist')

  const offline = await matchService.startMatch({ userId: 'u1', demo: false })
  assert(offline.status === 'offline', `plaza down should be offline, got ${offline.status}`)
  assert(offline.message.indexOf('plaza_server') !== -1, 'offline copy should mention plaza_server')

  const demo = await matchService.startMatch({ userId: 'u1', demo: true, matchKind: 'instant' })
  assert(demo.status === 'matching' && demo.source === 'demo', 'demo match should start')
  const first = await matchService.getMatchStatus(demo.matchId)
  assert(first.status === 'matching' || first.status === 'matched', 'demo poll should stay alive')
  await new Promise((resolve) => setTimeout(resolve, 1600))
  const done = await matchService.getMatchStatus(demo.matchId)
  assert(done.status === 'matched', `demo should match after wait, got ${done.status}`)
  assert(done.targetUser && done.targetUser.nickname, 'demo match should include a user')

  const missingTitle = scheduleService.validateCreatePayload({
    title: '',
    location: '体育馆',
    eventDate: '2026-12-01',
    eventTime: '15:00',
    sport: 'badminton',
    campus: 'siming',
    maxMembers: 6,
  })
  assert(missingTitle.field === 'title', 'create validation should mark title field')

  const localOnly = {
    id: 'act_local',
    title: '本机刚发的局',
    sport: 'run',
    campus: 'siming',
    roomId: 'room_local',
    maxMembers: 4,
    members: [{ id: 'u1', nickname: '我', avatarText: '我', isHost: true }],
    createdAt: Date.now(),
  }
  const remoteSeed = {
    id: 'act_1001',
    title: '远端局',
    sport: 'badminton',
    campus: 'siming',
    roomId: 'room_1001',
    maxMembers: 4,
    members: [{ id: 'u2', nickname: '他', avatarText: '他', isHost: true }],
    createdAt: Date.now() - 1000,
  }
  const merged = scheduleService.mergePlazaActivities([remoteSeed], [localOnly, remoteSeed])
  assert(merged.some((item) => item.id === 'act_local'), 'just-created local activity should survive remote refresh')
  assert(merged.some((item) => item.id === 'act_1001'), 'remote activity should remain')

  const mergedMsgs = matchService.mergeRoomMessages(
    [
      { id: 1, role: 'system', content: '欢迎', sentAt: 1 },
      { id: 'me-1', role: 'me', content: '嗨', sendStatus: 'failed', sentAt: 2 },
    ],
    [{ id: 'other-1', role: 'partner', content: '好', sentAt: 3 }]
  )
  assert(mergedMsgs.some((item) => item.id === 'me-1' && item.sendStatus === 'failed'), 'failed send should survive poll')
  assert(mergedMsgs.some((item) => item.id === 'other-1'), 'remote messages should merge in')

  console.log('buddy experience checks passed')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
