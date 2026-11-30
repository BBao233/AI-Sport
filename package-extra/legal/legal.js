const legalContent = require('../../utils/legal-content')
const appVersion = require('../../utils/app-version')

Page({
  data: {
    type: 'about',
    title: '',
    lead: '',
    sections: [],
    versionText: '',
  },

  onLoad(options = {}) {
    const type = options.type === 'agreement' || options.type === 'privacy' ? options.type : 'about'
    const page = legalContent.getLegalPage(type)
    wx.setNavigationBarTitle({ title: page.navTitle })
    this.setData({
      type,
      title: page.title,
      lead: page.lead,
      sections: page.sections,
      versionText: type === 'about' ? `版本 ${appVersion.version} · ${appVersion.versionName}` : '',
    })
  },

  goFeedback() {
    wx.navigateTo({ url: '/package-extra/settings/feedback' })
  },
})
