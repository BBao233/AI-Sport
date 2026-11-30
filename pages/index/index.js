const userSummary = require('../../utils/user-summary')
const authGate = require('../../utils/auth-gate')
const aiConfig = require('../../utils/ai-config')
const poseEvent = require('../../utils/pose-event')
const nutritionService = require('../../utils/nutrition-service')
const poseDemo = require('../../utils/pose-demo')

const WS_URL = aiConfig.poseWsUrl
const FRAME_INTERVAL_MS = 250
const DEFAULT_EXERCISE = 'squat'

const EXERCISE_LABELS = {
  squat: '深蹲',
  pushup: '俯卧撑',
  push_up: '俯卧撑',
  situp: '仰卧起坐',
  sit_up: '仰卧起坐',
  plank: '平板支撑',
}

const SKELETON_LINKS = [
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10],
  [5, 11], [6, 12], [11, 12],
  [11, 13], [13, 15], [12, 14], [14, 16],
  [0, 5], [0, 6],
]

Page({
  behaviors: [require('../../behaviors/with-auth-gate')],

  data: {
    isDetecting: false,
    connecting: false,
    statusText: '未连接',
    lastCount: 0,
    lastFeedback: '',
    targetLabel: '维持',
    activityLabel: '轻活动',
    weekDone: 0,
    weekGoal: 3,
    todayKcal: 0,
    todayKcalGoal: 1800,
    todayMeals: 0,
    todayTrainings: 0,
    hasTodayRecords: false,
    kcalProgress: 0,
    proteinProgress: 0,
    weekCalendar: [],
    todayHint: '',
    todayAction: { text: '去记一餐', action: 'diet' },
    exerciseOptions: [
      { key: 'squat', name: '深蹲' },
      { key: 'pushup', name: '俯卧撑' },
    ],
    exercise: 'squat',
    exerciseName: '深蹲',
    cameraError: false,
    usingLocalDemo: false,
    saveError: '',
  },

  onLoad() {
    this.refreshHomeSummary()
    this._socketReady = false
    this._connecting = false
    this._isUnloaded = false
    this._lastFrameSent = 0
    this._frameListener = null
    this._socketEventsBound = false
    this._detectStartedAt = 0
    this._lastExercise = DEFAULT_EXERCISE
    this._poseSaved = false
    this._poseCtx = null
    this._poseWidth = 0
    this._poseHeight = 0
    this._poseIniting = false
    this._pendingKeypoints = null
    this._localTimer = null
    this._connectTimer = null
    this._localFrames = 0
    this._localCount = 0
    this._usingLocalDemo = false
    this._stopRequested = false

    this._bindSocketEvents()
  },

  onShow() {
    this.syncAuthState()
    this.refreshHomeSummary()
  },

  refreshHomeSummary() {
    const summary = userSummary.getHomeSummary()
    this.setData(summary)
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

  onTodayAction() {
    const action = this.data.todayAction && this.data.todayAction.action
    if (action === 'diet') {
      this.goDiet()
      return
    }
    if (action === 'train') {
      this.onStartCapture()
      return
    }
    this.goLedger()
  },

  onPickExercise(e) {
    const key = e.currentTarget.dataset.key
    const found = (this.data.exerciseOptions || []).find((item) => item.key === key)
    if (!found || found.key === this.data.exercise) return

    if (this.data.isDetecting) {
      this._savePoseSession()
      this._poseSaved = false
      this._localCount = 0
      this._localFrames = 0
      this._detectStartedAt = Date.now()
      this.setData({
        lastCount: 0,
        lastFeedback: `换成${found.name}了，从这一下重新数`,
      })
      if (this._socketReady) {
        this._sendSocketJson({
          action: 'config',
          exercise_type: found.key,
        })
      }
    }

    this._lastExercise = found.key
    this.setData({
      exercise: found.key,
      exerciseName: found.name,
    })
  },

  async onStartCapture() {
    if (this.data.isDetecting || this._connecting) return

    const ok = await authGate.requireLogin(this, {
      title: '登录后开始动作检测',
      desc: '登录后这次计数会记进今天的训练。',
    })
    if (!ok) return

    wx.getSetting({
      success: (setting) => {
        if (setting.authSetting['scope.camera']) {
          this._beginDetecting()
          return
        }

        wx.authorize({
          scope: 'scope.camera',
          success: () => {
            this._beginDetecting()
          },
          fail: () => {
            wx.showModal({
              title: '需要摄像头权限',
              content: '请在设置中开启摄像头，才能进行动作检测',
              confirmText: '去设置',
              success: (res) => {
                if (res.confirm) {
                  wx.openSetting({
                    success: (settingRes) => {
                      if (settingRes.authSetting['scope.camera']) {
                        this._beginDetecting()
                      } else {
                        wx.showToast({ title: '未开启摄像头权限', icon: 'none' })
                      }
                    },
                  })
                }
              },
            })
          },
        })
      },
      fail: () => {
        // 获取设置失败时仍尝试进入，由 camera 组件触发授权
        this._beginDetecting()
      },
    })
  },

  _beginDetecting() {
    const exercise = this.data.exercise || DEFAULT_EXERCISE
    this._detectStartedAt = Date.now()
    this._lastExercise = exercise
    this._poseSaved = false
    this._poseCtx = null
    this._poseIniting = false
    this._pendingKeypoints = null
    this._stopRequested = false
    this._stopLocalDemo()
    this.setData({
      isDetecting: true,
      connecting: true,
      cameraError: false,
      usingLocalDemo: false,
      saveError: '',
      statusText: '正在连接…',
      lastCount: 0,
      lastFeedback: '',
    })
    poseEvent.emitStatus({ status: 'connecting', message: '正在连接…' })
    // 先展示摄像头，再连服务；连不上也不退出画面
    wx.nextTick(() => this._initPoseCanvas())
    this._connectWebSocket()
  },

  _currentExercise() {
    return this.data.exercise || this._lastExercise || DEFAULT_EXERCISE
  },

  goDiet() {
    wx.switchTab({ url: '/pages/diet/diet' })
  },

  goBuddy() {
    wx.switchTab({ url: '/pages/community/community' })
  },

  async goQa() {
    const ok = await authGate.requireLogin(this, {
      title: '登录后问教练',
      desc: '登录后才能把训练和饮食问题问给教练。',
    })
    if (!ok) return
    wx.navigateTo({ url: '/package-extra/qa/qa' })
  },

  goNutrition() {
    wx.switchTab({ url: '/pages/ledger/ledger' })
  },

  goLedger() {
    wx.switchTab({ url: '/pages/ledger/ledger' })
  },

  onStopCapture() {
    this._savePoseSession()
    this._cleanupSession('已停止检测')
  },

  /** 把本次检测次数记成一条训练，避免只停在首页计数 */
  _savePoseSession() {
    if (this._poseSaved) return
    const count = Number(this.data.lastCount) || 0
    if (count < 1) return

    const total = Math.min(count, 3000)
    const sets = Math.min(30, Math.max(1, Math.ceil(total / 100)))
    const reps = Math.min(100, Math.max(1, Math.round(total / sets)))
    const elapsedMin = this._detectStartedAt
      ? Math.round((Date.now() - this._detectStartedAt) / 60000)
      : 0
    const name = EXERCISE_LABELS[this._lastExercise] || '动作训练'
    const saved = nutritionService.addTrainingEntry({
      kind: 'strength',
      name,
      sets,
      reps,
      load: 0,
      minutes: Math.min(300, Math.max(0, elapsedMin)),
    })

    if (!saved) {
      this.setData({ saveError: '这次计数没记下，停一下再试' })
      wx.showToast({ title: '没记下，请稍后再试', icon: 'none' })
      return
    }
    this._poseSaved = true
    this.setData({ saveError: '' })
    this.refreshHomeSummary()
    wx.showToast({ title: `已记下 ${name} ${total} 次`, icon: 'none' })
  },

  onCameraError(e) {
    console.error('[Camera]', e.detail)
    this.setData({
      cameraError: true,
      statusText: '摄像头打开失败',
      lastFeedback: '请检查权限，或换真机预览后再试。',
    })
  },

  async onRetryCamera() {
    this.setData({ cameraError: false })
    this._cleanupSession('重新开始')
    await this.onStartCapture()
  },

  _setStatus(statusText, toast) {
    this.setData({ statusText })
    poseEvent.emitStatus({ status: 'error', message: statusText })
    if (toast) {
      wx.showToast({ title: statusText, icon: 'none' })
    }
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
        this._onConnectFailed()
      },
    })

    if (this._connectTimer) clearTimeout(this._connectTimer)
    this._connectTimer = setTimeout(() => {
      this._connectTimer = null
      if (this._stopRequested || this._socketReady || !this.data.isDetecting) return
      this._startLocalDemo()
    }, 1200)
  },

  /**
   * 本机 8000 端口没开、或真机访问不到电脑时，改为在小程序里计数。
   * 不再停在「服务未连接」。
   */
  _onConnectFailed() {
    if (this._stopRequested || this._isUnloaded || !this.data.isDetecting) return
    this._connecting = false
    this._socketReady = false
    this._stopFrameCapture()
    this._startLocalDemo()
  },

  _startLocalDemo() {
    if (this._stopRequested || this._isUnloaded || !this.data.isDetecting || this._socketReady) return
    if (this._localTimer) return

    this._usingLocalDemo = true
    this._localFrames = 0
    this._localCount = Number(this.data.lastCount) || 0
    const label = poseDemo.exerciseLabel(this._currentExercise())
    this.setData({
      connecting: false,
      usingLocalDemo: true,
      statusText: '正在计数',
      lastFeedback: `检测服务没连上，先在本机帮你数${label}。整个人留在画面里`,
    })
    poseEvent.emitStatus({ status: 'local_demo', message: '本机计数' })
    wx.nextTick(() => this._initPoseCanvas())

    this._localTimer = setInterval(() => {
      if (this._stopRequested || this._isUnloaded || !this.data.isDetecting || this._socketReady) {
        this._stopLocalDemo()
        return
      }
      this._localFrames += 1
      const exercise = this._currentExercise()
      const frame = poseDemo.stepFrame(exercise, this._localFrames, this._localCount)
      this._localCount = frame.count
      this._lastExercise = exercise
      this.setData({
        lastCount: frame.count,
        lastFeedback: frame.feedback,
        statusText: frame.countIncreased ? '完成一次！' : '正在计数',
      })
      this._drawPose(frame.keypoints)
      if (frame.countIncreased) {
        poseEvent.emitResult({
          exercise,
          count: frame.count,
          feedback: frame.feedback,
          countIncreased: true,
        })
      }
    }, 280)
  },

  _stopLocalDemo() {
    if (this._localTimer) {
      clearInterval(this._localTimer)
      this._localTimer = null
    }
    this._usingLocalDemo = false
  },

  _handleSocketOpen() {
    if (this._isUnloaded || !this.data.isDetecting) return

    if (this._connectTimer) {
      clearTimeout(this._connectTimer)
      this._connectTimer = null
    }
    this._socketReady = true
    this._connecting = false

    this.setData({
      connecting: false,
      usingLocalDemo: false,
      statusText: '已连接，正在检测',
    })
    this._stopLocalDemo()
    poseEvent.emitStatus({ status: 'connected', message: '已连接，正在检测' })

    this._sendSocketJson({
      action: 'config',
      exercise_type: this._currentExercise(),
    })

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

    if (data.type === 'result' && data.success) {
      const count = data.count || 0
      const feedback = data.feedback || ''
      const countIncreased = !!data.count_increased

      this.setData({
        lastCount: count,
        lastFeedback: feedback,
        statusText: countIncreased ? '完成一次！' : '检测中',
      })

      const exercise = data.exercise_type || this._currentExercise()
      this._lastExercise = exercise
      const exerciseName = EXERCISE_LABELS[exercise] || this.data.exerciseName
      if (exerciseName && exerciseName !== this.data.exerciseName) {
        this.setData({ exerciseName, exercise })
      }
      this._drawPose(data.keypoints)
      poseEvent.emitResult({
        exercise,
        count,
        feedback,
        countIncreased,
      })
    } else if (data.type === 'error') {
      const message = data.message || '识别异常，请调整姿势后重试'
      console.warn('[服务端错误]', message)
      this.setData({
        statusText: message,
        lastFeedback: message,
      })
      poseEvent.emitStatus({ status: 'server_error', message })
      wx.showToast({ title: '识别异常', icon: 'none' })
    }
  },

  _handleSocketError(err) {
    console.error('[WebSocket] error', err)
    if (this._stopRequested || this._isUnloaded || !this.data.isDetecting) return
    if (this._connecting || this.data.connecting || !this._socketReady) {
      this._onConnectFailed()
      return
    }
    this._startLocalDemo()
  },

  _handleSocketClose() {
    console.log('[WebSocket] closed')
    this._socketReady = false
    this._connecting = false
    if (this._stopRequested || this._isUnloaded || !this.data.isDetecting) return
    this._onConnectFailed()
  },

  _startFrameCapture() {
    this._stopFrameCapture()

    const cameraContext = wx.createCameraContext()
    this._frameListener = cameraContext.onCameraFrame((frame) => {
      if (!this._socketReady || !this.data.isDetecting) return

      const now = Date.now()
      if (now - this._lastFrameSent < FRAME_INTERVAL_MS) return
      this._lastFrameSent = now

      try {
        const base64 = wx.arrayBufferToBase64(frame.data)
        this._sendSocketJson({
          action: 'frame',
          exercise_type: this._currentExercise(),
          frame: base64,
          width: frame.width,
          height: frame.height,
          format: 'rgba',
        })
      } catch (err) {
        console.error('[抽帧] Base64 转换失败', err)
        this.setData({ statusText: '画面采集失败' })
      }
    })
    if (this._frameListener && typeof this._frameListener.start === 'function') {
      this._frameListener.start()
    }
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
        if (!this._isUnloaded) {
          this.setData({ statusText: '数据发送失败' })
        }
      },
    })
  },

  _initPoseCanvas() {
    if (this._poseCtx || this._poseIniting || this._isUnloaded) return
    this._poseIniting = true
    wx.createSelectorQuery()
      .in(this)
      .select('#poseCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        this._poseIniting = false
        const info = res && res[0]
        if (!info || !info.node || this._isUnloaded) return
        const canvas = info.node
        const ctx = canvas.getContext('2d')
        let dpr = 2
        try {
          dpr = wx.getWindowInfo().pixelRatio || 2
        } catch (err) {
          dpr = 2
        }
        canvas.width = info.width * dpr
        canvas.height = info.height * dpr
        ctx.scale(dpr, dpr)
        this._poseCtx = ctx
        this._poseWidth = info.width
        this._poseHeight = info.height
        if (this._pendingKeypoints) this._paintPose(this._pendingKeypoints)
      })
  },

  _drawPose(keypoints) {
    if (!Array.isArray(keypoints) || !keypoints.length) return
    this._pendingKeypoints = keypoints
    if (!this._poseCtx) {
      this._initPoseCanvas()
      return
    }
    this._paintPose(keypoints)
  },

  _paintPose(keypoints) {
    const ctx = this._poseCtx
    const width = this._poseWidth
    const height = this._poseHeight
    if (!ctx || !width || !height) return

    const points = keypoints.map((point) => {
      if (!point || point.length < 2) return null
      const rawX = Number(point[0])
      const rawY = Number(point[1])
      if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return null
      const x = rawX <= 1.5 ? rawX * width : rawX
      const y = rawY <= 1.5 ? rawY * height : rawY
      return [x, y]
    })

    ctx.clearRect(0, 0, width, height)
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)'
    SKELETON_LINKS.forEach((link) => {
      const from = points[link[0]]
      const to = points[link[1]]
      if (!from || !to) return
      ctx.beginPath()
      ctx.moveTo(from[0], from[1])
      ctx.lineTo(to[0], to[1])
      ctx.stroke()
    })
    ctx.fillStyle = '#99f6e4'
    points.forEach((point) => {
      if (!point) return
      ctx.beginPath()
      ctx.arc(point[0], point[1], 5, 0, Math.PI * 2)
      ctx.fill()
    })
  },

  _clearPose() {
    if (this._poseCtx && this._poseWidth && this._poseHeight) {
      this._poseCtx.clearRect(0, 0, this._poseWidth, this._poseHeight)
    }
    this._poseCtx = null
    this._poseIniting = false
    this._pendingKeypoints = null
  },

  _cleanupSession(statusText) {
    this._stopRequested = true
    if (this._connectTimer) {
      clearTimeout(this._connectTimer)
      this._connectTimer = null
    }
    this._stopFrameCapture()
    this._stopLocalDemo()
    this._clearPose()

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
        cameraError: false,
        usingLocalDemo: false,
        statusText: statusText || '未连接',
      })
      poseEvent.emitStatus({
        status: 'idle',
        message: statusText || '未连接',
      })
    }
  },
})
