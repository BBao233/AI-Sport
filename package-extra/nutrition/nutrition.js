const nutritionService = require('../../utils/nutrition-service')
const nutritionAiService = require('../../utils/nutrition-ai-service')
const authGate = require('../../utils/auth-gate')

const SEX_CHOICES = [
  { key: 'female', label: '女' },
  { key: 'male', label: '男' },
]
const ACTIVITY_CHOICES = [
  { key: 'sedentary', label: '久坐少动' },
  { key: 'light', label: '轻活动' },
  { key: 'moderate', label: '规律训练' },
  { key: 'active', label: '高活动' },
]
const TARGET_CHOICES = [
  { key: 'fatloss', label: '减脂' },
  { key: 'maintain', label: '维持' },
  { key: 'muscle', label: '增肌' },
]
const MEAL_CHOICES = Object.keys(nutritionService.MEAL_META).map((key) => ({
  key,
  label: nutritionService.MEAL_META[key].label,
}))
const CHECKIN_CHOICES = [
  { key: 'fresh', label: '状态好' },
  { key: 'steady', label: '正常' },
  { key: 'hungry', label: '饿得快' },
  { key: 'tired', label: '训练累' },
]

function getChoiceIndex(choices, key) {
  const index = choices.findIndex((choice) => choice.key === key)
  return index >= 0 ? index : 0
}

