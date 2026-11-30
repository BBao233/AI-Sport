const studentVerifyService = require('../../utils/student-verify-service')
const authGate = require('../../utils/auth-gate')
const runtimeConfig = require('../../utils/runtime-config')

const LOGIN_COPY = {
  title: '先登录再验证',
  desc: '登录后才能提交学生身份，通过后就可以找搭子、组局。',
}

Page({
  behaviors: [require('../../behaviors/with-auth-gate')],

  data: {
    status: 'unverified',
    showDevTools: runtimeConfig.isDevelopment(),
    mockApproved: false,
    verifyMeta: {},
    verifyRecord: {},
    photoPath: '',
    unionpayUrl: studentVerifyService.UNIONPAY_VERIFY_URL,
    unionpayDesc: '',
    unionpayAction: '',
    submitting: false,
    choosingPhoto: false,
    submitError: '',
  },

  onLoad() {
    this.refreshStatus()
  },

  onShow() {
    this.refreshStatus()
  },

  refreshStatus() {
    const record = studentVerifyService.loadRecord()
    const status = record.status || 'unverified'
    const meta = studentVerifyService.getStatusMeta()
    const unionpayUrl = studentVerifyService.UNIONPAY_VERIFY_URL
    const showDevTools = this.data.showDevTools

    this.setData({
      status,
      mockApproved: status === 'verified',
      verifyMeta: meta,
      verifyRecord: record,
      photoPath: record.photoPath || this.data.photoPath || '',
      unionpayUrl,
      unionpayDesc: unionpayUrl
        ? '跳转云闪付完成大学生身份认证'
        : showDevTools
          ? '开发环境未配置地址，点一下会模拟提交'
          : '暂未开通，请改用学生证照片',
      unionpayAction: unionpayUrl ? '去认证' : showDevTools ? '模拟提交' : '暂未开通',
      submitting: false,
    })
  },

  enterPending(method, photoPath) {
    const result = studentVerifyService.submitVerification({
      method,
      photoPath: photoPath || '',
    })

    if (!result.ok) {
      this.setData({
        submitError: result.message || '提交失败，请稍后再试',
        submitting: false,
      })
      wx.showToast({ title: result.message || '提交失败', icon: 'none' })
      return result
    }

    this.setData({
      status: 'pending',
      mockApproved: false,
      submitting: false,
      submitError: '',
      verifyRecord: result.record,
      verifyMeta: studentVerifyService.getStatusMeta(),
    })

    return result
  },

  async onUnionPayTap() {
    if (this.data.status !== 'unverified' || this.data.submitting) return

    const ok = await authGate.requireLogin(this, LOGIN_COPY)
    if (!ok) return

    this.setData({ submitting: true, submitError: '' })

    const launch = studentVerifyService.describeUnionPayLaunch()
    if (launch.ok && launch.mode === 'webview') {
      wx.navigateTo({
        url: `/package-extra/webview/webview?url=${encodeURIComponent(launch.url)}`,
        success: () => {
          const result = this.enterPending('unionpay')
          if (result.ok) {
            wx.showToast({ title: '已打开云闪付，提交审核中', icon: 'none' })
          }
        },
        fail: () => {
          this.setData({
            submitting: false,
            submitError: '打不开云闪付页面，请改用学生证照片',
          })
        },
      })
      return
    }

    if (this.data.showDevTools) {
      const result = this.enterPending('unionpay')
      if (result.ok) {
        wx.showToast({
          title: '开发环境已模拟提交',
          icon: 'none',
        })
      }
      return
    }

    this.setData({
      submitting: false,
      submitError: launch.message || '云闪付暂未开通，请改用学生证照片',
    })
  },

  onChoosePhoto() {
    if (this.data.status !== 'unverified' || this.data.choosingPhoto) return

    this.setData({ choosingPhoto: true, submitError: '' })
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file || !file.tempFilePath) {
          wx.showToast({ title: '没选上照片，再试一次', icon: 'none' })
          return
        }
        this.setData({ photoPath: file.tempFilePath, submitError: '' })
      },
      fail: (err) => {
        const msg = (err && err.errMsg) || ''
        if (msg.indexOf('cancel') !== -1) return
        wx.showToast({ title: '没选上照片，再试一次', icon: 'none' })
      },
      complete: () => {
        this.setData({ choosingPhoto: false })
      },
    })
  },

  async onSubmitPhoto() {
    if (this.data.status !== 'unverified' || this.data.submitting) return

    const ok = await authGate.requireLogin(this, LOGIN_COPY)
    if (!ok) return

    if (!this.data.photoPath) {
      this.setData({ submitError: '请先上传学生证照片' })
      wx.showToast({ title: '请先上传学生证照片', icon: 'none' })
      return
    }

    this.setData({ submitting: true, submitError: '' })
    const result = this.enterPending('photo', this.data.photoPath)
    if (result.ok) {
      wx.showToast({
        title: '已提交，审核中',
        icon: 'none',
      })
    }
  },

  goCommunity() {
    wx.switchTab({ url: '/pages/community/community' })
  },

  onUnbindTap() {
    if (this.data.status !== 'verified') return

    wx.showModal({
      title: '提示',
      content: '确定要解除学生身份绑定吗？解除后需重新认证。',
      confirmText: '确定',
      cancelText: '取消',
      success: (res) => {
        if (!res.confirm) return

        if (!studentVerifyService.resetVerification()) {
          wx.showToast({ title: '解除失败，请稍后再试', icon: 'none' })
          return
        }
        this.setData({
          status: 'unverified',
          mockApproved: false,
          photoPath: '',
          submitError: '',
          verifyRecord: studentVerifyService.loadRecord(),
          verifyMeta: studentVerifyService.getStatusMeta(),
        })
        wx.showToast({
          title: '已解除绑定',
          icon: 'none',
        })
      },
    })
  },

  onDemoApprove() {
    this.onMockApproveChange({ detail: { value: true } })
  },

  onMockApproveChange(e) {
    if (!this.data.showDevTools) return
    const checked = !!(e.detail && e.detail.value)

    if (checked) {
      const result = studentVerifyService.markVerified(
        (this.data.verifyRecord && this.data.verifyRecord.method) || 'unionpay'
      )
      if (!result.ok) {
        wx.showToast({ title: result.message || '没存上', icon: 'none' })
        return
      }
      this.setData({
        status: 'verified',
        mockApproved: true,
        submitError: '',
        verifyRecord: result.record,
        verifyMeta: studentVerifyService.getStatusMeta(),
      })
      wx.showToast({ title: '验证成功', icon: 'success' })
      return
    }

    if (!studentVerifyService.resetVerification()) {
      wx.showToast({ title: '重置失败，请稍后再试', icon: 'none' })
      return
    }
    this.setData({
      status: 'unverified',
      mockApproved: false,
      photoPath: '',
      submitError: '',
      verifyRecord: studentVerifyService.loadRecord(),
      verifyMeta: studentVerifyService.getStatusMeta(),
    })
    wx.showToast({ title: '已重置为未验证', icon: 'none' })
  },
})
