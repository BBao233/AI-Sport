const topicData = require('../data/daily-topics')
const matchService = require('../../utils/match-service')

Page({
  data: {
    topic: topicData.dailyTopic,
    messages: topicData.topicMessages,
    quickReplies: topicData.quickReplies,
    draft: '',
    canSend: false,
    scrollIntoView: 'topic-bottom',
    discussingCount: 0,
    showEmptyGuide: true,
  },

  _messageId: 1,

  onLoad() {
    this.refreshDiscussingCount()
    this.updateEmptyGuide()
    this.scrollToBottom()
  },

  onShow() {
    this.refreshDiscussingCount()
    this.updateEmptyGuide()
  },

  refreshDiscussingCount() {
    const stats = matchService.getFakeOnlineStats()
    this.setData({ discussingCount: stats.discussingCount })
  },

  updateEmptyGuide() {
    const messages = this.data.messages || []
    const hasUserMessage = messages.some((item) => item.type !== 'system')
    this.setData({
      showEmptyGuide: !hasUserMessage || messages.length <= 1,
    })
  },

  onDraftInput(event) {
    const draft = event.detail.value
    this.setData({
      draft,
      canSend: !!draft.trim(),
    })
  },

  useQuickReply(event) {
    this.setData({
      draft: event.currentTarget.dataset.text,
      canSend: true,
    })
  },

  sendMessage() {
    const content = this.data.draft.trim()
    if (!content) return

    this._messageId += 1
    const message = {
      id: this._messageId,
      name: '我',
      avatar: '我',
      time: '刚刚',
      content,
      mine: true,
    }

    this.setData(
      {
        messages: this.data.messages.concat(message),
        draft: '',
        canSend: false,
        showEmptyGuide: false,
      },
      () => {
        this.scrollToBottom()
      }
    )
  },

  goRules() {
    wx.navigateTo({
      url: '/package-extra/rules/rules',
    })
  },

  reportTopic() {
    wx.showActionSheet({
      itemList: ['广告骚扰', '不当内容', '误导性健康建议'],
      success: () => {
        wx.showToast({
          title: '举报已记录',
          icon: 'none',
        })
      },
    })
  },

  reportMessage(event) {
    const { name } = event.currentTarget.dataset
    wx.showActionSheet({
      itemList: ['攻击辱骂', '广告引流', '危险健康建议'],
      success: () => {
        wx.showToast({
          title: `已举报${name}`,
          icon: 'none',
        })
      },
    })
  },

  blockUser(event) {
    wx.showModal({
      title: '屏蔽该用户？',
      content: `屏蔽后将减少看到 ${event.currentTarget.dataset.name} 的讨论内容。`,
      confirmText: '屏蔽',
      success: (result) => {
        if (result.confirm) {
          wx.showToast({
            title: '已屏蔽',
            icon: 'none',
          })
        }
      },
    })
  },

  scrollToBottom() {
    wx.nextTick(() => {
      this.setData({ scrollIntoView: '' }, () => {
        this.setData({ scrollIntoView: 'topic-bottom' })
      })
    })
  },
})