Page({
  behaviors: [require('../../behaviors/with-auth-gate')],

  data: {
    today: '',
    profile: {},
    targets: {},
    summary: {},
    day: {},
    sexChoices: SEX_CHOICES,
    activityChoices: ACTIVITY_CHOICES,
    targetChoices: TARGET_CHOICES,
    mealChoices: MEAL_CHOICES,
    checkinChoices: CHECKIN_CHOICES,
    sexIndex: 0,
    activityIndex: 1,
    targetIndex: 1,
    mealIndex: 1,
    manualMeal: {
      name: '',
      note: '',
      kcal: '',
      protein: '',
      carb: '',
      fat: '',
    },
    aiEstimating: false,
    aiEstimate: null,
    trainingForm: {
      kind: 'strength',
      name: '',
      sets: '3',
      reps: '10',
      load: '',
      minutes: '20',
    },
  },

  async onLoad() {
    const ok = await authGate.requireLogin(this)
    if (!ok) {
      wx.navigateBack({
        fail: () => wx.switchTab({ url: '/pages/ledger/ledger' }),
      })
      return
    }
    this.refreshLedger()
  },

  onShow() {
    this.syncAuthState()
    this.refreshLedger()
  },

  refreshLedger() {
    const profile = nutritionService.getProfile()
    const targets = nutritionService.calculateTargets(profile)
    const today = nutritionService.getDateKey()
    const day = nutritionService.getDay(today)
    const summary = nutritionService.summarizeMeals(day, targets)
    this.setData({
      today,
      profile,
      targets,
      day: {
        ...day,
        trainings: day.trainings.map((training) => ({
          ...training,
          kindLabel: training.kind === 'cardio' ? '有氧' : training.kind === 'strength' ? '力量' : '',
          metaText: nutritionService.formatTrainingMeta(training),
        })),
      },
      summary,
      sexIndex: getChoiceIndex(SEX_CHOICES, profile.sex),
      activityIndex: getChoiceIndex(ACTIVITY_CHOICES, profile.activity),
      targetIndex: getChoiceIndex(TARGET_CHOICES, profile.target),
      mealIndex: getChoiceIndex(MEAL_CHOICES, nutritionService.getDefaultMealKey()),
    })
  },

  /** 用当前表单即时重算目标，不写存储；顶部热量/宏量立即可见 */
  previewTargets(profilePatch) {
    const profile = { ...this.data.profile, ...(profilePatch || {}) }
    const targets = nutritionService.calculateTargets(profile)
    const day = this.data.day.meals
      ? this.data.day
      : nutritionService.getDay(this.data.today || nutritionService.getDateKey())
    const summary = nutritionService.summarizeMeals(day, targets)
    this.setData({ profile, targets, summary })
  },

  onProfileInput(e) {
    const field = e.currentTarget.dataset.field
    this.previewTargets({ [field]: e.detail.value })
  },

  onSexChange(e) {
    const index = Number(e.detail.value)
    this.setData({ sexIndex: index })
    this.previewTargets({ sex: SEX_CHOICES[index].key })
  },

  onActivityChange(e) {
    const index = Number(e.detail.value)
    this.setData({ activityIndex: index })
    this.previewTargets({ activity: ACTIVITY_CHOICES[index].key })
  },

  onTargetChange(e) {
    const index = Number(e.detail.value)
    this.setData({ targetIndex: index })
    this.previewTargets({ target: TARGET_CHOICES[index].key })
  },

  saveProfile() {
    const nextProfile = nutritionService.saveProfile(this.data.profile)
    if (!nextProfile) {
      wx.showToast({ title: '没存上，请稍后再试', icon: 'none' })
      return
    }
    this.refreshLedger()
    wx.showToast({
      title: `已更新 · ${nutritionService.calculateTargets(nextProfile).kcal} kcal`,
      icon: 'none',
    })
  },

  onMealChange(e) {
    this.setData({ mealIndex: Number(e.detail.value) })
  },

  onMealInput(e) {
    const field = e.currentTarget.dataset.field
    this.setData({
      [`manualMeal.${field}`]: e.detail.value,
      aiEstimate: null,
    })
  },

  applyEstimateToForm(estimate) {
    this.setData({
      manualMeal: {
        name: estimate.name,
        note: this.data.manualMeal.note,
        kcal: String(estimate.kcal),
        protein: String(estimate.protein),
        carb: String(estimate.carb),
        fat: String(estimate.fat),
      },
      aiEstimate: estimate,
    })
  },

  saveManualMealEntry(estimate) {
    const mealKey = MEAL_CHOICES[this.data.mealIndex].key
    const saved = nutritionService.addMealEntry(
      {
        name: estimate.name,
        note: String(this.data.manualMeal.note || '').trim(),
        kcal: estimate.kcal,
        protein: estimate.protein,
        carb: estimate.carb,
        fat: estimate.fat,
        source: estimate.source === 'manual' ? 'manual' : 'ai-estimated',
      },
      mealKey,
      this.data.today
    )
    if (!saved) return false
    this.setData({
      manualMeal: { name: '', note: '', kcal: '', protein: '', carb: '', fat: '' },
      aiEstimate: null,
    })
    this.refreshLedger()
    return true
  },

  async runAiEstimate() {
    const meal = this.data.manualMeal
    if (!nutritionAiService.hasAnyInput(meal)) {
      wx.showToast({ title: '随便写点吃了什么', icon: 'none' })
      return
    }

    this.setData({ aiEstimating: true })
    wx.showLoading({ title: '正在估算…', mask: true })

    try {
      const estimate = await nutritionAiService.estimateMeal(meal)
      this.applyEstimateToForm(estimate)
      wx.showToast({ title: '估算完成', icon: 'none' })
    } catch (error) {
      wx.showToast({ title: '估算失败，请稍后再试', icon: 'none' })
    } finally {
      wx.hideLoading()
      this.setData({ aiEstimating: false })
    }
  },

  async addManualMeal() {
    const meal = this.data.manualMeal
    if (!nutritionAiService.hasAnyInput(meal)) {
      wx.showToast({ title: '先写吃了什么', icon: 'none' })
      return
    }

    if (nutritionAiService.needsEstimation(meal)) {
      this.setData({ aiEstimating: true })
      wx.showLoading({ title: '正在补全…', mask: true })

      try {
        const estimate = await nutritionAiService.estimateMeal(meal)
        wx.hideLoading()
        this.setData({ aiEstimating: false })
        const saved = this.saveManualMealEntry(estimate)
        wx.showToast({ title: saved ? '已登记一餐' : '没记上，请稍后再试', icon: 'none' })
      } catch (error) {
        wx.hideLoading()
        this.setData({ aiEstimating: false })
        wx.showToast({ title: '这次没估出来', icon: 'none' })
      }
      return
    }

    const fallback = this.data.aiEstimate || {
      name: meal.name || '自定义餐食',
      kcal: meal.kcal,
      protein: meal.protein,
      carb: meal.carb,
      fat: meal.fat,
      source: 'manual',
    }
    const saved = this.saveManualMealEntry(nutritionAiService.mergeMealInput(meal, fallback))
    wx.showToast({ title: saved ? '已登记一餐' : '没记上，请稍后再试', icon: 'none' })
  },

  removeMeal(e) {
    const saved = nutritionService.removeMealEntry(e.currentTarget.dataset.id, this.data.today)
    if (!saved) {
      wx.showToast({ title: '没删掉，请稍后再试', icon: 'none' })
      return
    }
    this.refreshLedger()
  },

  onCheckinTap(e) {
    const checkin = e.currentTarget.dataset.key
    const saved = nutritionService.saveReflection(this.data.day.reflection, checkin, this.data.today)
    if (!saved) {
      wx.showToast({ title: '这次没记下', icon: 'none' })
      return
    }
    this.refreshLedger()
  },

  onReflectionInput(e) {
    this.setData({ 'day.reflection': e.detail.value })
  },

  saveReflection() {
    const saved = nutritionService.saveReflection(
      this.data.day.reflection,
      this.data.day.checkin,
      this.data.today
    )
    if (!saved) {
      wx.showToast({ title: '没存上，请稍后再试', icon: 'none' })
      return
    }
    this.refreshLedger()
    wx.showToast({ title: '打卡日记已保存', icon: 'none' })
  },

  onTrainingInput(e) {
    const field = e.currentTarget.dataset.field
    this.setData({ [`trainingForm.${field}`]: e.detail.value })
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
    })
  },

  addTraining() {
    const form = this.data.trainingForm
    const result = nutritionService.validateTrainingEntry(form)
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    const saved = nutritionService.addTrainingEntry(result.entry, this.data.today)
    if (!saved) {
      wx.showToast({ title: '没记上，请稍后再试', icon: 'none' })
      return
    }
    this.setData({
      trainingForm: {
        kind: form.kind,
        name: '',
        sets: form.kind === 'strength' ? '3' : '',
        reps: form.kind === 'strength' ? '10' : '',
        load: '',
        minutes: form.kind === 'cardio' ? '30' : '20',
      },
    })
    this.refreshLedger()
    wx.showToast({ title: '训练组已登记', icon: 'none' })
  },

  removeTraining(e) {
    const saved = nutritionService.removeTrainingEntry(e.currentTarget.dataset.id, this.data.today)
    if (!saved) {
      wx.showToast({ title: '没删掉，请稍后再试', icon: 'none' })
      return
    }
    this.refreshLedger()
  },
})
