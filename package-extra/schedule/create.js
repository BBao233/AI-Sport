const scheduleService = require('../../utils/schedule-activity-service')
const authService = require('../../utils/auth-service')
const authGate = require('../../utils/auth-gate')
const userPrefs = require('../../utils/user-prefs')
const nutritionService = require('../../utils/nutrition-service')

Page({
  behaviors: [require('../../behaviors/with-auth-gate')],

  data: {
    sports: scheduleService.SPORT_OPTIONS.filter((item) => item.key !== 'all'),
    campuses: [
      { key: 'siming', name: '思明' },
      { key: 'xiangan', name: '翔安' },
      { key: 'zhangzhou', name: '漳州' },
    ],
    goals: scheduleService.GOAL_OPTIONS.filter((item) => item.key !== 'all'),
    experienceOptions: scheduleService.EXPERIENCE_OPTIONS.filter((item) => item.key !== 'all'),
    genderOptions: scheduleService.GENDER_OPTIONS,
    groupSizeOptions: scheduleService.GROUP_SIZE_OPTIONS.filter((item) => item.key !== 'all'),
    maxMemberOptions: [4, 6, 8, 10],
    sport: 'badminton',
    campus: 'siming',
    goal: 'casual',
    experience: 'beginner',
    genderReq: 'all',
    groupSize: 'medium',
    title: '',
    location: '',
    eventDate: '',
    eventTime: '15:00',
    minDate: '',
    note: '',
    maxMembers: 6,
    tagInput: '',
    tags: [],
    submitting: false,
  },

  async onLoad() {
    const today = scheduleService.formatDate(new Date())
    this.setData({ minDate: today })

    const ok = await authGate.requireStudentVerified(this, {
      title: '发起组局前确认学生身份',
      desc: '发局给同学看之前，先确认你是在校学生。',
    })
    if (!ok) {
      setTimeout(() => wx.navigateBack(), 300)
      return
    }
    this.applySavedPreference()
  },

  applySavedPreference() {
    const preference = scheduleService.loadPreference()
    const maxMembersMap = {
      small: 4,
      medium: 6,
      large: 8,
      all: 6,
    }
    const today = this.data.minDate || scheduleService.formatDate(new Date())
    let eventDate = preference.scheduleDate || today
    if (eventDate < today) {
      eventDate = today
    }

    const savedCampus = userPrefs.getCampus()
    const profile = nutritionService.getProfile()
    const goalFromProfile = profile.target === 'muscle'
      ? 'muscle'
      : profile.target === 'fatloss'
        ? 'fatloss'
        : 'casual'
    const campus = preference.scheduleCampus && preference.scheduleCampus !== 'all'
      ? preference.scheduleCampus
      : (savedCampus !== 'all' ? savedCampus : this.data.campus)

    this.setData({
      eventDate,
      eventTime: preference.scheduleTimeValue || '15:00',
      sport: preference.scheduleSport !== 'all' ? preference.scheduleSport : this.data.sport,
      campus,
      goal: preference.scheduleGoal !== 'all' ? preference.scheduleGoal : goalFromProfile,
      experience: preference.scheduleExperience !== 'all' ? preference.scheduleExperience : 'beginner',
      genderReq: preference.scheduleGender || 'all',
      groupSize: preference.scheduleGroupSize !== 'all' ? preference.scheduleGroupSize : 'medium',
      maxMembers: maxMembersMap[preference.scheduleGroupSize] || 6,
      note: preference.preferenceNote || '',
    })
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field
    this.setData({ [field]: e.detail.value })
  },

  selectChip(e) {
    const { field, value } = e.currentTarget.dataset
    this.setData({ [field]: value })
  },

  onDateChange(e) {
    this.setData({ eventDate: e.detail.value })
  },

  onTimeChange(e) {
    this.setData({ eventTime: e.detail.value })
  },

  changeMaxMembers(e) {
    const values = this.data.maxMemberOptions
    this.setData({ maxMembers: values[e.detail.value] || 6 })
  },

  addTag() {
    const tag = this.data.tagInput.trim()
    if (!tag) return
    if (tag.length > 12) {
      wx.showToast({ title: '单个标签最多 12 字', icon: 'none' })
      return
    }
    if (this.data.tags.length >= 3) {
      wx.showToast({ title: '最多 3 个标签', icon: 'none' })
      return
    }
    if (this.data.tags.includes(tag)) return

    this.setData({
      tags: this.data.tags.concat(tag),
      tagInput: '',
    })
  },

  removeTag(e) {
    const index = e.currentTarget.dataset.index
    const tags = this.data.tags.filter((_, i) => i !== index)
    this.setData({ tags })
  },

  buildPayload() {
    const { title, location, eventDate, eventTime, note } = this.data
    const goalItem = this.data.goals.find((item) => item.key === this.data.goal)
    const experienceItem =
      this.data.experienceOptions.find((item) => item.key === this.data.experience) ||
      scheduleService.EXPERIENCE_OPTIONS.find((item) => item.key === this.data.experience)
    const genderItem = scheduleService.GENDER_OPTIONS.find((item) => item.key === this.data.genderReq)
    const dateLabel = scheduleService.formatDisplayDate(eventDate)
    const timeLabel = `${dateLabel} ${eventTime}`

    return {
      title: (title || '').trim(),
      sport: this.data.sport,
      goal: this.data.goal,
      goalName: goalItem ? goalItem.name : '随便动动',
      campus: this.data.campus,
      location: (location || '').trim(),
      eventDate,
      eventTime,
      timeSlot: scheduleService.getRelativeSlot(eventDate),
      timeLabel,
      experience: this.data.experience,
      experienceName: experienceItem ? experienceItem.name : '',
      genderReq: this.data.genderReq,
      genderReqName: genderItem ? genderItem.name : '',
      maxMembers: this.data.maxMembers,
      tags: this.data.tags,
      note: (note || '').trim(),
    }
  },

  async submitForm() {
    if (this.data.submitting) return

    const ok = await authGate.requireStudentVerified(this, {
      title: '发起组局前确认学生身份',
      desc: '发局给同学看之前，先确认你是在校学生。',
    })
    if (!ok) return

    const payload = this.buildPayload()
    const validation = scheduleService.validateCreatePayload(payload)
    if (!validation.ok) {
      wx.showToast({ title: validation.message, icon: 'none' })
      return
    }

    this.setData({ submitting: true })

    const userInfo = authService.getCurrentUser()
    const result = scheduleService.createActivity(payload, userInfo)

    if (!result.ok) {
      this.setData({ submitting: false })
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }

    wx.showToast({
      title: result.message,
      icon: 'success',
    })

    setTimeout(() => {
      wx.redirectTo({
        url: `/package-extra/schedule/detail?id=${result.activity.id}`,
        fail: () => {
          this.setData({ submitting: false })
          wx.navigateBack()
        },
      })
    }, 400)
  },
})
