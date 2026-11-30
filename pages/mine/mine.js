const app = getApp()
const auth = require('../../utils/auth-service')
const authGate = require('../../utils/auth-gate')
const studentVerifyService = require('../../utils/student-verify-service')
const userSummary = require('../../utils/user-summary')
const userPrefs = require('../../utils/user-prefs')
const scheduleService = require('../../utils/schedule-activity-service')
const appVersion = require('../../utils/app-version')

Page({
  behaviors: [require('../../behaviors/with-auth-gate')],

  data: {
    // 当前登录用户信息（来自 auth.getCurrentUser）
    userInfo: {
      nickname: '未登录',
      phoneMasked: '',
      avatarText: '登',
      isLoggedIn: false,
    },
    targetLabel: '维持',
    activityLabel: '轻活动',
    weekTraining: 0,
    mealRecords: 0,
    buddyInvites: 0,
    goalTitle: '先把一周运动稳定到 3 次',
    goalDesc: '按当前目标，先把训练节奏做稳定。',
    goalProgress: 0,
    campusActivityText: '全部 · 轻活动',
    appVersion: appVersion.version,
    appVersionName: appVersion.versionName,
  },

  onLoad() {
    this.refreshUserInfo()
  },

  onShow() {
    this.refreshPage()
  },

  // 从鉴权服务读取最新用户信息
  refreshUserInfo() {
    const userInfo = auth.getCurrentUser()
    auth.applySessionToApp(app)
    this.syncAuthState()
    this.setData({ userInfo })
    return userInfo
  },

  refreshPage() {
    const userInfo = this.refreshUserInfo()
    const summary = userSummary.getMineSummary()

    const buddyInvites = userInfo.isLoggedIn
      ? scheduleService.getMyActivities(userInfo.id).length
      : 0

    this.setData(Object.assign({}, summary, {
      userInfo,
      buddyInvites,
      campusActivityText: `${userPrefs.getCampusName()} · ${summary.activityLabel}`,
    }))
  },

  // 登录弹窗成功后刷新「我的」页用户信息
  onLoginModalSuccess() {
    this.setData({ showLoginModal: false })
    this.refreshPage()
    if (this._loginModalResolve) {
      this._loginModalResolve(true)
      this._loginModalResolve = null
    }
  },

  async onLoginTap() {
    await authGate.requireLogin(this, {
      title: '登录后看自己的训练',
      desc: '登录后，训练、饮食和学生验证都会记在这页。',
    })
    this.refreshPage()
  },

  onLogoutTap() {
    wx.showModal({
      title: '退出登录',
      content: '退出后，记训练和找搭子时会再请你登录。',
      success: (res) => {
        if (!res.confirm) return

        const result = auth.logout()
        if (!result.ok) {
          wx.showToast({ title: result.message || '退出失败', icon: 'none' })
          return
        }
        auth.applySessionToApp(app)
        this.refreshPage()
        wx.showToast({
          title: result.message || '已退出登录',
          icon: 'none',
        })
      },
    })
  },

  onGoVerify() {
    wx.navigateTo({
      url: studentVerifyService.getVerifyPageUrl(),
      fail: () => wx.showToast({ title: '打不开验证页', icon: 'none' }),
    })
  },

  async onGoQa() {
    const ok = await authGate.requireLogin(this, {
      title: '登录后问教练',
      desc: '登录后才能把训练和饮食问题问给教练。',
    })
    if (!ok) return
    wx.navigateTo({
      url: '/package-extra/qa/qa',
      fail: () => wx.showToast({ title: '打不开教练页', icon: 'none' }),
    })
  },

  onGoNutrition() {
    wx.switchTab({ url: '/pages/ledger/ledger' })
  },

  goLegal(e) {
    const type = e.currentTarget.dataset.type || 'about'
    wx.navigateTo({
      url: `/package-extra/legal/legal?type=${type}`,
      fail: () => wx.showToast({ title: '暂时打不开这一页', icon: 'none' }),
    })
  },

  onMenuTap(e) {
    const type = e.currentTarget.dataset.type
    const tabRoutes = {
      'food-record': '/pages/ledger/ledger',
      'training-record': '/pages/ledger/ledger',
    }

    if (tabRoutes[type]) {
      wx.switchTab({ url: tabRoutes[type] })
      return
    }

    if (type === 'student-verify') {
      this.onGoVerify()
      return
    }

    if (type === 'notice') {
      wx.navigateTo({ url: '/package-extra/settings/notice' })
      return
    }

    if (type === 'campus') {
      wx.navigateTo({ url: '/package-extra/settings/preference' })
      return
    }

    if (type === 'feedback') {
      wx.navigateTo({ url: '/package-extra/settings/feedback' })
      return
    }

    if (type === 'agreement' || type === 'privacy' || type === 'about') {
      this.goLegal(e)
    }
  },
})
