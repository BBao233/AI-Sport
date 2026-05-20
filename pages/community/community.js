const app = getApp()
const matchService = require('../../utils/match-service')

Page({
  data: {
    modes: [
      {
        key: 'quick',
        name: '快速匹配',
        desc: '优先寻找当前空闲同学，适合立即开练。',
        icon: '快',
      },
      {
        key: 'interest',
        name: '兴趣匹配',
        desc: '根据共同运动爱好，找到更合拍的搭子。',
        icon: '趣',
      },
      {
        key: 'level',
        name: '等级匹配',
        desc: '匹配运动水平接近的用户，体验更稳定。',
        icon: '级',
      },
    ],
    mode: 'quick',
    status: 'idle',
    statusTitle: '准备开始',
    statusDesc: '选择匹配模式后，点击开始匹配。',
    coreText: '我',
    onlineCount: 128,
    waitSeconds: 0,
    timeoutSeconds: matchService.MATCH_TIMEOUT_SECONDS,
    matchId: '',
    matchedUser: null,
    roomId: '',
    tickTimer: null,
    pollTimer: null,
  },

  onLoad() {
    this.ensureUserInfo()
    this.refreshOnlineCount()
  },

  onShow() {
    if (this.data.status === 'matched') {
      this.setData({
        status: 'idle',
        statusTitle: '准备开始',
        statusDesc: '选择匹配模式后，点击开始匹配。',
        coreText: '我',
        matchedUser: null,
        roomId: '',
      })
    }
  },

  onUnload() {
    this.clearTimers()

    if (this.data.status === 'matching' && this.data.matchId) {
      matchService.cancelMatch(this.data.matchId)
    }
  },

  ensureUserInfo() {
    if (!app.globalData.userInfo) {
      app.globalData.userInfo = {
        id: 'u_1001',
        nickname: '同学',
        level: 12,
        tags: ['跑步', '健身', '篮球'],
      }
    }
  },

  selectMode(event) {
    if (this.data.status === 'matching') return

    const mode = event.currentTarget.dataset.mode
    this.setData({ mode })
  },

  async startMatch() {
    if (this.data.status === 'matching') return

    this.ensureUserInfo()
    const userInfo = app.globalData.userInfo

    this.clearTimers()
    this.setData({
      status: 'matching',
      statusTitle: '正在寻找运动搭子',
      statusDesc: '系统正在根据你的模式和在线状态进行匹配。',
      coreText: '搜',
      waitSeconds: 0,
      matchedUser: null,
      roomId: '',
      matchId: '',
    })

    try {
      const result = await matchService.startMatch({
        userId: userInfo.id,
        mode: this.data.mode,
        level: userInfo.level,
        tags: userInfo.tags,
      })

      this.setData({
        matchId: result.matchId,
        timeoutSeconds: result.timeoutSeconds || matchService.MATCH_TIMEOUT_SECONDS,
      })

      this.startTick()
      this.startPolling(result.pollInterval || matchService.POLL_INTERVAL_MS)
    } catch (error) {
      this.showFailed('网络异常，请稍后重试。')
    }
  },

  async cancelMatch() {
    const matchId = this.data.matchId
    this.clearTimers()

    if (matchId) {
      await matchService.cancelMatch(matchId)
    }

    this.setData({
      status: 'idle',
      statusTitle: '已取消匹配',
      statusDesc: '可以调整模式后重新开始。',
      coreText: '我',
      waitSeconds: 0,
      matchId: '',
      matchedUser: null,
      roomId: '',
    })
  },

  startTick() {
    const tickTimer = setInterval(() => {
      const nextSeconds = this.data.waitSeconds + 1

      if (nextSeconds >= this.data.timeoutSeconds) {
        this.handleTimeout()
        return
      }

      this.setData({ waitSeconds: nextSeconds })
    }, 1000)

    this.setData({ tickTimer })
  },

  startPolling(interval) {
    const pollTimer = setInterval(() => {
      this.checkMatchStatus()
    }, interval)

    this.setData({ pollTimer })
    this.checkMatchStatus()
  },

  async checkMatchStatus() {
    const matchId = this.data.matchId

    if (!matchId || this.data.status !== 'matching') return

    try {
      const result = await matchService.getMatchStatus(matchId)

      if (result.status === 'matched') {
        this.handleMatched(result)
      }
    } catch (error) {
      this.showFailed('匹配状态获取失败，请重新尝试。')
    }
  },

  handleMatched(result) {
    this.clearTimers()

    const matchedUser = Object.assign({}, result.targetUser, {
      tagsText: result.targetUser.tags.join(' / '),
    })

    this.setData({
      status: 'matched',
      statusTitle: '匹配成功',
      statusDesc: '已找到运动搭子，即将进入房间。',
      coreText: '成',
      matchedUser,
      roomId: result.roomId,
    })

    setTimeout(() => {
      wx.navigateTo({
        url: `/pages/room/index?roomId=${result.roomId}`,
      })
    }, 700)
  },

  async handleTimeout() {
    const matchId = this.data.matchId
    this.clearTimers()

    if (matchId) {
      await matchService.cancelMatch(matchId)
    }

    this.showFailed('暂时没有找到合适的人，换个模式再试试。')
  },

  showFailed(message) {
    this.clearTimers()
    this.setData({
      status: 'failed',
      statusTitle: '匹配未完成',
      statusDesc: message,
      coreText: '等',
      matchId: '',
      matchedUser: null,
      roomId: '',
    })
  },

  clearTimers() {
    if (this.data.tickTimer) {
      clearInterval(this.data.tickTimer)
    }

    if (this.data.pollTimer) {
      clearInterval(this.data.pollTimer)
    }

    this.setData({
      tickTimer: null,
      pollTimer: null,
    })
  },

  refreshOnlineCount() {
    const onlineCount = 120 + Math.floor(Math.random() * 36)
    this.setData({ onlineCount })
  },
})
