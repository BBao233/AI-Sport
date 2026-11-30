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
    checkinChoices: [
      { key: 'fresh', label: '挺好' },
      { key: 'steady', label: '还行' },
      { key: 'hungry', label: '有点饿' },
      { key: 'tired', label: '有点累' },
    ],
    quickTrainings: [
      { key: 'squat', kind: 'strength', name: '深蹲', sets: 3, reps: 12, minutes: 0 },
      { key: 'pushup', kind: 'strength', name: '俯卧撑', sets: 3, reps: 10, minutes: 0 },
      { key: 'run', kind: 'cardio', name: '跑步', sets: 0, reps: 0, minutes: 20 },
      { key: 'walk', kind: 'cardio', name: '散步', sets: 0, reps: 0, minutes: 30 },
    ],
    busySaving: false,
    savingQuickKey: '',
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
      title: '先登录再记训练',
      desc: '登录后，训练和打卡才会进你今天的台账。',
    })
  },

  async onLoginHintTap() {
    if (this.data.isLoggedIn) return
    await this.promptLoginToRecord({
      title: '先登录再记台账',
      desc: '登录后，打卡和训练才会进你今天的台账。',
    })
  },

  goDiet() {
    wx.switchTab({ url: '/pages/diet/diet' })
  },

  goManualDiet() {
    try {
      wx.setStorageSync('diet-record-mode', 'manual')
    } catch (err) {
      wx.showToast({ title: '没切过去，请稍后再试', icon: 'none' })
      return
    }
    wx.switchTab({ url: '/pages/diet/diet' })
  },

  async goNutritionSettings() {
    const ok = await authGate.requireLogin(this, {
      title: '先登录再改营养档案',
      desc: '登录后才能保存身高体重和热量目标。',
    })
    if (!ok) return
    wx.navigateTo({ url: '/package-extra/nutrition/nutrition' })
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

  async onCheckinTap(e) {
    const key = e.currentTarget.dataset.key
    if (!key || key === this.data.day.checkin) return

    const ok = await this.promptLoginToRecord({
      title: '先登录再打卡',
      desc: '登录后，今天的身体状态才会记进你的台账。',
    })
    if (!ok) return

    const saved = nutritionService.saveReflection(this.data.day.reflection || '', key, this.data.today)
    if (!saved) {
      wx.showToast({ title: '这次没记下', icon: 'none' })
      return
    }
    this.refreshLedger()
  },

  async onQuickTraining(e) {
    if (this.data.busySaving || this.data.savingQuickKey) return

    const ok = await this.promptLoginToRecord()
    if (!ok) return

    const key = e.currentTarget.dataset.key
    const item = (this.data.quickTrainings || []).find((entry) => entry.key === key)
    if (!item) return

    this.setData({ savingQuickKey: key, busySaving: true })
    const saved = nutritionService.addTrainingEntry({
      kind: item.kind,
      name: item.name,
      sets: item.sets,
      reps: item.reps,
      load: 0,
      minutes: item.minutes,
    })
    this.setData({ savingQuickKey: '', busySaving: false })
    if (!saved) {
      wx.showToast({ title: '这次没记上', icon: 'none' })
      return
    }
    this.refreshLedger()
    const detail = item.kind === 'cardio' ? `${item.minutes} 分钟` : `${item.sets} 组`
    wx.showToast({ title: `已记下${item.name} ${detail}`, icon: 'none' })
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
    wx.showToast({ title: '训练已记录', icon: 'none' })
  },

  async removeMeal(e) {
    const ok = await this.promptLoginToRecord({
      title: '先登录再改记录',
      desc: '登录后才能删除今天已经记下的饮食。',
    })
    if (!ok) return

    const { confirm } = await wx.showModal({
      title: '删除饮食记录',
      content: '确定删除这条饮食记录吗？',
      confirmText: '删除',
      confirmColor: '#dc2626',
    })
    if (!confirm) return

    const saved = nutritionService.removeMealEntry(e.currentTarget.dataset.id, this.data.today)
    if (!saved) {
      wx.showToast({ title: '没删掉，请稍后再试', icon: 'none' })
      return
    }
    this.refreshLedger()
    wx.showToast({ title: '已删除', icon: 'none' })
  },

  async removeTraining(e) {
    const ok = await this.promptLoginToRecord({
      title: '先登录再改记录',
      desc: '登录后才能删除今天已经记下的训练。',
    })
    if (!ok) return

    const { confirm } = await wx.showModal({
      title: '删除训练记录',
      content: '确定删除这条训练记录吗？',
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

