const userPrefs = require('../../utils/user-prefs')

Page({
  data: {
    draft: '',
    sent: false,
    submitting: false,
    submitError: '',
  },

  onInput(e) {
    this.setData({
      draft: e.detail.value,
      sent: false,
      submitError: '',
    })
  },

  onSubmit() {
    if (this.data.submitting) return

    this.setData({ submitting: true, submitError: '' })
    const result = userPrefs.saveFeedback(this.data.draft)
    this.setData({ submitting: false })

    if (!result || !result.ok) {
      const message = (result && result.message) || '先写两句'
      this.setData({ submitError: message })
      wx.showToast({ title: message, icon: 'none' })
      return
    }
    this.setData({
      draft: '',
      sent: true,
      submitError: '',
    })
  },
})
