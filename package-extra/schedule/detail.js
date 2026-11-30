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
    activityMissing: false,
    activityLoading: true,
    userId: '',
    isCurrentUserHost: false,
    actionBusy: false,
    shareHint: '',
    sharing: false,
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
    this.updateShareHint(list)
  },

  updateShareHint(remoteList) {
    const id = this.data.activityId
    if (!id || !this.data.activity) {
      this.setData({ shareHint: '' })
      return
    }
    if (!Array.isArray(remoteList)) {
      this.setData({ shareHint: '' })
      return
    }
    const remoteHas = remoteList.some((item) => item && item.id === id)
    this.setData({
      shareHint: remoteHas ? '' : '这局还只在这台手机上，点下面可以再同步到共享组局。',
    })
  },

  async retryShare() {
    const activity = this.data.activity
    if (!activity || this.data.sharing) return
    this.setData({ sharing: true })
    const shared = await scheduleService.shareActivity(activity)
    this.setData({ sharing: false })
    if (shared) {
      this.setData({ shareHint: '' })
      wx.showToast({ title: '已同步到共享组局', icon: 'success' })
      return
    }
    wx.showToast({ title: '同步还没成功，稍后再试', icon: 'none' })
  },

  loadActivity() {
    const activity = scheduleService.getActivityById(this.data.activityId, this.data.userId)
    if (!activity) {
      this.setData({
        activity: null,
        activityMissing: true,
        activityLoading: false,
      })
      return
    }

    const isCurrentUserHost = (activity.members || []).some(
      (member) => member.id === this.data.userId && member.isHost
    )

    this.setData({
      activity,
      activityMissing: false,
      activityLoading: false,
      isCurrentUserHost,
    })
  },

  async onJoinTap() {
    const activity = this.data.activity
    if (!activity || !activity.canJoin || this.data.actionBusy) return

    const ok = await authGate.requireStudentVerified(this, {
      title: '加入组局前确认学生身份',
      desc: '组局是校园功能。验证一次后，就可以 +1 进群聊。',
    })
    if (!ok) return

    this.setData({ actionBusy: true })
    const userInfo = authService.getCurrentUser()
    const result = scheduleService.joinActivity(activity.id, userInfo)
    if (result.sharePromise) {
      await result.sharePromise
    }
    this.setData({ actionBusy: false })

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
    if (!activity || !activity.joined || this.data.isCurrentUserHost || this.data.actionBusy) return

    wx.showModal({
      title: '退出组局',
      content: '确定要退出这局吗？退出后将离开对应群聊。',
      success: (res) => {
        if (!res.confirm) return

        const result = scheduleService.leaveActivity(activity.id, this.data.userId)
        if (result.sharePromise) result.sharePromise
        wx.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })

        if (!result.ok) return

        matchService.clearRoomContextIfActivity(activity.id)
        this.loadActivity()
      },
    })
  },

  async enterRoom(activity) {
    if (this.data.actionBusy) return
    const ok = await authGate.requireStudentVerified(this, {
      title: '进群聊前确认学生身份',
      desc: '聊天室只对已验证的同学开放。',
    })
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
    matchService.markRoomRead(target.roomId, Date.now())
    this.setData({ actionBusy: true })
    wx.navigateTo({
      url: `/package-extra/room/index?roomId=${target.roomId}&activityId=${target.id}`,
      complete: () => {
        this.setData({ actionBusy: false })
      },
    })
  },

  async retrySync() {
    this.setData({ activityLoading: true, activityMissing: false })
    await this.refreshSharedActivity()
  },

  goPlaza() {
    wx.switchTab({ url: '/pages/community/community' })
  },

  onEnterRoomTap() {
    this.enterRoom(this.data.activity)
  },
})
