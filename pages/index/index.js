// WebSocket 地址（本地调试）
// 注意：后端 FastAPI 实际路径为 /ws/pose；若你服务端写的是 /ws，请改回 ws://127.0.0.1:8000/ws
const WS_URL = 'ws://127.0.0.1:8000/ws/pose'

// 抽帧节流：约 4 帧/秒（250ms 间隔）
const FRAME_INTERVAL_MS = 250

// 默认运动类型，需与后端 exercises.json 一致
const DEFAULT_EXERCISE = 'squat'

Page({
  data: {
    isDetecting: false,
    connecting: false,
    statusText: '未连接',
    lastCount: 0,
    lastFeedback: '',
  },

  onLoad() {
    this._socketReady = false
    this._connecting = false
    this._isUnloaded = false
    this._lastFrameSent = 0
    this._frameListener = null
    this._socketEventsBound = false

    this._bindSocketEvents()
  },

  onUnload() {
    this._isUnloaded = true
    this._cleanupSession('页面已卸载')
  },

  /** 全局 WebSocket 事件只绑定一次，避免重复注册 */
  _bindSocketEvents() {
    if (this._socketEventsBound) return
    this._socketEventsBound = true

    wx.onSocketOpen(() => {
      const page = getCurrentPages().pop()
      if (!page || typeof page._handleSocketOpen !== 'function') return
      page._handleSocketOpen()
    })

    wx.onSocketMessage((res) => {
      const page = getCurrentPages().pop()
      if (!page || typeof page._handleSocketMessage !== 'function') return
      page._handleSocketMessage(res)
    })

    wx.onSocketError((err) => {
      const page = getCurrentPages().pop()
      if (!page || typeof page._handleSocketError !== 'function') return
      page._handleSocketError(err)
    })

    wx.onSocketClose(() => {
      const page = getCurrentPages().pop()
      if (!page || typeof page._handleSocketClose !== 'function') return
      page._handleSocketClose()
    })
  },

  /** 点击开始检测 */
  onStartCapture() {
    if (this.data.isDetecting || this._connecting) return

    wx.authorize({
      scope: 'scope.camera',
      success: () => {
        this._beginDetecting()
      },
      fail: () => {
        wx.showModal({
          title: '需要摄像头权限',
          content: '请在设置中开启摄像头，以进行 AI 动作识别',
          confirmText: '去设置',
          success: (res) => {
            if (res.confirm) {
              wx.openSetting({
                success: (settingRes) => {
                  if (settingRes.authSetting['scope.camera']) {
                    this._beginDetecting()
                  }
                },
              })
            }
          },
        })
      },
    })
  },

  _beginDetecting() {
    this.setData({
      isDetecting: true,
      connecting: true,
      statusText: '正在连接…',
      lastCount: 0,
      lastFeedback: '',
    })
    this._connectWebSocket()
  },

  /** 点击停止检测 */
  onStopCapture() {
    this._cleanupSession('已停止检测')
  },

  onCameraError(e) {
    console.error('[Camera]', e.detail)
    wx.showToast({
      title: '摄像头异常',
      icon: 'none',
    })
    this._cleanupSession('摄像头异常')
  },

  _connectWebSocket() {
    if (this._socketReady) {
      this._handleSocketOpen()
      return
    }

    this._connecting = true

    wx.connectSocket({
      url: WS_URL,
      fail: (err) => {
        console.error('[WebSocket] connectSocket fail', err)
        this._connecting = false
        this.setData({
          connecting: false,
          statusText: '连接失败',
          isDetecting: false,
        })
        wx.showToast({
          title: '无法连接服务器',
          icon: 'none',
        })
      },
    })
  },

  _handleSocketOpen() {
    if (this._isUnloaded || !this.data.isDetecting) return

    this._socketReady = true
    this._connecting = false

    this.setData({
      connecting: false,
      statusText: '已连接，正在检测',
    })

    // 通知后端当前运动类型
    this._sendSocketJson({
      action: 'config',
      exercise_type: DEFAULT_EXERCISE,
    })

    // 等待 camera 节点渲染后再启动抽帧
    wx.nextTick(() => {
      setTimeout(() => {
        if (!this._isUnloaded && this.data.isDetecting) {
          this._startFrameCapture()
        }
      }, 300)
    })
  },

  _handleSocketMessage(res) {
    if (this._isUnloaded) return

    let data
    try {
      data = JSON.parse(res.data)
    } catch (err) {
      console.warn('[WebSocket] 非 JSON 消息', res.data)
      return
    }

    console.log('[Pose反馈]', data)

    if (data.type === 'result' && data.success) {
      console.log('[关键点 COCO17]', data.keypoints)
      console.log('[纠正建议]', data.feedback)
      console.log('[计数/角度]', {
        count: data.count,
        angle: data.angle,
        stage: data.stage,
      })

      this.setData({
        lastCount: data.count || 0,
        lastFeedback: data.feedback || '',
        statusText: data.count_increased ? '完成一次！' : '检测中',
      })
    } else if (data.type === 'error') {
      console.warn('[服务端错误]', data.message)
      this.setData({ statusText: data.message || '识别异常' })
    }
  },

  _handleSocketError(err) {
    console.error('[WebSocket] error', err)
    if (this._isUnloaded) return
    this.setData({ statusText: '连接异常' })
    wx.showToast({ title: 'WebSocket 异常', icon: 'none' })
  },

  _handleSocketClose() {
    console.log('[WebSocket] closed')
    this._socketReady = false
    this._connecting = false
    if (!this._isUnloaded && this.data.isDetecting) {
      this.setData({ statusText: '连接已断开' })
    }
  },

  /** 启动摄像头帧监听（带节流） */
  _startFrameCapture() {
    this._stopFrameCapture()

    const cameraContext = wx.createCameraContext('camera')
    this._frameListener = cameraContext.onCameraFrame((frame) => {
      if (!this._socketReady || !this.data.isDetecting) return

      const now = Date.now()
      if (now - this._lastFrameSent < FRAME_INTERVAL_MS) return
      this._lastFrameSent = now

      try {
        const base64 = wx.arrayBufferToBase64(frame.data)
        this._sendSocketJson({
          action: 'frame',
          exercise_type: DEFAULT_EXERCISE,
          frame: base64,
          width: frame.width,
          height: frame.height,
          format: 'rgba',
        })
      } catch (err) {
        console.error('[抽帧] Base64 转换失败', err)
      }
    })
  },

  _stopFrameCapture() {
    if (this._frameListener) {
      this._frameListener.stop()
      this._frameListener = null
    }
    this._lastFrameSent = 0
  },

  _sendSocketJson(payload) {
    if (!this._socketReady) return
    wx.sendSocketMessage({
      data: JSON.stringify(payload),
      fail: (err) => {
        console.error('[WebSocket] send fail', err, payload.action)
      },
    })
  },

  /** 停止抽帧 + 关闭 WebSocket + 重置 UI */
  _cleanupSession(statusText) {
    this._stopFrameCapture()

    const wasConnected = this._socketReady || this._connecting
    this._socketReady = false
    this._connecting = false

    if (wasConnected) {
      try {
        wx.closeSocket()
      } catch (e) {
        console.warn('[WebSocket] closeSocket', e)
      }
    }

    if (!this._isUnloaded) {
      this.setData({
        isDetecting: false,
        connecting: false,
        statusText: statusText || '未连接',
      })
    }
  },
})
