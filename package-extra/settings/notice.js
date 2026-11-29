Page({
  data: {
    // 消息推送开关（默认关闭）
    pushSport: false,
    pushPartner: false,
  },

  onShow() {
    this.loadPushSettings()
  },

  // 读取本地推送设置，无记录时默认为 false
  loadPushSettings() {
    this.setData({
      pushSport: !!wx.getStorageSync('push_sport'),
      pushPartner: !!wx.getStorageSync('push_partner'),
    })
  },

  // 运动提醒开关
  onPushSportChange(e) {
    const value = !!(e.detail && e.detail.value)
    wx.setStorageSync('push_sport', value)
    this.setData({ pushSport: value })
    wx.showToast({
      title: value ? '运动提醒已开启' : '运动提醒已关闭',
      icon: 'none',
    })
  },

  // 找搭子消息提醒开关
  onPushPartnerChange(e) {
    const value = !!(e.detail && e.detail.value)
    wx.setStorageSync('push_partner', value)
    this.setData({ pushPartner: value })
    wx.showToast({
      title: value ? '找搭子消息提醒已开启' : '找搭子消息提醒已关闭',
      icon: 'none',
    })
  },
})
