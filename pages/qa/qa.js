// ⚠️ 请将下方地址替换为你自己的 cpolar 公网域名（保留 /api/chat 路径）
// 示例：https://abcd1234.cpolar.cn/api/chat
const CHAT_API_URL = 'https://YOUR_CPOLAR_DOMAIN.cpolar.cn/api/chat'

const WELCOME_MESSAGE = {
  id: 1,
  role: 'ai',
  content:
    '同学你好！我是你的AI健身教练，无论是减脂、增肌还是饮食计算，都可以随时问我哦！',
}

Page({
  data: {
    messageList: [WELCOME_MESSAGE],
    inputValue: '',
    canSend: false,
    scrollIntoView: '',
    isAiTyping: false,
  },

  _msgId: 1,

  onLoad() {
    this.scrollToBottom()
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
      content: 'AI 正在思考中...',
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
        this.requestAI(content, typingMsgId)
      }
    )
  },

  requestAI(question, typingMsgId) {
    wx.request({
      url: CHAT_API_URL,
      method: 'POST',
      header: {
        'content-type': 'application/json',
      },
      data: {
        question,
      },
      success: (res) => {
        if (res.statusCode === 200 && res.data && res.data.answer) {
          this._replaceTypingMessage(typingMsgId, res.data.answer)
        } else {
          this._replaceTypingMessage(
            typingMsgId,
            '抱歉，网络开小差了，请检查后端服务是否开启，或者稍后再试。'
          )
        }
      },
      fail: () => {
        this._replaceTypingMessage(
          typingMsgId,
          '抱歉，网络开小差了，请检查后端服务是否开启，或者稍后再试。'
        )
      },
    })
  },

  _replaceTypingMessage(typingMsgId, content) {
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
