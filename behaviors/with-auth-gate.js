const authService = require('../utils/auth-service')

module.exports = Behavior({
  data: {
    showLoginModal: false,
    showStudentVerifyModal: false,
    loginModalTitle: '',
    loginModalDesc: '',
    verifyModalTitle: '',
    verifyModalDesc: '',
    isLoggedIn: false,
    studentVerifyMeta: {
      label: '未验证',
      desc: '',
      tone: 'default',
    },
  },

  methods: {
    syncAuthState() {
      const user = authService.applySessionToApp(getApp())
      const studentVerifyService = require('../utils/student-verify-service')

      this.setData({
        isLoggedIn: !!user.isLoggedIn,
        studentVerifyMeta: studentVerifyService.getStatusMeta(),
      })

      return user
    },

    openLoginModal(copy = {}) {
      return new Promise((resolve) => {
        this._loginModalResolve = resolve
        this.setData({
          showLoginModal: true,
          loginModalTitle: copy.title || '',
          loginModalDesc: copy.desc || '',
        })
      })
    },

    openStudentVerifyModal(copy = {}) {
      return new Promise((resolve) => {
        this._studentVerifyModalResolve = resolve
        this.setData({
          showStudentVerifyModal: true,
          verifyModalTitle: copy.title || '',
          verifyModalDesc: copy.desc || '',
        })
      })
    },

    onLoginModalClose() {
      this.setData({ showLoginModal: false })
      if (this._loginModalResolve) {
        this._loginModalResolve(false)
        this._loginModalResolve = null
      }
    },

    onLoginModalSuccess() {
      this.setData({ showLoginModal: false })
      this.syncAuthState()
      if (typeof this.refreshPage === 'function') {
        this.refreshPage()
      }
      if (typeof this.refreshStatus === 'function') {
        this.refreshStatus()
      }
      if (this._loginModalResolve) {
        this._loginModalResolve(true)
        this._loginModalResolve = null
      }
    },

    onStudentVerifyModalClose() {
      this.setData({ showStudentVerifyModal: false })
      if (this._studentVerifyModalResolve) {
        this._studentVerifyModalResolve(false)
        this._studentVerifyModalResolve = null
      }
    },

    onStudentVerifyModalConfirm() {
      this.setData({ showStudentVerifyModal: false })
      if (this._studentVerifyModalResolve) {
        this._studentVerifyModalResolve(false)
        this._studentVerifyModalResolve = null
      }
      wx.navigateTo({ url: '/package-extra/verify/student' })
    },
  },
})
