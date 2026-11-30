const auth = require('../../utils/auth-service.js')

Component({
  properties: {
    show: {
      type: Boolean,
      value: false,
    },
    title: {
      type: String,
      value: '',
    },
    desc: {
      type: String,
      value: '',
    },
  },

  data: {
    loggingIn: false,
    loginError: '',
  },

  observers: {
    show(value) {
      if (value) {
        this.setData({ loggingIn: false, loginError: '' })
      }
    },
  },

  methods: {
    onMaskTap() {
      if (this.data.loggingIn) return
      this.triggerEvent('close')
    },

    onCloseTap() {
      if (this.data.loggingIn) return
      this.triggerEvent('close')
    },

    noop() {},

    openLegal(type) {
      wx.navigateTo({
        url: `/package-extra/legal/legal?type=${type}`,
        fail: () => {
          this.setData({ loginError: '暂时打不开协议页，请稍后再试' })
        },
      })
    },

    onOpenAgreement() {
      this.openLegal('agreement')
    },

    onOpenPrivacy() {
      this.openLegal('privacy')
    },

    resolveLoginError(message) {
      const text = message || ''

      if (text.indexOf('授权') !== -1) {
        return '需要授权手机号后才能登录'
      }
      if (text.indexOf('微信登录') !== -1) {
        return '微信登录失败，请稍后重试'
      }
      if (text.indexOf('网络异常') !== -1) {
        return '网络异常，请检查网络后重试'
      }
      if (text.indexOf('未配置') !== -1 || text.indexOf('配置') !== -1) {
        return '登录服务未配置，请稍后再试'
      }
      if (text.indexOf('没存上') !== -1) {
        return '登录状态没存上，请稍后再试'
      }

      return text || '登录失败，请稍后重试'
    },

    async handleGetPhoneNumber(e) {
      if (this.data.loggingIn) return

      this.setData({ loggingIn: true, loginError: '' })
      const result = await auth.loginWithPhoneNumber(e.detail)
      this.setData({ loggingIn: false })

      if (result.ok) {
        auth.applySessionToApp(getApp())
        wx.showToast({
          title: '登录成功',
          icon: 'success',
        })
        this.triggerEvent('success', { user: result.user })
        return
      }

      const loginError = this.resolveLoginError(result.message)
      this.setData({ loginError })
      wx.showToast({
        title: loginError,
        icon: 'none',
      })
    },
  },
})
