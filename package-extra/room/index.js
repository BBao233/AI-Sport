const matchService = require('../../utils/match-service')
const scheduleService = require('../../utils/schedule-activity-service')
const authService = require('../../utils/auth-service')
const plazaApi = require('../../utils/plaza-api')

Page({
  data: {
    roomId: '',
    activityId: '',
    activityTitle: '',
    isGroup: false,
    groupMembers: [],
    memberCount: 0,
    maxMembers: 0,
    location: '',
    matchedUser: null,
    matchKind: 'instant',
    goal: '',
    time: '',
    campus: '',
    activeTab: 'chat',
    messages: [],
    draft: '',
    canSend: false,
    sending: false,
    chatEmpty: false,
    scrollIntoView: '',
    myContact: '',
    partnerContact: '',
    userId: '',
    isCurrentUserHost: false,
    canLeaveGroup: false,
    roomReady: false,
    roomMissing: false,
  },

  _msgId: 1,

  onLoad(options) {
    const user = authService.getCurrentUser()
    const roomId = options.roomId || ''
    const activityId = options.activityId || ''

    this.setData({
      userId: user.isLoggedIn ? user.id : '',
      roomId,
      activityId,
    })

    this.bootstrapRoom(options)
    this.scrollToBottom()
  },

  onShow() {
    const user = authService.getCurrentUser()
    this.setData({ userId: user.isLoggedIn ? user.id : '' })

    if (this.data.activityId && this.data.isGroup) {
      this.refreshGroupFromActivity(false)
    }
    this.startMessagePoll()
  },

  onHide() {
    this.markCurrentRoomRead()
    this.stopMessagePoll()
  },

  onUnload() {
    this.markCurrentRoomRead()
    this.stopMessagePoll()
  },

  bootstrapRoom(options) {
    const context = matchService.getRoomContext()
    const roomId = options.roomId || (context && context.roomId) || this.data.roomId
    const activityId = options.activityId || (context && context.activityId) || this.data.activityId
    const userInfo = authService.getCurrentUser()

    if (activityId) {
      const activity = scheduleService.getActivityById(activityId, userInfo.id)
      if (activity && activity.joined) {
        const built = scheduleService.buildRoomContext(activity, userInfo, context)
        matchService.saveRoomContext(built)
        this.applyContext(built, roomId || built.roomId, activityId)
        return
      }
    }

    // 马上约 1v1：按 roomId / context 加载，不走组局逻辑
    if (
      context &&
      context.matchedUser &&
      !context.isGroup &&
      (!roomId || !context.roomId || context.roomId === roomId)
    ) {
      this.applyContext(context, roomId || context.roomId, '')
      return
    }

    if (context && context.isGroup && context.activityId && (!activityId || context.activityId === activityId)) {
      this.applyContext(context, roomId || context.roomId, context.activityId)
      return
    }

    this.setData({
      roomId,
      activityId: activityId || '',
      roomReady: false,
      roomMissing: true,
      canLeaveGroup: false,
    })
  },

  applyContext(context, roomId, activityId) {
    const userId = this.data.userId
    const members = context.groupMembers || []
    const isGroup = !!context.isGroup
    const isCurrentUserHost = members.some((m) => m.id === userId && m.isHost)
    const canLeaveGroup = !!(
      isGroup &&
      (activityId || context.activityId) &&
      !isCurrentUserHost &&
      members.some((m) => m.id === userId)
    )

    this._msgId = (context.messages && context.messages.length) || 1
    this.setData({
      roomId: roomId || context.roomId || '',
      activityId: activityId || context.activityId || '',
      activityTitle: context.activityTitle || '',
      isGroup,
      groupMembers: members,
      memberCount: context.memberCount || members.length,
      maxMembers: context.maxMembers || 0,
      location: context.location || '',
      matchedUser: context.matchedUser || null,
      matchKind: context.matchKind || 'instant',
      goal: context.goal || '',
      time: context.time || '',
      campus: context.campus || '',
      messages: context.messages || [],
      myContact: context.myContact || '',
      partnerContact: context.partnerContact || '',
      isCurrentUserHost,
      canLeaveGroup,
      roomReady: true,
      roomMissing: false,
      chatEmpty: this.isChatEmpty(context.messages || []),
    })
    this.markCurrentRoomRead(context.messages, roomId || context.roomId)
    this.pullSharedMessages(roomId || context.roomId || '')
  },

  isChatEmpty(messages) {
    const list = messages || []
    return !list.some((item) => item && item.role !== 'system')
  },

  markCurrentRoomRead(messages, roomId) {
    const id = roomId || this.data.roomId
    if (!id) return
    matchService.markRoomRead(id, matchService.latestMessageAt(messages || this.data.messages))
  },

  presentMessage(message) {
    if (!message || message.role === 'system' || !message.senderId) return message
    const mine = message.senderId === this.data.userId
    return Object.assign({}, message, {
      role: mine ? 'me' : 'partner',
    })
  },

  async pullSharedMessages(roomId) {
    const remote = await plazaApi.listMessages(roomId)
    if (!remote) return
    const incoming = remote.map((item) => this.presentMessage(item))
    const next = matchService.mergeRoomMessages(this.data.messages, incoming)
    const prev = this.data.messages || []
    if (
      next.length === prev.length &&
      next.every((item, index) => item.id === prev[index].id && item.role === prev[index].role && item.sendStatus === prev[index].sendStatus)
    ) {
      return
    }
    this.setData({ messages: next, chatEmpty: this.isChatEmpty(next) })
    this.markCurrentRoomRead(next)
    this.scrollToBottom()
  },

  startMessagePoll() {
    this.stopMessagePoll()
    if (!this.data.roomId) return
    this._msgTimer = setInterval(() => {
      if (this.data.roomId) this.pullSharedMessages(this.data.roomId)
    }, 2000)
  },

  stopMessagePoll() {
    if (this._msgTimer) {
      clearInterval(this._msgTimer)
      this._msgTimer = null
    }
  },

  refreshGroupFromActivity(resetMessages) {
    const activityId = this.data.activityId
    if (!activityId) return

    const userInfo = authService.getCurrentUser()
    const activity = scheduleService.getActivityById(activityId, userInfo.id)
    if (!activity) return

    if (!activity.joined) {
      matchService.clearRoomContextIfActivity(activityId)
      wx.showToast({ title: '你已不在该组局', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 500)
      return
    }

    const previous = resetMessages ? null : matchService.getRoomContext()
    const built = scheduleService.buildRoomContext(activity, userInfo, previous)
    matchService.saveRoomContext(built)
    this.applyContext(built, built.roomId, activityId)
  },

  switchTab(e) {
    this.setData({ activeTab: e.currentTarget.dataset.tab })
  },

  onDraftInput(e) {
    const draft = e.detail.value
    this.setData({ draft, canSend: !!draft.trim() })
  },

  async sendMessage() {
    if (this.data.roomMissing || this.data.sending) return
    const content = (this.data.draft || '').trim()
    if (!content) return

    const user = authService.getCurrentUser()
    this._msgId += 1
    const message = {
      id: `${user.id || 'me'}-${Date.now()}`,
      senderId: user.id,
      senderName: user.nickname,
      role: 'me',
      sentAt: Date.now(),
      content,
      sendStatus: 'sending',
    }

    this.setData({
      messages: this.data.messages.concat(message),
      draft: '',
      canSend: false,
      sending: true,
      chatEmpty: false,
    })
    this.persistContext()
    this.scrollToBottom()
    await this.finishSend(message, content)
  },

  async retryMessage(e) {
    const id = e.currentTarget.dataset.id
    const message = (this.data.messages || []).find((item) => item.id === id)
    if (!message || this.data.sending) return
    this.patchMessage(id, { sendStatus: 'sending' })
    this.setData({ sending: true })
    await this.finishSend(message, message.content)
  },

  patchMessage(id, patch) {
    const messages = (this.data.messages || []).map((item) =>
      item.id === id ? Object.assign({}, item, patch) : item
    )
    this.setData({ messages })
    this.persistContext()
  },

  async finishSend(message, content) {
    const payload = Object.assign({}, message, { sendStatus: undefined })
    delete payload.sendStatus
    const pushed = await plazaApi.pushMessage(this.data.roomId, payload)
    const ok = !!pushed
    this.patchMessage(message.id, { sendStatus: ok ? 'sent' : 'failed' })
    this.setData({ sending: false })
    this.markCurrentRoomRead(this.data.messages)

    if (!ok) {
      wx.showToast({ title: '没发出去，点消息可以重试', icon: 'none' })
      return
    }

    const partnerId = this.data.matchedUser && this.data.matchedUser.id
    const soloDemo = !this.data.isGroup && String(partnerId || '').indexOf('u_200') === 0
    if (!soloDemo) return

    setTimeout(() => {
      this._msgId += 1
      const reply = {
        id: `demo-${Date.now()}`,
        senderId: partnerId,
        senderName: (this.data.matchedUser && this.data.matchedUser.nickname) || '同学',
        role: 'partner',
        sentAt: Date.now(),
        content: this.pickReply(content),
        sendStatus: 'sent',
      }
      this.setData({ messages: this.data.messages.concat(reply) })
      this.persistContext()
      plazaApi.pushMessage(this.data.roomId, reply)
      this.scrollToBottom()
    }, 900)
  },

  pickReply(content) {
    const text = content || ''
    if (this.data.isGroup) {
      if (/时间|几点|时候/.test(text)) return '行，就按这个时间，迟到的人群里说一声。'
      if (/地点|哪里|门口|场馆/.test(text)) return '地点收到，到了直接进场就行。'
      return '收到，集合时间和地点我们群里再对一下。'
    }
    if (this.data.matchKind === 'instant') {
      if (/门口|哪里|地点/.test(text)) return '好，我在体育馆门口等你。'
      return '好，我现在有空，你到了说一声。'
    }
    if (/周末|周六|周日|明天|今晚/.test(text)) return '可以，就这个时间，到时候场馆门口见。'
    return '可以，时间和地点就在这儿说定。'
  },

  onContactInput(e) {
    this.setData({ myContact: e.detail.value })
    this.persistContext()
  },

  copyContact() {
    const contact = this.data.partnerContact
    if (!contact) {
      wx.showToast({ title: '对方还没留下联系方式', icon: 'none' })
      return
    }
    wx.setClipboardData({
      data: contact,
      success: () => {
        wx.showToast({ title: '已复制对方联系方式', icon: 'none' })
      },
    })
  },

  onLeaveGroupTap() {
    if (!this.data.canLeaveGroup || !this.data.activityId) return

    wx.showModal({
      title: '退出组局',
      content: '确定退出这局并离开群聊吗？',
      success: (res) => {
        if (!res.confirm) return

        const result = scheduleService.leaveActivity(this.data.activityId, this.data.userId)
        if (result.sharePromise) result.sharePromise
        wx.showToast({ title: result.message, icon: result.ok ? 'success' : 'none' })

        if (!result.ok) return

        matchService.clearRoomContextIfActivity(this.data.activityId)
        setTimeout(() => wx.navigateBack(), 400)
      },
    })
  },

  persistContext() {
    const context = matchService.getRoomContext() || {}
    matchService.saveRoomContext({
      ...context,
      roomId: this.data.roomId,
      activityId: this.data.activityId,
      activityTitle: this.data.activityTitle,
      isGroup: this.data.isGroup,
      groupMembers: this.data.groupMembers,
      memberCount: this.data.memberCount,
      maxMembers: this.data.maxMembers,
      location: this.data.location,
      matchedUser: this.data.matchedUser,
      matchKind: this.data.matchKind,
      goal: this.data.goal,
      time: this.data.time,
      campus: this.data.campus,
      messages: this.data.messages,
      myContact: this.data.myContact,
      partnerContact: this.data.partnerContact,
      currentUserId: this.data.userId,
    })
  },

  scrollToBottom() {
    this.setData({ scrollIntoView: 'room-bottom' })
  },

  goDailyTopic() {
    wx.navigateTo({ url: '/package-extra/topic/topic' })
  },

  goBack() {
    wx.navigateBack({
      fail: () => {
        wx.switchTab({ url: '/pages/community/community' })
      },
    })
  },
})
