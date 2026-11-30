App({
  onLaunch() {
    const authService = require('./utils/auth-service')
    authService.applySessionToApp(this)

    wx.login({
      success: () => {},
    })
  },
  globalData: {
    userInfo: null,
    // 业务版本；上传微信时请与开发者工具填写的版本保持一致
    appVersion: '1.1.2',
    appVersionName: '验证与台账体验',
  },
})
