const foodData = require('../../data/campus-foods')
const nutritionService = require('../../utils/nutrition-service')
const nutritionAiService = require('../../utils/nutrition-ai-service')
const authService = require('../../utils/auth-service')
const authGate = require('../../utils/auth-gate')
const userPrefs = require('../../utils/user-prefs')

const MEAL_CHOICES = Object.keys(nutritionService.MEAL_META).map((key) => ({
  key,
  label: nutritionService.MEAL_META[key].label,
}))

const MODE_STORAGE_KEY = 'diet-record-mode'

Page({
  behaviors: [require('../../behaviors/with-auth-gate')],

  data: {
    recordMode: 'campus',
    mealChoices: MEAL_CHOICES,
    activeMealKey: nutritionService.getDefaultMealKey(),
    manualMeal: {
      name: '',
      note: '',
      kcal: '',
      protein: '',
      carb: '',
      fat: '',
    },
    showMacroFields: true,
    aiEstimating: false,
    aiEstimate: null,
    aiEstimateError: '',
    busySaving: false,
    addingFoodId: '',
    todaySummary: {
      kcal: 0,
      targetKcal: 0,
    },
    todayMeals: [],
    keyword: '',
    activeCampus: 'siming',
    activeTargets: [],
    campuses: foodData.campuses,
    targets: foodData.targets.map((item) => ({ ...item, selected: false })),
    recommend: {
      title: '这个校区的菜',
      desc: '想吃得清淡或补蛋白，点上面的标签。',
      kcal: '—',
    },
    filteredFoods: [],
  },

  onLoad() {
    const savedCampus = userPrefs.getCampus()
    const known = foodData.campuses.some((item) => item.key === savedCampus)
    this.setData({
      activeMealKey: nutritionService.getDefaultMealKey(),
      activeCampus: known ? savedCampus : 'siming',
    })
    this.filterFoods()
  },

  buildTargetChips(activeTargets) {
    const selected = new Set(activeTargets)
    return foodData.targets.map((item) => ({
      ...item,
      selected: selected.has(item.key),
    }))
  },

  buildRecommend(activeTargets) {
    if (!activeTargets.length) {
      return {
        title: '这个校区的菜',
        desc: '想吃得清淡或补蛋白，点上面的标签。',
        kcal: '—',
      }
    }
    if (activeTargets.length === 1) {
      return foodData.foodRecommendations[activeTargets[0]]
    }
    const names = activeTargets
      .map((key) => {
        const found = foodData.targets.find((item) => item.key === key)
        return found ? found.name : key
      })
      .join(' · ')
    return {
      title: `已选 ${activeTargets.length} 个目标`,
      desc: `同时符合：${names}`,
      kcal: '—',
    }
  },

  onShow() {
    this.syncAuthState()
    this.applyStoredRecordMode()
    this.applySavedCampus()
    this.refreshTodaySummary()
  },

  applySavedCampus() {
    if (this._campusTouched) return
    const campus = userPrefs.getCampus()
    if (!campus || campus === 'all' || campus === this.data.activeCampus) return
    const known = foodData.campuses.some((item) => item.key === campus)
    if (!known) return
    this.setData({ activeCampus: campus }, () => this.filterFoods())
  },

  refreshPage() {
    this.refreshTodaySummary()
  },

  onUnload() {
    if (this._searchTimer) {
      clearTimeout(this._searchTimer)
    }
  },

  applyStoredRecordMode() {
    const mode = wx.getStorageSync(MODE_STORAGE_KEY)
    if (mode === 'manual' || mode === 'campus') {
      this.setData({ recordMode: mode })
      wx.removeStorageSync(MODE_STORAGE_KEY)
    }
  },

  refreshTodaySummary() {
    if (!authService.isLoggedIn()) {
      this.setData({ todaySummary: { kcal: 0, targetKcal: 0 }, todayMeals: [] })
      return
    }

    const profile = nutritionService.getProfile()
    const targets = nutritionService.calculateTargets(profile)
    const day = nutritionService.getDay()
    const summary = nutritionService.summarizeMeals(day, targets)

    this.setData({
      todaySummary: {
        kcal: summary.totals.kcal,
        targetKcal: targets.kcal,
      },
      todayMeals: (day.meals || []).map((meal) => ({
        ...meal,
        mealLabel: (nutritionService.MEAL_META[meal.mealKey] || nutritionService.MEAL_META.snack).label,
      })),
    })
  },

  async removeMeal(e) {
    const ok = await this.promptLoginToSave()
    if (!ok) return

    const { confirm } = await wx.showModal({
      title: '删除饮食',
      content: '确定删除这条饮食记录吗？',
      confirmText: '删除',
      confirmColor: '#dc2626',
    })
    if (!confirm) return

    const saved = nutritionService.removeMealEntry(e.currentTarget.dataset.id)
    if (!saved) {
      wx.showToast({ title: '没删掉，请稍后再试', icon: 'none' })
      return
    }
    this.refreshTodaySummary()
    wx.showToast({ title: '已删除', icon: 'none' })
  },

  switchRecordMode(e) {
    const { mode } = e.currentTarget.dataset
    if (!mode || mode === this.data.recordMode) return
    this.setData({ recordMode: mode })
  },

  selectMealKey(e) {
    const { key } = e.currentTarget.dataset
    if (!key || key === this.data.activeMealKey) return
    this.setData({ activeMealKey: key })
  },

  onManualInput(e) {
    const field = e.currentTarget.dataset.field
    this.setData({
      [`manualMeal.${field}`]: e.detail.value,
      aiEstimate: null,
      aiEstimateError: '',
    })
  },

  switchToManual() {
    this.setData({ recordMode: 'manual' })
  },

  async onTodayHintTap() {
    if (this.data.isLoggedIn) return
    await this.promptLoginToSave()
  },

  promptLoginToSave() {
    return authGate.requireLogin(this, {
      title: '登录后记录',
      desc: '登录后可保存今日饮食。',
    })
  },

  toggleMacroFields() {
    this.setData({ showMacroFields: !this.data.showMacroFields })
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
      aiEstimateError: '',
      showMacroFields: true,
    })
  },

  saveMealEntry(estimate) {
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
      this.data.activeMealKey
    )
    if (!saved) return false

    this.setData({
      manualMeal: {
        name: '',
        note: '',
        kcal: '',
        protein: '',
        carb: '',
        fat: '',
      },
      aiEstimate: null,
      aiEstimateError: '',
    })
    this.refreshTodaySummary()
    return true
  },

  applyLocalEstimate() {
    const meal = this.data.manualMeal
    if (!nutritionAiService.hasAnyInput(meal)) {
      wx.showToast({ title: '请填写餐食', icon: 'none' })
      return
    }
    this.applyEstimateToForm(nutritionAiService.getLocalEstimate(meal))
    wx.showToast({ title: '已用粗略估算', icon: 'none' })
  },

  async runAiEstimate() {
    const meal = this.data.manualMeal
    if (!nutritionAiService.hasAnyInput(meal)) {
      wx.showToast({ title: '请填写餐食', icon: 'none' })
      return
    }

    this.setData({ aiEstimating: true, aiEstimateError: '' })
    wx.showLoading({ title: '正在估算…', mask: true })

    try {
      const estimate = await nutritionAiService.estimateMeal(meal)
      this.applyEstimateToForm(estimate)
      wx.showToast({ title: '估算完成', icon: 'none' })
    } catch (error) {
      this.setData({
        aiEstimateError: '估算没通。可以重试，或先用粗略估算记上。',
      })
    } finally {
      wx.hideLoading()
      this.setData({ aiEstimating: false })
    }
  },

  async submitManualMeal() {
    if (this.data.busySaving || this.data.aiEstimating) return

    const ok = await this.promptLoginToSave()
    if (!ok) return

    const meal = this.data.manualMeal
    if (!nutritionAiService.hasAnyInput(meal)) {
      wx.showToast({ title: '先写吃了什么', icon: 'none' })
      return
    }

    if (nutritionAiService.needsEstimation(meal)) {
      this.setData({ aiEstimating: true, aiEstimateError: '' })
      wx.showLoading({ title: '正在补全…', mask: true })

      try {
        const estimate = await nutritionAiService.estimateMeal(meal)
        wx.hideLoading()
        this.setData({ aiEstimating: false })
        const saved = this.saveMealEntry(estimate)
        wx.showToast({ title: saved ? '已记好这一餐' : '没记上，请稍后再试', icon: 'none' })
      } catch (error) {
        wx.hideLoading()
        this.setData({
          aiEstimating: false,
          aiEstimateError: '这次没估出来。可以重试，或先用粗略估算记上。',
        })
      }
      return
    }

    this.setData({ busySaving: true })
    const fallback = this.data.aiEstimate || {
      name: meal.name || '自定义餐食',
      kcal: meal.kcal,
      protein: meal.protein,
      carb: meal.carb,
      fat: meal.fat,
      source: 'manual',
    }
    const saved = this.saveMealEntry(nutritionAiService.mergeMealInput(meal, fallback))
    this.setData({ busySaving: false })
    wx.showToast({ title: saved ? '已记好这一餐' : '没记上，请稍后再试', icon: 'none' })
  },

  onCampusTap(e) {
    const { campus } = e.currentTarget.dataset
    this._campusTouched = true
    if (campus && campus !== this.data.activeCampus) {
      this.setData({ activeCampus: campus }, () => {
        this.filterFoods()
      })
    }
  },

  onTargetTap(e) {
    const { target } = e.currentTarget.dataset
    if (!target) return

    const current = this.data.activeTargets
    const activeTargets = current.includes(target)
      ? current.filter((key) => key !== target)
      : current.concat(target)

    this.setData(
      {
        activeTargets,
        targets: this.buildTargetChips(activeTargets),
        recommend: this.buildRecommend(activeTargets),
      },
      () => {
        this.filterFoods()
      }
    )
  },

  onSearchInput(e) {
    const keyword = e.detail.value
    this.setData({ keyword })
    if (this._searchTimer) clearTimeout(this._searchTimer)
    this._searchTimer = setTimeout(() => {
      this.filterFoods()
    }, 120)
  },

  onSearch() {
    this.filterFoods()
  },

  filterFoods() {
    const keyword = this.data.keyword.trim().toLowerCase()
    const { activeCampus, activeTargets } = this.data
    const filteredFoods = foodData.foods.filter((food) => {
      const keywordMatched =
        !keyword ||
        food.name.toLowerCase().includes(keyword) ||
        food.place.toLowerCase().includes(keyword)
      const campusMatched = food.campus === activeCampus
      const targetMatched = foodData.matchesAllTargets(food, activeTargets)

      return keywordMatched && campusMatched && targetMatched
    })

    this.setData({ filteredFoods })
  },

  async addFood(e) {
    if (this.data.addingFoodId) return

    const ok = await this.promptLoginToSave()
    if (!ok) return

    const foodId = e.currentTarget.dataset.id
    const food = foodData.foods.find((item) => item.id === foodId)
    if (!food) {
      wx.showToast({ title: '这道菜找不到了', icon: 'none' })
      return
    }

    this.setData({ addingFoodId: foodId })
    const saved = nutritionService.addMealEntry(food, this.data.activeMealKey)
    this.setData({ addingFoodId: '' })
    if (!saved) {
      wx.showToast({ title: '没记上，请稍后再试', icon: 'none' })
      return
    }

    this.refreshTodaySummary()
    wx.showToast({
      title: `已加入${food.name}`,
      icon: 'none',
    })
  },

  goNutrition() {
    wx.navigateTo({ url: '/package-extra/nutrition/nutrition' })
  },
})
