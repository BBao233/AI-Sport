Page({
  data: {
    roomId: '',
  },

  onLoad(options) {
    this.setData({
      roomId: options.roomId || 'room_preview',
    })
  },

  goBack() {
    wx.navigateBack()
  },
})
