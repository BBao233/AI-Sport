Page({
  goFeedback() {
    wx.navigateTo({
      url: '/package-extra/settings/feedback',
      fail: () => wx.showToast({ title: '打不开反馈页', icon: 'none' }),
    })
  },

  data: {
    rules: [
      {
        title: '围绕运动与校园场景讨论',
        desc: '每日话题、约练和打卡都应尽量具体，减少无关刷屏。',
      },
      {
        title: '尊重不同目标和水平',
        desc: '新手、减脂、增肌和低频运动用户都可以被认真对待。',
      },
      {
        title: '不发隐私与引流信息',
        desc: '不要在公开讨论中散布联系方式、证件信息或商业引流内容。',
      },
      {
        title: '不传播危险健康建议',
        desc: '避免极端饮食、伤病误导和未经验证的医疗承诺。',
      },
    ],
  },
})
