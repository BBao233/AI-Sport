const WELCOME_MESSAGE = {
  id: 1,
  role: 'ai',
  content: '你好。训练、吃饭、动作不标准，直接问就行。',
}

const coachService = require('../utils/coach-service')
const nutritionAi = require('../../utils/nutrition-ai-service')

const NETWORK_ERROR_TEXT = '刚才没答上来，你再说一次，或者换个更具体的问法。'

Page({
  behaviors: [require('../../behaviors/with-auth-gate')],

  data: {
    mode: 'coach',
    messageList: [WELCOME_MESSAGE],
    quickPrompts: [
      '食堂减脂怎么点菜？',
      '一周只练一次怎么开始？',
      '深蹲总怕动作不标准',
      '想增肌怎么安排晚餐？',
    ],
    estimatePrompts: ['鸡胸+米饭', '清蒸鲈鱼和青菜', '一杯奶茶', '牛肉面一份'],
    inputValue: '',
    canSend: false,
    scrollIntoView: '',
    isAiTyping: false,
    estimateResult: null,
    estimateStatus: '',
  },

  _msgId: 1,

  onLoad() {
    this.scrollToBottom()
  },

  onShow() {
    this.syncAuthState()
  },

  onModeTap(e) {
    const mode = e.currentTarget.dataset.mode
    if (!mode || mode === this.data.mode || this.data.isAiTyping) return
    this.setData({
      mode,
      estimateResult: null,
      estimateStatus: '',
      inputValue: '',
      canSend: false,
    })
  },

  onInputChange(e) {
    const inputValue = e.detail.value
    this.setData({
      inputValue,
      canSend: !!inputValue.trim() && !this.data.isAiTyping,
    })
  },

  onSend() {
    const content = (this.data.inputValue || '').trim()
    if (!content || this.data.isAiTyping) return

    if (this.data.mode === 'nutrition') {
      this._requestEstimate(content)
      return
    }

    this._msgId += 1
    const userMsg = {
      id: this._msgId,
      role: 'user',
      content,
    }

    this._msgId += 1
    const typingMsgId = this._msgId
    const typingMsg = {
      id: typingMsgId,
      role: 'ai',
      content: '我想一下…',
      isTyping: true,
    }

    this.setData(
      {
        messageList: [...this.data.messageList, userMsg, typingMsg],
        inputValue: '',
        canSend: false,
        isAiTyping: true,
      },
      () => {
        this.scrollToBottom()
        this._requestChat(content, typingMsgId)
      }
    )
  },

  onPromptTap(e) {
    if (this.data.isAiTyping) return

    this.setData(
      {
        inputValue: e.currentTarget.dataset.prompt,
        canSend: true,
      },
      () => {
        this.onSend()
      }
    )
  },

  async _requestChat(question, typingMsgId) {
    try {
      const result = await coachService.askCoach(question)
      this._finishTypingMessage(typingMsgId, result.answer)
    } catch (error) {
      console.error('[QA] AI 教练请求失败', error)
      this._finishTypingMessage(typingMsgId, NETWORK_ERROR_TEXT)
    }
  },

  async _requestEstimate(description) {
    this.setData({
      isAiTyping: true,
      canSend: false,
      estimateStatus: '正在估算…',
      estimateResult: null,
      inputValue: '',
    })

    try {
      const result = await nutritionAi.estimateMeal(description)
      this.setData({
        estimateResult: result,
        estimateStatus: '估算结果',
        isAiTyping: false,
        canSend: false,
      })
      wx.showToast({
        title: '估算完成',
        icon: 'none',
      })
    } catch (error) {
      console.error('[QA] 营养估算失败', error)
      this.setData({
        estimateResult: null,
        estimateStatus: '暂时算不出来，稍后再试一下。',
        isAiTyping: false,
        canSend: false,
      })
      wx.showToast({ title: '估算失败', icon: 'none' })
    }
  },

  _finishTypingMessage(typingMsgId, content) {
    const messageList = this.data.messageList.map((msg) => {
      if (msg.id === typingMsgId) {
        return {
          id: msg.id,
          role: 'ai',
          content,
          isTyping: false,
        }
      }
      return msg
    })

    this.setData(
      {
        messageList,
        isAiTyping: false,
        canSend: !!(this.data.inputValue || '').trim(),
      },
      () => {
        this.scrollToBottom()
      }
    )
  },

  scrollToBottom() {
    wx.nextTick(() => {
      const { messageList } = this.data
      let targetId = 'msg-bottom'

      if (messageList.length > 0) {
        targetId = `msg-${messageList[messageList.length - 1].id}`
      }

      this.setData({ scrollIntoView: '' }, () => {
        this.setData({ scrollIntoView: targetId })
      })
    })
  },
})
