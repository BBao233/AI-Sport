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
      { key: 'plaza', name: '广场' },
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
      { key: 'casual', name: '轻松活动' },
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
    statusDesc: '选择项目与校区后开始匹配',
    coreText: '我',
    onlineCount: 128,
    boardSyncLabel: '',
    discussingCount: 18,
    waitSeconds: 0,
    remainingSeconds: matchService.MATCH_TIMEOUT_SECONDS,
    matchProgress: 0,
    timeoutSeconds: matchService.MATCH_TIMEOUT_SECONDS,
    matchId: '',
    matchedUser: null,
    roomId: '',
    enteringRoom: false,
    startingMatch: false,
    cancelling: false,
    failKind: '',
    joiningId: '',
    boardLoading: false,
    boardSyncTone: '',
    unreadTotal: 0,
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
    const showLoading = !(this.data.activities && this.data.activities.length)
    if (showLoading) {
      this.setData({ boardLoading: true })
    }

    const remote = await plazaApi.listActivities()
    if (!remote) {
      this.setData({
        boardLoading: false,
        boardSyncLabel: plazaApi.getLastError() === 'network' ? '同步失败，先看本机缓存' : '只在这台手机上',
        boardSyncTone: 'warn',
      })
      this.loadPlaza()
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

    this.setData({
      boardLoading: false,
      boardSyncLabel: '已连上共享组局',
      boardSyncTone: '',
    })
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
          statusDesc: '选择项目与校区后开始匹配',
          coreText: '我',
          waitSeconds: 0,
          remainingSeconds: this.data.timeoutSeconds || matchService.MATCH_TIMEOUT_SECONDS,
          matchProgress: 0,
          matchId: '',
          matchedUser: null,
          roomId: '',
          enteringRoom: false,
          startingMatch: false,
          cancelling: false,
          failKind: '',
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
    this.refreshUnreadBadges(feed.myActivities)
  },

  async refreshUnreadBadges(myActivities) {
    const list = myActivities || this.data.myActivities || []
    if (!this.data.userId || !list.length) {
      if (this.data.unreadTotal) {
        const stats = Object.assign({}, this.data.boardStats, { myBadgeText: '' })
        this.setData({ unreadTotal: 0, boardStats: stats })
      }
      return
    }

    const next = []
    let unreadTotal = 0
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i]
      const unreadCount = await matchService.countUnreadForRoom(item.roomId, this.data.userId)
      unreadTotal += unreadCount
      next.push(
        Object.assign({}, item, {
          unreadCount,
          unreadText: unreadCount > 99 ? '99+' : unreadCount > 0 ? String(unreadCount) : '',
        })
      )
    }

    const stats = Object.assign({}, this.data.boardStats, {
      myBadgeText: unreadTotal > 99 ? '99+' : unreadTotal > 0 ? String(unreadTotal) : '',
    })
    this.setData({
      myActivities: next,
      unreadTotal,
      boardStats: stats,
    })
  },

  async switchMainTab(event) {
    const activeTab = event.currentTarget.dataset.tab
    if (!activeTab || activeTab === this.data.activeTab) return

    if (activeTab === 'mine') {
      const ok = await authGate.requireLogin(this, {
        title: '登录后查看我的局',
        desc: '查看已加入或发起的组局',
      })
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
    const ok = await authGate.requireLogin(this, {
      title: '登录后保存筛选',
      desc: '登录后可保存筛选条件',
    })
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
      const ok = await authGate.requireLogin(this, {
        title: '登录后查看我的局',
        desc: '查看已加入或发起的组局',
      })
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

  async onJoinPillTap(event) {
    const activityId = event.currentTarget.dataset.id
    const item = (this.data.activities || []).find((row) => row.id === activityId)
    if (!activityId || !item || this.data.joiningId) return

    if (item.joined) {
      this.enterMyRoom(event)
      return
    }
    if (!item.canJoin) {
      wx.showToast({ title: item.joinLabel || '暂时不能加入', icon: 'none' })
      return
    }
    await this.joinActivity(event)
  },

  async joinActivity(event) {
    const activityId = event.currentTarget.dataset.id
    if (!activityId || this.data.joiningId) return

    const ok = await authGate.requireStudentVerified(this, {
      title: '加入组局前确认学生身份',
      desc: '需完成学生验证',
    })
    if (!ok) return

    this.setData({ joiningId: activityId })
    const userInfo = authService.getCurrentUser()
    const result = scheduleService.joinActivity(activityId, userInfo)
    if (result.sharePromise) {
      await result.sharePromise
    }
    this.setData({ joiningId: '' })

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
      matchService.markRoomRead(result.activity.roomId, Date.now())

      setTimeout(() => {
        wx.navigateTo({
          url: `/package-extra/room/index?roomId=${result.activity.roomId}&activityId=${result.activity.id}`,
        })
      }, 500)
    }
  },

  async enterMyRoom(event) {
    const ok = await authGate.requireStudentVerified(this, {
      title: '进群聊前确认学生身份',
      desc: '需完成学生验证',
    })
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

    matchService.markRoomRead(activity.roomId, Date.now())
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
        if (result.sharePromise) result.sharePromise
        wx.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })
        if (!result.ok) return

        matchService.clearRoomContextIfActivity(activityId)
        this.loadPlaza()
      },
    })
  },

  async goLoginForMine() {
    const ok = await authGate.requireLogin(this, {
      title: '登录后查看我的局',
      desc: '查看已加入或发起的组局',
    })
    if (!ok) return
    this.ensureUserInfo()
    this.loadPlaza()
    this.setData({ activeTab: 'mine' })
  },

  async goCreateActivity() {
    const ok = await authGate.requireStudentVerified(this, {
      title: '发起组局前确认学生身份',
      desc: '发布前需完成学生验证',
    })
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
    if (this.data.status === 'matching' || this.data.startingMatch) return
    await this.beginMatch({ demo: false })
  },

  async startDemoMatch() {
    if (this.data.status === 'matching' || this.data.startingMatch) return
    await this.beginMatch({ demo: true })
  },

  async beginMatch(options = {}) {
    const ok = await authGate.requireStudentVerified(this, {
      title: '开始匹配前确认学生身份',
      desc: '需完成学生验证',
    })
    if (!ok) return

    const userInfo = authService.getCurrentUser()
    const session = this.invalidateMatchSession()
    const demo = !!options.demo

    this.clearTimers()
    this.setData({
      status: 'matching',
      statusTitle: demo ? '演示匹配中' : '匹配中',
      statusDesc: demo
        ? '演示模式，即将匹配示例同学'
        : '同校区同时发起即匹配',
      coreText: '搜',
      waitSeconds: 0,
      remainingSeconds: this.data.timeoutSeconds || matchService.MATCH_TIMEOUT_SECONDS,
      matchProgress: 0,
      matchedUser: null,
      roomId: '',
      matchId: '',
      enteringRoom: false,
      startingMatch: true,
      cancelling: false,
      failKind: '',
    })

    try {
      const result = await matchService.startMatch({
        userId: userInfo.id,
        nickname: userInfo.nickname,
        avatarText: userInfo.avatarText,
        matchKind: 'instant',
        demo,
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

      if (result.status === 'offline') {
        this.showFailed(result.message, 'offline')
        return
      }

      this.setData({
        startingMatch: false,
        matchId: result.matchId,
        timeoutSeconds: result.timeoutSeconds || matchService.MATCH_TIMEOUT_SECONDS,
        remainingSeconds: result.timeoutSeconds || matchService.MATCH_TIMEOUT_SECONDS,
        matchProgress: 0,
      })

      this.startTick(session)
      this.startPolling(result.pollInterval || matchService.POLL_INTERVAL_MS, session)
    } catch (error) {
      if (this.isMatchSessionActive(session)) {
        this.showFailed('网络异常，请检查后重试。', 'network')
      }
    }
  },

  async cancelMatch() {
    if (this.data.cancelling) return
    const matchId = this.data.matchId
    this.setData({ cancelling: true })
    this.invalidateMatchSession()
    this.clearTimers()

    if (matchId) {
      await matchService.cancelMatch(matchId)
    }

    this.resetMatchIdle({
      statusTitle: '已取消',
      statusDesc: '可调整条件后重新匹配',
    })
  },

  startTick(session) {
    const tickTimer = setInterval(() => {
      if (!this.isMatchSessionActive(session)) {
        clearInterval(tickTimer)
        return
      }

      const nextSeconds = this.data.waitSeconds + 1
      const remainingSeconds = Math.max(0, this.data.timeoutSeconds - nextSeconds)

      if (nextSeconds >= this.data.timeoutSeconds) {
        this.handleTimeout(session)
        return
      }

      const timeoutSeconds = this.data.timeoutSeconds || 1
      this.setData({
        waitSeconds: nextSeconds,
        remainingSeconds,
        matchProgress: Math.min(100, Math.round((nextSeconds / timeoutSeconds) * 100)),
      })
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
        return
      }
      if (result.status === 'error') {
        this.showFailed(result.message || '匹配状态获取失败，请重新尝试。', 'network')
      }
    } catch (error) {
      if (this.isMatchSessionActive(session)) {
        this.showFailed('匹配状态获取失败，请重新尝试。', 'network')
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
      statusTitle: '已匹配',
      statusDesc: '可进入聊天室',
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
      success: () => {
        matchService.markRoomRead(roomId, Date.now())
      },
      fail: () => {
        this.setData({ enteringRoom: false })
        wx.showToast({ title: '进房失败，请点「进入聊天室」重试', icon: 'none' })
      },
    })
  },

  rematchFromSuccess() {
    this.resetMatchIdle({
      statusTitle: '重新匹配',
      statusDesc: '可调整项目或校区',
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

    this.showFailed('同校区暂无同时发起的匹配，可重试或前往广场', 'timeout')
  },

  showFailed(message, failKind = 'error') {
    this.invalidateMatchSession()
    this.clearTimers()
    const titles = {
      timeout: '暂未匹配',
      offline: '组局服务不可用',
      network: '匹配中断',
      error: '未找到匹配',
    }
    this.setData({
      status: 'failed',
      failKind,
      statusTitle: titles[failKind] || titles.error,
      statusDesc: message,
      coreText: failKind === 'timeout' ? '时' : '等',
      matchId: '',
      matchedUser: null,
      roomId: '',
      enteringRoom: false,
      startingMatch: false,
      cancelling: false,
      remainingSeconds: 0,
      matchProgress: 100,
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
