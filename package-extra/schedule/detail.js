const app = getApp()
const matchService = require('../../utils/match-service')
const scheduleService = require('../../utils/schedule-activity-service')
const authService = require('../../utils/auth-service')
const authGate = require('../../utils/auth-gate')
const plazaApi = require('../../utils/plaza-api')

Page({
  behaviors: [require('../../behaviors/with-auth-gate')],

  data: {
    activityId: '',
    activity: null,
    userId: '',
    isCurrentUserHost: false,
  },

  onLoad(options) {
    const user = authService.applySessionToApp(app)
    this.setData({
      activityId: options.id || '',
      userId: user.isLoggedIn ? user.id : '',
    })
    this.loadActivity()
  },

  onShow() {
    this.syncAuthState()
    const user = authService.getCurrentUser()
    this.setData({ userId: user.isLoggedIn ? user.id : '' })
    this.refreshSharedActivity()
  },

  async refreshSharedActivity() {
    const remote = await plazaApi.listActivities()
    let list = remote
    if (remote && !scheduleService.isHealthyActivityList(remote)) {
      const seeded = await plazaApi.seedActivities(scheduleService.getBootstrapActivities())
      if (seeded && scheduleService.isHealthyActivityList(seeded.activities)) {
        list = seeded.activities
      }
    }
    if (scheduleService.isHealthyActivityList(list)) {
      scheduleService.saveSharedActivities(list)
    }
    this.loadActivity()
  },

  loadActivity() {
    const activity = scheduleService.getActivityById(this.data.activityId, this.data.userId)
    if (!activity) {
      wx.showToast({ title: '组局不存在', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 600)
      return
    }

    const isCurrentUserHost = (activity.members || []).some(
      (member) => member.id === this.data.userId && member.isHost
    )

    this.setData({
      activity,
      isCurrentUserHost,
    })
  },

  async onJoinTap() {
    const activity = this.data.activity
    if (!activity || !activity.canJoin) return

    const ok = await authGate.requireStudentVerified(this)
    if (!ok) return

    const userInfo = authService.getCurrentUser()
    const result = scheduleService.joinActivity(activity.id, userInfo)

    wx.showToast({
      title: result.message,
      icon: result.ok ? 'success' : 'none',
    })

    if (!result.ok) return

    this.setData({
      userId: userInfo.id,
      activity: result.activity,
      isCurrentUserHost: false,
    })

    setTimeout(() => {
      this.enterRoom(result.activity)
    }, 500)
  },

  onLeaveTap() {
    const activity = this.data.activity
    if (!activity || !activity.joined || this.data.isCurrentUserHost) return

    wx.showModal({
      title: '退出组局',
      content: '确定要退出这局吗？退出后将离开对应群聊。',
      success: (res) => {
        if (!res.confirm) return

        const result = scheduleService.leaveActivity(activity.id, this.data.userId)
        wx.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })

        if (!result.ok) return

        matchService.clearRoomContextIfActivity(activity.id)
        this.loadActivity()
      },
    })
  },

  async enterRoom(activity) {
    const ok = await authGate.requireStudentVerified(this)
    if (!ok) return

    const userInfo = authService.getCurrentUser()
    const target = activity || this.data.activity
    if (!target) return

    if (!target.joined && !(target.members || []).some((m) => m.id === userInfo.id)) {
      wx.showToast({ title: '请先加入组局', icon: 'none' })
      return
    }

    const previous = matchService.getRoomContext()
    const context = scheduleService.buildRoomContext(target, userInfo, previous)
    matchService.saveRoomContext(context)

    wx.navigateTo({
      url: `/package-extra/room/index?roomId=${target.roomId}&activityId=${target.id}`,
    })
  },

  onEnterRoomTap() {
    this.enterRoom(this.data.activity)
  },
})
