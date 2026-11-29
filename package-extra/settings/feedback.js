const userPrefs = require('../../utils/user-prefs')

Page({
  data: {
    draft: '',
    sent: false,
  },

  onInput(e) {
    this.setData({
      draft: e.detail.value,
      sent: false,
    })
  },

  onSubmit() {
    const saved = userPrefs.saveFeedback(this.data.draft)
    if (!saved) {
      wx.showToast({ title: '先写两句', icon: 'none' })
      return
    }
    this.setData({
      draft: '',
      sent: true,
    })
  },
})
