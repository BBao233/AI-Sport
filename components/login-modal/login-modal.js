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
  },

  methods: {
    onMaskTap() {
      this.triggerEvent('close')
    },

    onCloseTap() {
      this.triggerEvent('close')
    },

    noop() {},

    // 根据后端/鉴权返回的 message 关键词映射友好提示
    resolveLoginErrorToast(message) {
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
        return '登录服务未配置，请联系管理员'
      }

      return text || '登录失败，请稍后重试'
    },

    // 微信手机号快捷登录回调
    async handleGetPhoneNumber(e) {
      if (this.data.loggingIn) return

      this.setData({ loggingIn: true })
      const result = await auth.loginWithPhoneNumber(e.detail)
      this.setData({ loggingIn: false })

      if (result.ok) {
        auth.applySessionToApp(getApp())
        wx.showToast({
          title: '登录成功',
          icon: 'success',
        })
        // 通知父组件关闭弹窗并刷新登录态
        this.triggerEvent('success', { user: result.user })
        this.triggerEvent('close')
        return
      }

      wx.showToast({
        title: this.resolveLoginErrorToast(result.message),
        icon: 'none',
      })
    },
  },
})
