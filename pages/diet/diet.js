Page({
  data: {
    keyword: '',
    activeCampus: 'siming',
  },

  onCampusTap(e) {
    const { campus } = e.currentTarget.dataset
    if (campus && campus !== this.data.activeCampus) {
      this.setData({ activeCampus: campus })
    }
  },

  onSearchInput(e) {
    this.setData({ keyword: e.detail.value })
  },

  onSearch() {
    wx.showToast({
      title: '功能开发中',
      icon: 'none',
    })
  },
})
