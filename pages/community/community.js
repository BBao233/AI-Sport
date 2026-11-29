const app = getApp()
const matchService = require('../../utils/match-service')
const scheduleService = require('../../utils/schedule-activity-service')
const authService = require('../../utils/auth-service')
const authGate = require('../../utils/auth-gate')
const userPrefs = require('../../utils/user-prefs')
const plazaApi = require('../../utils/plaza-api')

Page({
  behaviors: [require('../../behaviors/with-auth-gate')],

  data: {
    mainTabs: [
      { key: 'plaza', name: '逛逛' },
      { key: 'instant', name: '马上约' },
      { key: 'mine', name: '我的局' },
    ],
    activeTab: 'plaza',
    sortOptions: scheduleService.SORT_OPTIONS,
    sportFilters: scheduleService.SPORT_OPTIONS,
    quickEntries: scheduleService.QUICK_ENTRIES,
    campuses: [
      { key: 'all', name: '全部' },
      { key: 'siming', name: '思明' },
      { key: 'xiangan', name: '翔安' },
      { key: 'zhangzhou', name: '漳州' },
    ],
    goals: [
      { key: 'fatloss', name: '减脂' },
      { key: 'muscle', name: '增肌' },
      { key: 'run', name: '跑步' },
      { key: 'casual', name: '随便动动' },
    ],
    plazaCampus: 'all',
    plazaSport: 'all',
    plazaSort: 'recommend',
    searchKeyword: '',
    filterCount: 0,
    advancedFilterActive: false,
    preferenceSummary: '',
    emptyState: null,
    dailyTopic: {
      title: '',
      desc: '',
      tags: [],
    },
    banners: [],
    boardStats: {
      openCount: 0,
      hotCount: 0,
      totalMembers: 0,
      myCount: 0,
      hostCount: 0,
      myBadgeText: '',
    },
    activities: [],
    myActivities: [],
    goal: 'fatloss',
    campus: 'siming',
    selectedGoalName: '减脂',
    selectedCampusName: '思明',
    status: 'idle',
    statusTitle: '想找谁一起练？',
    statusDesc: '选好偏好，我们帮你在同校区找现在有空的人。',
    coreText: '我',
    onlineCount: 128,
    boardSyncLabel: '',
    discussingCount: 18,
    waitSeconds: 0,
    timeoutSeconds: matchService.MATCH_TIMEOUT_SECONDS,
    matchId: '',
    matchedUser: null,
    roomId: '',
    enteringRoom: false,
    tickTimer: null,
    pollTimer: null,
    userId: '',
    isLoggedIn: false,
  },

  _matchSession: 0,

  onLoad() {
    this._matchSession = 0
    this._campusTouched = false
    this._matchCampusTouched = false
    this.applySavedCampus()
    this.applySavedMatchCampus()
    this.ensureUserInfo()
    this.loadDailyTopic()
    const synced = this.syncPreferenceState()
    this.refreshOnlineCount()
    this.loadPlaza(synced)
  },

  onShow() {
    this.applySavedCampus()
    this.syncAuthState()
    this.loadDailyTopic()
    this.refreshOnlineCount()
    this.refreshSharedBoard()
    if (this._boardTimer) clearInterval(this._boardTimer)
    this._boardTimer = setInterval(() => {
      this.refreshSharedBoard()
    }, 8000)
    const synced = this.syncPreferenceState()
    this.loadPlaza(synced)

    if (this.data.status === 'matched') {
      this.resetMatchIdle()
    }
  },

  onHide() {
    if (this._boardTimer) {
      clearInterval(this._boardTimer)
      this._boardTimer = null
    }
  },

  async refreshSharedBoard() {
    const remote = await plazaApi.listActivities()
    if (!remote) {
      this.setData({ boardSyncLabel: '只在这台手机上' })
      return
    }

    let list = remote
    if (!scheduleService.isHealthyActivityList(list)) {
      const seeded = await plazaApi.seedActivities(scheduleService.getBootstrapActivities())
      if (seeded && scheduleService.isHealthyActivityList(seeded.activities)) {
        list = seeded.activities
      } else {
        list = scheduleService.getBootstrapActivities()
      }
    }

    if (scheduleService.isHealthyActivityList(list)) {
      scheduleService.saveSharedActivities(list)
    }

    this.setData({ boardSyncLabel: '已连上共享组局' })
    this.loadPlaza()
  },

  loadDailyTopic() {
    const dailyTopic = scheduleService.getDailyTopicPreview()
    this.setData({ dailyTopic })
  },

  openDailyTopic() {
    wx.navigateTo({ url: '/package-extra/topic/topic' })
  },

  async onPullDownRefresh() {
    this.refreshOnlineCount()
    await this.refreshSharedBoard()
    this.loadPlaza()
    wx.stopPullDownRefresh()
  },

  onUnload() {
    this.clearSearchDebounce()
    this.invalidateMatchSession()
    this.clearTimers()

    if (this.data.status === 'matching' && this.data.matchId) {
      matchService.cancelMatch(this.data.matchId)
    }
  },

  invalidateMatchSession() {
    this._matchSession = (this._matchSession || 0) + 1
    return this._matchSession
  },

  isMatchSessionActive(session) {
    return session === this._matchSession && this.data.status === 'matching'
  },

  resetMatchIdle(overrides = {}) {
    this.setData(
      Object.assign(
        {
          status: 'idle',
          statusTitle: '想找谁一起练？',
          statusDesc: '选好偏好，我们帮你在同校区找现在有空的人。',
          coreText: '我',
          waitSeconds: 0,
          matchId: '',
          matchedUser: null,
          roomId: '',
          enteringRoom: false,
        },
        overrides
      )
    )
  },

  ensureUserInfo() {
    const user = authService.applySessionToApp(app)
    this.setData({
      userId: user.isLoggedIn ? user.id : '',
      isLoggedIn: !!user.isLoggedIn,
    })
    return user
  },

  syncPreferenceState() {
    const preference = scheduleService.loadPreference()
    let plazaCampus = this.data.plazaCampus
    let plazaSport = this.data.plazaSport
    const patch = {
      advancedFilterActive: !!preference.advancedFilterActive,
      preferenceSummary: scheduleService.buildPreferenceSummary(preference),
      filterCount: scheduleService.countActiveFilters(preference),
    }

    if (preference.advancedFilterActive) {
      if (preference.scheduleCampus && preference.scheduleCampus !== 'all') {
        plazaCampus = preference.scheduleCampus
        patch.plazaCampus = plazaCampus
      }
      if (preference.scheduleSport && preference.scheduleSport !== 'all') {
        plazaSport = preference.scheduleSport
        patch.plazaSport = plazaSport
      }
    }

    this.setData(patch)
    return { preference, plazaCampus, plazaSport }
  },

  loadPlaza(overrides) {
    const preference = (overrides && overrides.preference) || scheduleService.loadPreference()
    const plazaCampus =
      overrides && overrides.plazaCampus != null ? overrides.plazaCampus : this.data.plazaCampus
    const plazaSport =
      overrides && overrides.plazaSport != null ? overrides.plazaSport : this.data.plazaSport
    const plazaSort =
      overrides && overrides.plazaSort != null ? overrides.plazaSort : this.data.plazaSort
    const searchKeyword =
      overrides && overrides.searchKeyword != null
        ? overrides.searchKeyword
        : this.data.searchKeyword

    const feed = scheduleService.getPlazaFeed({
      campus: plazaCampus,
      sport: plazaSport,
      sort: plazaSort,
      keyword: searchKeyword,
      userId: this.data.userId,
      useAdvancedFilter: !!preference.advancedFilterActive,
      preference,
    })

    const emptyState =
      feed.activities.length === 0
        ? scheduleService.resolvePlazaEmptyState({
            keyword: searchKeyword,
            advancedFilterActive: !!preference.advancedFilterActive,
            filterCount: scheduleService.countActiveFilters(preference),
            plazaCampus,
            plazaSport,
            plazaSort,
            onlineCount: this.data.onlineCount,
          })
        : null

    this.setData({
      banners: feed.banners,
      boardStats: feed.stats,
      activities: feed.activities,
      myActivities: feed.myActivities,
      emptyState,
    })
  },

  async switchMainTab(event) {
    const activeTab = event.currentTarget.dataset.tab
    if (!activeTab || activeTab === this.data.activeTab) return

    if (activeTab === 'mine') {
      const ok = await authGate.requireLogin(this)
      if (!ok) return
      this.ensureUserInfo()
      this.loadPlaza()
    }

    this.setData({ activeTab })
  },

  clearSearchDebounce() {
    if (this._searchDebounceTimer) {
      clearTimeout(this._searchDebounceTimer)
      this._searchDebounceTimer = null
    }
  },

  onSearchInput(event) {
    const searchKeyword = event.detail.value
    this.setData({ searchKeyword })
    this.clearSearchDebounce()
    this._searchDebounceTimer = setTimeout(() => {
      this._searchDebounceTimer = null
      this.loadPlaza()
    }, 300)
  },

  onSearchConfirm() {
    this.clearSearchDebounce()
    this.loadPlaza()
  },

  clearSearch() {
    this.clearSearchDebounce()
    this.setData({ searchKeyword: '' })
    this.loadPlaza({ searchKeyword: '' })
  },

  resetPlazaChips() {
    const patch = {
      plazaCampus: 'all',
      plazaSport: 'all',
      plazaSort: 'recommend',
    }
    this.setData(patch)
    this.loadPlaza(patch)
  },

  onEmptyPrimaryTap() {
    const action = this.data.emptyState && this.data.emptyState.primaryAction
    this.handleEmptyAction(action)
  },

  onEmptySecondaryTap() {
    const action = this.data.emptyState && this.data.emptyState.secondaryAction
    this.handleEmptyAction(action)
  },

  handleEmptyAction(action) {
    if (action === 'clearSearch') {
      this.clearSearch()
      return
    }
    if (action === 'clearFilter') {
      this.clearAdvancedFilter()
      return
    }
    if (action === 'resetChips') {
      this.resetPlazaChips()
      return
    }
    if (action === 'openFilter') {
      this.openFilterPage()
      return
    }
    if (action === 'goInstant') {
      this.setData({ activeTab: 'instant' })
      return
    }
    if (action === 'create') {
      this.goCreateActivity()
    }
  },

  applySavedCampus() {
    if (this._campusTouched) return
    const campus = userPrefs.getCampus()
    if (!campus || campus === 'all' || campus === this.data.plazaCampus) return
    this.setData({ plazaCampus: campus })
  },

  applySavedMatchCampus() {
    if (this._matchCampusTouched) return
    const campus = userPrefs.getCampus()
    if (!campus || campus === 'all' || campus === this.data.campus) return
    this.setData({
      campus,
      selectedCampusName: userPrefs.getCampusName(),
    })
  },

  selectPlazaCampus(event) {
    const plazaCampus = event.currentTarget.dataset.campus
    this._campusTouched = true
    if (!plazaCampus || plazaCampus === this.data.plazaCampus) return
    this.setData({ plazaCampus })
    this.loadPlaza({ plazaCampus })
  },

  selectPlazaSport(event) {
    const plazaSport = event.currentTarget.dataset.sport
    if (!plazaSport || plazaSport === this.data.plazaSport) return
    this.setData({ plazaSport })
    this.loadPlaza({ plazaSport })
  },

  selectPlazaSort(event) {
    const plazaSort = event.currentTarget.dataset.sort
    if (!plazaSort || plazaSort === this.data.plazaSort) return
    this.setData({ plazaSort })
    this.loadPlaza({ plazaSort })
  },

  async openFilterPage() {
    const ok = await authGate.requireLogin(this)
    if (!ok) return
    wx.navigateTo({ url: '/package-extra/schedule/filter' })
  },

  clearAdvancedFilter() {
    const preference = scheduleService.getDefaultPreference()
    scheduleService.savePreference(preference)
    this.syncPreferenceState()
    this.loadPlaza()
    wx.showToast({ title: '已取消精准筛选', icon: 'none' })
  },

  async onQuickEntryTap(event) {
    const key = event.currentTarget.dataset.key

    if (key === 'instant') {
      this.setData({ activeTab: 'instant' })
      return
    }

    if (key === 'mine') {
      const ok = await authGate.requireLogin(this)
      if (!ok) return
      this.ensureUserInfo()
      this.loadPlaza()
      this.setData({ activeTab: 'mine' })
      return
    }

    if (key === 'filter') {
      this.openFilterPage()
      return
    }

    if (key === 'topic') {
      this.openDailyTopic()
      return
    }

    if (key === 'create') {
      this.goCreateActivity()
    }
  },

  openBanner(event) {
    const activityId = event.currentTarget.dataset.id
    if (!activityId) return
    wx.navigateTo({ url: `/package-extra/schedule/detail?id=${activityId}` })
  },

  openActivityDetail(event) {
    const activityId = event.currentTarget.dataset.id
    if (!activityId) return
    wx.navigateTo({ url: `/package-extra/schedule/detail?id=${activityId}` })
  },

  async joinActivity(event) {
    const activityId = event.currentTarget.dataset.id
    if (!activityId) return

    const ok = await authGate.requireStudentVerified(this)
    if (!ok) return

    const userInfo = authService.getCurrentUser()
    const result = scheduleService.joinActivity(activityId, userInfo)

    wx.showToast({
      title: result.message,
      icon: result.ok ? 'success' : 'none',
    })

    if (!result.ok) return

    this.loadPlaza()

    if (result.activity) {
      const previous = matchService.getRoomContext()
      const context = scheduleService.buildRoomContext(result.activity, userInfo, previous)
      matchService.saveRoomContext(context)

      setTimeout(() => {
        wx.navigateTo({
          url: `/package-extra/room/index?roomId=${result.activity.roomId}&activityId=${result.activity.id}`,
        })
      }, 500)
    }
  },

  async enterMyRoom(event) {
    const ok = await authGate.requireStudentVerified(this)
    if (!ok) return

    const userInfo = authService.getCurrentUser()
    const activityId = event.currentTarget.dataset.id
    const activity =
      this.data.myActivities.find((item) => item.id === activityId) ||
      scheduleService.getActivityById(activityId, userInfo.id)
    if (!activity) return

    const previous = matchService.getRoomContext()
    const context = scheduleService.buildRoomContext(activity, userInfo, previous)
    matchService.saveRoomContext(context)

    wx.navigateTo({
      url: `/package-extra/room/index?roomId=${activity.roomId}&activityId=${activity.id}`,
    })
  },

  onLeaveMyActivity(event) {
    const activityId = event.currentTarget.dataset.id
    const activity = this.data.myActivities.find((item) => item.id === activityId)
    if (!activity || !activity.canLeave) return

    wx.showModal({
      title: '退出组局',
      content: `确定退出「${activity.title}」吗？`,
      success: (res) => {
        if (!res.confirm) return

        const result = scheduleService.leaveActivity(activityId, this.data.userId)
        wx.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
        if (!result.ok) return

        matchService.clearRoomContextIfActivity(activityId)
        this.loadPlaza()
      },
    })
  },

  async goLoginForMine() {
    const ok = await authGate.requireLogin(this)
    if (!ok) return
    this.ensureUserInfo()
    this.loadPlaza()
    this.setData({ activeTab: 'mine' })
  },

  async goCreateActivity() {
    const ok = await authGate.requireStudentVerified(this)
    if (!ok) return

    wx.navigateTo({ url: '/package-extra/schedule/create' })
  },

  selectGoal(event) {
    if (this.data.status === 'matching') return
    this.selectOption('goal', 'goals', event.currentTarget.dataset.goal, 'selectedGoalName')
  },

  selectCampus(event) {
    this._matchCampusTouched = true
    if (this.data.status === 'matching') return
    this.selectOption('campus', 'campuses', event.currentTarget.dataset.campus, 'selectedCampusName')
  },

  selectOption(field, listField, key, nameField) {
    const selected = this.data[listField].find((item) => item.key === key)
    if (!selected) return

    this.setData({
      [field]: key,
      [nameField]: selected.name,
    })
  },

  async startMatch() {
    if (this.data.status === 'matching') return

    const ok = await authGate.requireStudentVerified(this)
    if (!ok) return

    const userInfo = authService.getCurrentUser()
    const session = this.invalidateMatchSession()

    this.clearTimers()
    this.setData({
      status: 'matching',
      statusTitle: '正在帮你找人…',
      statusDesc: '同一校区有人同时在约，会直接配上。等一会儿没有人，再给你演示一位同学。',
      coreText: '搜',
      waitSeconds: 0,
      matchedUser: null,
      roomId: '',
      matchId: '',
      enteringRoom: false,
    })

    try {
      const result = await matchService.startMatch({
        userId: userInfo.id,
        nickname: userInfo.nickname,
        avatarText: userInfo.avatarText,
        matchKind: 'instant',
        level: userInfo.level,
        tags: userInfo.tags,
        goal: this.data.selectedGoalName,
        campus: this.data.selectedCampusName,
        goalKey: this.data.goal,
        campusKey: this.data.campus,
      })

      if (!this.isMatchSessionActive(session)) {
        if (result.matchId) {
          matchService.cancelMatch(result.matchId)
        }
        return
      }

      this.setData({
        matchId: result.matchId,
        timeoutSeconds: result.timeoutSeconds || matchService.MATCH_TIMEOUT_SECONDS,
      })

      this.startTick(session)
      this.startPolling(result.pollInterval || matchService.POLL_INTERVAL_MS, session)
    } catch (error) {
      if (this.isMatchSessionActive(session)) {
        this.showFailed('网络异常，请稍后重试。')
      }
    }
  },

  async cancelMatch() {
    const matchId = this.data.matchId
    this.invalidateMatchSession()
    this.clearTimers()

    if (matchId) {
      await matchService.cancelMatch(matchId)
    }

    this.resetMatchIdle({
      statusTitle: '好的，先不找了',
      statusDesc: '想试的话，改改条件再点一次就行。',
    })
  },

  startTick(session) {
    const tickTimer = setInterval(() => {
      if (!this.isMatchSessionActive(session)) {
        clearInterval(tickTimer)
        return
      }

      const nextSeconds = this.data.waitSeconds + 1

      if (nextSeconds >= this.data.timeoutSeconds) {
        this.handleTimeout(session)
        return
      }

      this.setData({ waitSeconds: nextSeconds })
    }, 1000)

    this.setData({ tickTimer })
  },

  startPolling(interval, session) {
    const pollTimer = setInterval(() => {
      this.checkMatchStatus(session)
    }, interval)

    this.setData({ pollTimer })
    this.checkMatchStatus(session)
  },

  async checkMatchStatus(session) {
    const matchId = this.data.matchId

    if (!matchId || !this.isMatchSessionActive(session)) return

    try {
      const result = await matchService.getMatchStatus(matchId)

      if (!this.isMatchSessionActive(session)) return

      if (result.status === 'matched') {
        this.handleMatched(result, session)
      }
    } catch (error) {
      if (this.isMatchSessionActive(session)) {
        this.showFailed('匹配状态获取失败，请重新尝试。')
      }
    }
  },

  handleMatched(result, session) {
    if (session != null && !this.isMatchSessionActive(session)) return

    this.invalidateMatchSession()
    this.clearTimers()

    const matchedUser = Object.assign({}, result.targetUser, {
      tagsText: (result.targetUser.tags || []).join(' / '),
    })

    const previous = matchService.getRoomContext()
    const context = matchService.buildInstantRoomContext(
      result,
      {
        matchedUser,
        goal: this.data.selectedGoalName,
        campus: this.data.selectedCampusName,
        time: '今天',
        userId: this.data.userId,
        matchKind: 'instant',
      },
      previous
    )
    matchService.saveRoomContext(context)

    this.setData({
      status: 'matched',
      statusTitle: '找到了！',
      statusDesc: '可以进入聊天室约见面地点，也可以再匹配一次。',
      coreText: '成',
      matchedUser,
      roomId: result.roomId,
      matchId: '',
      enteringRoom: false,
    })

    setTimeout(() => {
      this.enterMatchRoom()
    }, 700)
  },

  enterMatchRoom() {
    const roomId = this.data.roomId
    if (!roomId || this.data.enteringRoom) return

    this.setData({ enteringRoom: true })

    wx.navigateTo({
      url: `/package-extra/room/index?roomId=${roomId}`,
      fail: () => {
        this.setData({ enteringRoom: false })
        wx.showToast({ title: '进房失败，请点「进入聊天室」重试', icon: 'none' })
      },
    })
  },

  rematchFromSuccess() {
    this.resetMatchIdle({
      statusTitle: '再试一轮？',
      statusDesc: '可以改改目标或校区，再点开始匹配。',
    })
  },

  async handleTimeout(session) {
    if (session != null && !this.isMatchSessionActive(session)) return

    const matchId = this.data.matchId
    this.invalidateMatchSession()
    this.clearTimers()

    if (matchId) {
      await matchService.cancelMatch(matchId)
    }

    this.showFailed('暂时没有找到合适的人，换个条件再试试。')
  },

  showFailed(message) {
    this.invalidateMatchSession()
    this.clearTimers()
    this.setData({
      status: 'failed',
      statusTitle: '这次没找到合适的人',
      statusDesc: message,
      coreText: '等',
      matchId: '',
      matchedUser: null,
      roomId: '',
      enteringRoom: false,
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

  goPlaza() {
    this.setData({ activeTab: 'plaza' })
  },

  refreshOnlineCount() {
    const stats = matchService.getFakeOnlineStats()
    this.setData({
      onlineCount: stats.onlineCount,
      discussingCount: stats.discussingCount,
    })
  },
})
