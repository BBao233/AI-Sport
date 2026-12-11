const userSummary = require('../../utils/user-summary')
const nutritionService = require('../../utils/nutrition-service')
const authGate = require('../../utils/auth-gate')

const EMPTY_NUTRIENT = {
  value: 0,
  target: 0,
  pct: 0,
  barPct: 0,
  over: false,
  overBy: 0,
}

const EMPTY_TRAINING_FORM = {
  kind: 'strength',
  name: '',
  sets: '3',
  reps: '10',
  load: '',
  minutes: '20',
}

Page({
  behaviors: [require('../../behaviors/with-auth-gate')],

  data: {
    today: '',
    targets: {},
    summary: {
      totals: { kcal: 0, protein: 0, carb: 0, fat: 0 },
      progress: {
        kcal: { ...EMPTY_NUTRIENT },
        protein: { ...EMPTY_NUTRIENT },
        carb: { ...EMPTY_NUTRIENT },
        fat: { ...EMPTY_NUTRIENT },
      },
      completedMeals: 0,
    },
    macros: [],
    day: { meals: [], trainings: [] },
    weekCalendar: [],
    targetLabel: '维持',
    trainingForm: { ...EMPTY_TRAINING_FORM },
    busySaving: false,
    fieldErrors: {},
    trainingSubmitDisabled: true,
  },

  onShow() {
    this.syncAuthState()
    this.refreshLedger()
  },

  refreshPage() {
    this.refreshLedger()
  },

  refreshLedger() {
    const ledger = userSummary.getLedgerSummary()
    this.setData({
      ...ledger,
      trainingSubmitDisabled: !String((this.data.trainingForm && this.data.trainingForm.name) || '').trim() || this.data.busySaving,
    })
  },

  promptLoginToRecord(copy) {
    return authGate.requireLogin(this, copy || {
      title: '登录后记录',
      desc: '登录后可保存今日运动。',
    })
  },

  async onLoginHintTap() {
    if (this.data.isLoggedIn) return
    await this.promptLoginToRecord({
      title: '登录后记录',
      desc: '登录后可保存今日运动。',
    })
  },

  onTrainingKindChange(e) {
    const kind = e.currentTarget.dataset.kind
    if (!kind || kind === this.data.trainingForm.kind) return

    if (kind === 'cardio') {
      this.setData({
        trainingForm: {
          ...this.data.trainingForm,
          kind: 'cardio',
          sets: '',
          reps: '',
          load: '',
          minutes: this.data.trainingForm.minutes || '30',
        },
        fieldErrors: {},
      })
      return
    }

    this.setData({
      trainingForm: {
        ...this.data.trainingForm,
        kind: 'strength',
        sets: this.data.trainingForm.sets || '3',
        reps: this.data.trainingForm.reps || '10',
        minutes: this.data.trainingForm.minutes || '20',
      },
      fieldErrors: {},
    })
  },

  onTrainingInput(e) {
    const field = e.currentTarget.dataset.field
    const value = e.detail.value
    const nextErrors = { ...(this.data.fieldErrors || {}) }
    if (nextErrors[field]) delete nextErrors[field]
    this.setData({
      [`trainingForm.${field}`]: value,
      fieldErrors: nextErrors,
      trainingSubmitDisabled: field === 'name' ? !String(value || '').trim() : this.data.trainingSubmitDisabled,
    })
  },

  async addTraining() {
    if (this.data.busySaving) return

    const ok = await this.promptLoginToRecord()
    if (!ok) return

    const form = this.data.trainingForm
    const result = nutritionService.validateTrainingEntry(form)
    if (!result.ok) {
      const fieldErrors = {}
      if (result.field) fieldErrors[result.field] = result.message
      this.setData({ fieldErrors })
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }

    this.setData({ busySaving: true, fieldErrors: {} })
    const saved = nutritionService.addTrainingEntry(result.entry, this.data.today)
    this.setData({ busySaving: false })
    if (!saved) {
      wx.showToast({ title: '没记上，请稍后再试', icon: 'none' })
      return
    }
    this.setData({
      trainingForm: {
        ...EMPTY_TRAINING_FORM,
        kind: form.kind,
        minutes: form.kind === 'cardio' ? '30' : '20',
      },
      trainingSubmitDisabled: true,
    })
    this.refreshLedger()
    wx.showToast({ title: '已记入今日运动', icon: 'none' })
  },

  async removeTraining(e) {
    const ok = await this.promptLoginToRecord({
      title: '登录后修改',
      desc: '登录后可删除运动记录。',
    })
    if (!ok) return

    const { confirm } = await wx.showModal({
      title: '删除运动记录',
      content: '确定删除这条运动记录吗？',
      confirmText: '删除',
      confirmColor: '#dc2626',
    })
    if (!confirm) return

    const saved = nutritionService.removeTrainingEntry(e.currentTarget.dataset.id, this.data.today)
    if (!saved) {
      wx.showToast({ title: '没删掉，请稍后再试', icon: 'none' })
      return
    }
    this.refreshLedger()
    wx.showToast({ title: '已删除', icon: 'none' })
  },
})

