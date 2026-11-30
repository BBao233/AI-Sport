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
    appVersion: '1.1.3',
    appVersionName: '我的与登录失败态',
  },
})
