const STORAGE_KEY = 'schedule-activities-v2'
const JOINED_KEY = 'schedule-joined-v1'
const PREFERENCE_KEY = 'schedule-preference-v1'
const plazaApi = require('./plaza-api')

// 主包不可 require 分包 package-extra/data，预览数据放主包内
const DAILY_TOPIC_PREVIEW = {
  title: '食堂减脂餐最难坚持哪一步？',
  desc: '可以聊点餐经验、记录麻烦点，也可以分享今天吃了什么。',
  tags: ['每日话题', '减脂', '校园饮食'],
}

function getDailyTopicPreview() {
  return {
    title: DAILY_TOPIC_PREVIEW.title,
    desc: DAILY_TOPIC_PREVIEW.desc,
    tags: DAILY_TOPIC_PREVIEW.tags.slice(),
  }
}

const SPORT_OPTIONS = [
  { key: 'all', name: '不限项目', icon: '全' },
  { key: 'basketball', name: '篮球', icon: '篮' },
  { key: 'badminton', name: '羽毛球', icon: '羽' },
  { key: 'run', name: '跑步', icon: '跑' },
  { key: 'gym', name: '健身', icon: '健' },
  { key: 'script', name: '剧本杀', icon: '剧' },
  { key: 'football', name: '足球', icon: '足' },
  { key: 'swim', name: '游泳', icon: '泳' },
  { key: 'yoga', name: '瑜伽', icon: '瑜' },
]

const EXPERIENCE_OPTIONS = [
  { key: 'all', name: '不限经验' },
  { key: 'beginner', name: '零基础可来' },
  { key: 'basic', name: '有基础即可' },
  { key: 'skilled', name: '需要一定经验' },
  { key: 'expert', name: '老手局' },
]

const GENDER_OPTIONS = [
  { key: 'all', name: '不限性别' },
  { key: 'female_first', name: '女生优先' },
  { key: 'female_only', name: '仅限女生' },
  { key: 'male_first', name: '男生优先' },
  { key: 'male_only', name: '仅限男生' },
]

const GROUP_SIZE_OPTIONS = [
  { key: 'all', name: '不限人数' },
  { key: 'small', name: '2-4 人小局' },
  { key: 'medium', name: '4-6 人常规' },
  { key: 'large', name: '6 人以上' },
]

const GOAL_OPTIONS = [
  { key: 'all', name: '不限目标' },
  { key: 'fatloss', name: '减脂' },
  { key: 'muscle', name: '增肌' },
  { key: 'run', name: '跑步' },
  { key: 'casual', name: '随便动动' },
]

const SORT_OPTIONS = [
  { key: 'recommend', name: '推荐' },
  { key: 'latest', name: '最新' },
  { key: 'almost_full', name: '即将满员' },
  { key: 'today', name: '今天' },
]

const QUICK_ENTRIES = [
  { key: 'instant', name: '马上约', desc: '现在就能练', icon: '约' },
  { key: 'filter', name: '慢慢挑', desc: '按条件找', icon: '筛' },
  { key: 'topic', name: '今日话题', desc: '热聊一下', icon: '题' },
  { key: 'create', name: '我来组', desc: '缺人你来发', icon: '组' },
  { key: 'mine', name: '我的局', desc: '已加入的', icon: '我' },
]

const CAMPUS_MAP = {
  siming: '思明',
  xiangan: '翔安',
  zhangzhou: '漳州',
}

const TIME_MAP = {
  today: '今天',
  tomorrow: '明天',
  weekend: '周末',
}

function pad(num) {
  return String(num).padStart(2, '0')
}

function formatDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function formatDisplayDate(dateStr) {
  if (!dateStr) return ''
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  return `${Number(parts[1])}月${Number(parts[2])}日`
}

function getRelativeSlot(dateStr) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(`${dateStr}T00:00:00`)
  const diffDays = Math.round((target - today) / 86400000)

  if (diffDays <= 0) return 'today'
  if (diffDays === 1) return 'tomorrow'
  if (target.getDay() === 0 || target.getDay() === 6) return 'weekend'
  return 'custom'
}

function getOptionName(options, key) {
  const item = options.find((option) => option.key === key)
  return item ? item.name : ''
}

function createSeedActivities() {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)

  const weekend = new Date(today)
  const day = weekend.getDay()
  const daysUntilSaturday = day === 6 ? 0 : day === 0 ? 6 : 6 - day
  weekend.setDate(today.getDate() + daysUntilSaturday)

  const sunday = new Date(weekend)
  sunday.setDate(weekend.getDate() + (weekend.getDay() === 0 ? 0 : 1))

  return [
    {
      id: 'act_1001',
      title: '思明夜跑 5K 轻松局',
      sport: 'run',
      sportName: '跑步',
      goal: 'fatloss',
      goalName: '减脂',
      campus: 'siming',
      campusName: '思明',
      location: '白城沙滩集合',
      timeSlot: 'today',
      eventDate: formatDate(today),
      eventTime: '20:30',
      timeLabel: `今天 20:30`,
      dateLabel: formatDisplayDate(formatDate(today)),
      experience: 'beginner',
      experienceName: '零基础可来',
      genderReq: 'all',
      genderReqName: '不限性别',
      maxMembers: 8,
      members: [
        { id: 'u_3001', nickname: '阿杰', avatarText: '杰', isHost: true },
        { id: 'u_3002', nickname: '小雨', avatarText: '雨' },
        { id: 'u_3003', nickname: '老周', avatarText: '周' },
      ],
      tags: ['配速 6-7', '新手友好'],
      note: '跑完可以一起拉伸，不卷配速。',
      hot: true,
      status: 'open',
      roomId: 'room_act_1001',
      createdAt: Date.now() - 3600000,
    },
    {
      id: 'act_1002',
      title: '翔安羽毛球双打缺 2 人',
      sport: 'badminton',
      sportName: '羽毛球',
      goal: 'casual',
      goalName: '随便动动',
      campus: 'xiangan',
      campusName: '翔安',
      location: '翔安体育馆 3 号场',
      timeSlot: 'tomorrow',
      eventDate: formatDate(tomorrow),
      eventTime: '15:00',
      timeLabel: `明天 15:00`,
      dateLabel: formatDisplayDate(formatDate(tomorrow)),
      experience: 'basic',
      experienceName: '有基础即可',
      genderReq: 'all',
      genderReqName: '不限性别',
      maxMembers: 4,
      members: [
        { id: 'u_3004', nickname: '队长阿晴', avatarText: '晴', isHost: true },
        { id: 'u_3005', nickname: 'Momo', avatarText: 'M' },
      ],
      tags: ['自带球拍', '水平不限'],
      note: '已有 2 人，再来 2 位就能开打了。',
      hot: true,
      status: 'open',
      roomId: 'room_act_1002',
      createdAt: Date.now() - 7200000,
    },
    {
      id: 'act_1003',
      title: '周末篮球半场 3v3',
      sport: 'basketball',
      sportName: '篮球',
      goal: 'muscle',
      goalName: '增肌',
      campus: 'siming',
      campusName: '思明',
      location: '思明风雨操场',
      timeSlot: 'weekend',
      eventDate: formatDate(weekend),
      eventTime: '16:00',
      timeLabel: `周六 16:00`,
      dateLabel: formatDisplayDate(formatDate(weekend)),
      experience: 'skilled',
      experienceName: '需要一定经验',
      genderReq: 'male_first',
      genderReqName: '男生优先',
      maxMembers: 6,
      members: [
        { id: 'u_3006', nickname: '大刘', avatarText: '刘', isHost: true },
        { id: 'u_3007', nickname: '小陈', avatarText: '陈' },
        { id: 'u_3008', nickname: 'Kiki', avatarText: 'K' },
        { id: 'u_3009', nickname: '阿北', avatarText: '北' },
      ],
      tags: ['3v3', '会打基础'],
      note: '缺 2 人凑满 6 人，打完可以一起去吃饭。',
      hot: false,
      status: 'open',
      roomId: 'room_act_1003',
      createdAt: Date.now() - 86400000,
    },
    {
      id: 'act_1004',
      title: '漳州校区健身搭子',
      sport: 'gym',
      sportName: '健身',
      goal: 'muscle',
      goalName: '增肌',
      campus: 'zhangzhou',
      campusName: '漳州',
      location: '漳州校区健身房',
      timeSlot: 'tomorrow',
      eventDate: formatDate(tomorrow),
      eventTime: '19:00',
      timeLabel: `明天 19:00`,
      dateLabel: formatDisplayDate(formatDate(tomorrow)),
      experience: 'beginner',
      experienceName: '零基础可来',
      genderReq: 'all',
      genderReqName: '不限性别',
      maxMembers: 4,
      members: [{ id: 'u_3010', nickname: '铁牛', avatarText: '牛', isHost: true }],
      tags: ['练胸背', '可带新手'],
      note: '一起监督打卡，练完可以交流动作。',
      hot: false,
      status: 'open',
      roomId: 'room_act_1004',
      createdAt: Date.now() - 5400000,
    },
    {
      id: 'act_1005',
      title: '剧本杀 + 轻运动破冰局',
      sport: 'script',
      sportName: '剧本杀',
      goal: 'casual',
      goalName: '随便动动',
      campus: 'siming',
      campusName: '思明',
      location: '校外剧本馆 · 大学路',
      timeSlot: 'weekend',
      eventDate: formatDate(sunday),
      eventTime: '14:00',
      timeLabel: `周日 14:00`,
      dateLabel: formatDisplayDate(formatDate(sunday)),
      experience: 'beginner',
      experienceName: '零基础可来',
      genderReq: 'female_first',
      genderReqName: '女生优先',
      maxMembers: 6,
      members: [
        { id: 'u_3011', nickname: '剧本社长', avatarText: '社', isHost: true },
        { id: 'u_3012', nickname: '柚子', avatarText: '柚' },
        { id: 'u_3013', nickname: '小满', avatarText: '满' },
        { id: 'u_3014', nickname: 'Allen', avatarText: 'A' },
        { id: 'u_3015', nickname: '七七', avatarText: '七' },
      ],
      tags: ['社交向', '女生优先'],
      note: '差 1 人开局，结束后可以一起慢跑回校。',
      hot: true,
      status: 'open',
      roomId: 'room_act_1005',
      createdAt: Date.now() - 1800000,
    },
    {
      id: 'act_1006',
      title: '思明足球友谊赛',
      sport: 'football',
      sportName: '足球',
      goal: 'casual',
      goalName: '随便动动',
      campus: 'siming',
      campusName: '思明',
      location: '思明足球场',
      timeSlot: 'weekend',
      eventDate: formatDate(weekend),
      eventTime: '09:00',
      timeLabel: `周六 09:00`,
      dateLabel: formatDisplayDate(formatDate(weekend)),
      experience: 'basic',
      experienceName: '有基础即可',
      genderReq: 'male_only',
      genderReqName: '仅限男生',
      maxMembers: 10,
      members: [
        { id: 'u_3016', nickname: '队长', avatarText: '队', isHost: true },
        { id: 'u_3017', nickname: '10号', avatarText: '10' },
        { id: 'u_3018', nickname: '门将', avatarText: '门' },
        { id: 'u_3019', nickname: '中场', avatarText: '中' },
        { id: 'u_3020', nickname: '边锋', avatarText: '边' },
        { id: 'u_3021', nickname: '后卫', avatarText: '后' },
        { id: 'u_3022', nickname: '替补A', avatarText: 'A' },
      ],
      tags: ['友谊赛', '穿球鞋'],
      note: '还缺 3 人，欢迎来凑人数。',
      hot: false,
      status: 'open',
      roomId: 'room_act_1006',
      createdAt: Date.now() - 43200000,
    },
    {
      id: 'act_1007',
      title: '瑜伽晨练小团',
      sport: 'yoga',
      sportName: '瑜伽',
      goal: 'fatloss',
      goalName: '减脂',
      campus: 'siming',
      campusName: '思明',
      location: '颂恩楼前草坪',
      timeSlot: 'tomorrow',
      eventDate: formatDate(tomorrow),
      eventTime: '07:30',
      timeLabel: `明天 07:30`,
      dateLabel: formatDisplayDate(formatDate(tomorrow)),
      experience: 'beginner',
      experienceName: '零基础可来',
      genderReq: 'female_only',
      genderReqName: '仅限女生',
      maxMembers: 6,
      members: [
        { id: 'u_3023', nickname: '瑜伽社', avatarText: '瑜', isHost: true },
        { id: 'u_3024', nickname: '南南', avatarText: '南' },
      ],
      tags: ['自带瑜伽垫', '晨练'],
      note: '适合刚开始练的同学，动作会带着做。',
      hot: false,
      status: 'open',
      roomId: 'room_act_1007',
      createdAt: Date.now() - 9600000,
    },
  ]
}

function isHealthyActivity(activity) {
  return !!(
    activity &&
    activity.id &&
    activity.title &&
    activity.sport &&
    activity.campus &&
    activity.roomId &&
    Array.isArray(activity.members) &&
    Number(activity.maxMembers) > 0
  )
}

function isHealthyActivityList(list) {
  return Array.isArray(list) && list.length > 0 && list.every(isHealthyActivity)
}

function normalizeActivity(activity) {
  const raw = activity || {}
  const members = Array.isArray(raw.members) ? raw.members : []
  const maxMembers = Math.max(Number(raw.maxMembers) || members.length || 1, 1)
  const memberCount = members.length
  const spotsLeft = Math.max(maxMembers - memberCount, 0)
  const fillPercent = Math.round((memberCount / maxMembers) * 100)
  const isAlmostFull = spotsLeft > 0 && spotsLeft <= 2
  const status =
    memberCount >= maxMembers
      ? 'full'
      : raw.status === 'ended'
        ? 'ended'
        : 'open'

  return Object.assign({}, raw, {
    members,
    maxMembers,
    memberCount,
    spotsLeft,
    fillPercent,
    isAlmostFull,
    status,
    experienceName: raw.experienceName || getOptionName(EXPERIENCE_OPTIONS, raw.experience),
    genderReqName: raw.genderReqName || getOptionName(GENDER_OPTIONS, raw.genderReq),
    hostName: (members.find((m) => m.isHost) || members[0] || {}).nickname || '同学',
    hostAvatar: (members.find((m) => m.isHost) || members[0] || {}).avatarText || '主',
    memberAvatars: members.slice(0, 5).map((m) => m.avatarText),
    membersPreview: members
      .slice(0, 3)
      .map((m) => m.nickname)
      .join('、'),
  })
}

function matchesExperience(activityExperience, filterExperience) {
  if (filterExperience === 'all') return true
  if (!activityExperience || activityExperience === 'all') return true
  if (filterExperience === 'beginner') {
    return ['beginner', 'basic'].includes(activityExperience)
  }
  if (filterExperience === 'basic') {
    return ['beginner', 'basic', 'skilled'].includes(activityExperience)
  }
  if (filterExperience === 'skilled') {
    return ['basic', 'skilled', 'expert'].includes(activityExperience)
  }
  if (filterExperience === 'expert') {
    return ['skilled', 'expert'].includes(activityExperience)
  }
  return activityExperience === filterExperience
}

function matchesGroupSize(maxMembers, groupSize) {
  if (groupSize === 'all') return true
  if (groupSize === 'small') return maxMembers <= 4
  if (groupSize === 'medium') return maxMembers >= 4 && maxMembers <= 6
  if (groupSize === 'large') return maxMembers >= 6
  return true
}

function matchesGender(activityGender, filterGender) {
  if (filterGender === 'all') return true
  if (activityGender === 'all') return true
  if (filterGender === activityGender) return true
  if (filterGender === 'female_first' && activityGender === 'female_only') return true
  if (filterGender === 'male_first' && activityGender === 'male_only') return true
  return false
}

function getBootstrapActivities() {
  const seed = createSeedActivities().map(normalizeActivity)
  const stored = wx.getStorageSync(STORAGE_KEY)
  if (!stored || !stored.length) {
    return seed
  }

  const normalized = stored.map(normalizeActivity)
  if (isHealthyActivityList(normalized)) {
    return normalized
  }

  // 共享板被残缺数据污染时，回退到内置种子，避免广场空白/崩溃
  return seed
}

function loadActivities() {
  const list = getBootstrapActivities()
  wx.setStorageSync(STORAGE_KEY, list)
  return list
}

function saveActivities(activities) {
  wx.setStorageSync(STORAGE_KEY, activities)
}

const LOCAL_ONLY_KEEP_MS = 15 * 60 * 1000

function mergePlazaActivities(remoteList, localList) {
  const byId = {}
  ;(remoteList || []).forEach((item) => {
    if (item && item.id) byId[item.id] = normalizeActivity(item)
  })
  const now = Date.now()
  ;(localList || []).forEach((item) => {
    if (!item || !item.id) return
    const local = normalizeActivity(item)
    const remote = byId[local.id]
    if (!remote) {
      if (now - (Number(local.createdAt) || 0) <= LOCAL_ONLY_KEEP_MS) {
        byId[local.id] = local
      }
      return
    }
    const localMembers = (local.members || []).length
    const remoteMembers = (remote.members || []).length
    if (localMembers > remoteMembers || (Number(local.createdAt) || 0) > (Number(remote.createdAt) || 0)) {
      byId[local.id] = local
    }
  })
  return Object.keys(byId).map((id) => byId[id])
}

function saveSharedActivities(list) {
  if (!isHealthyActivityList(list)) return []
  let local = []
  try {
    local = wx.getStorageSync(STORAGE_KEY) || []
  } catch (err) {
    local = []
  }
  const merged = mergePlazaActivities(list, local)
  saveActivities(merged)
  return merged
}

function shareActivity(activity) {
  return plazaApi.pushActivity(activity).then((data) => !!data)
}

function getJoinedMap() {
  return wx.getStorageSync(JOINED_KEY) || {}
}

function saveJoinedMap(map) {
  wx.setStorageSync(JOINED_KEY, map)
}

function getDefaultPreference() {
  const today = formatDate(new Date())
  return {
    scheduleDate: today,
    scheduleTimeValue: '15:00',
    scheduleSport: 'all',
    scheduleCampus: 'all',
    scheduleExperience: 'all',
    scheduleGender: 'all',
    scheduleGroupSize: 'all',
    scheduleGoal: 'all',
    preferenceNote: '',
    advancedFilterActive: false,
  }
}

function savePreference(preference) {
  wx.setStorageSync(PREFERENCE_KEY, preference)
}

function loadPreference() {
  return wx.getStorageSync(PREFERENCE_KEY) || getDefaultPreference()
}

function buildPreferenceSummary(preference) {
  const parts = []

  if (preference.scheduleDate) {
    parts.push(formatDisplayDate(preference.scheduleDate))
  }

  if (preference.scheduleTimeValue) {
    parts.push(preference.scheduleTimeValue)
  }

  if (preference.scheduleSport !== 'all') {
    parts.push(getOptionName(SPORT_OPTIONS, preference.scheduleSport))
  }

  if (preference.scheduleCampus !== 'all') {
    parts.push(CAMPUS_MAP[preference.scheduleCampus] || preference.scheduleCampus)
  }

  if (preference.scheduleExperience !== 'all') {
    parts.push(getOptionName(EXPERIENCE_OPTIONS, preference.scheduleExperience))
  }

  if (preference.scheduleGender !== 'all') {
    parts.push(getOptionName(GENDER_OPTIONS, preference.scheduleGender))
  }

  if (preference.scheduleGroupSize !== 'all') {
    parts.push(getOptionName(GROUP_SIZE_OPTIONS, preference.scheduleGroupSize))
  }

  if (preference.scheduleGoal !== 'all') {
    parts.push(getOptionName(GOAL_OPTIONS, preference.scheduleGoal))
  }

  return parts.join(' · ')
}

function countActiveFilters(preference) {
  let count = 0
  if (preference.scheduleSport !== 'all') count += 1
  if (preference.scheduleCampus !== 'all') count += 1
  if (preference.scheduleExperience !== 'all') count += 1
  if (preference.scheduleGender !== 'all') count += 1
  if (preference.scheduleGroupSize !== 'all') count += 1
  if (preference.scheduleGoal !== 'all') count += 1
  if (preference.preferenceNote) count += 1
  return count
}

function searchActivities(list, keyword) {
  const query = (keyword || '').trim().toLowerCase()
  if (!query) return list

  return list.filter((item) => {
    const memberNames = (item.members || []).map((m) => m.nickname || '').join(' ')
    const haystack = [
      item.title,
      item.sportName,
      item.campusName,
      item.location,
      item.goalName,
      item.experienceName,
      item.genderReqName,
      item.hostName,
      memberNames,
      (item.tags || []).join(' '),
      item.note,
    ]
      .join(' ')
      .toLowerCase()

    return haystack.includes(query)
  })
}

function appendOnlineHint(desc, onlineCount) {
  const count = Number(onlineCount)
  if (!count || count < 1) return desc
  return `${desc}。现在约有 ${count} 位同学在线`
}

function resolvePlazaEmptyState(options = {}) {
  const keyword = (options.keyword || '').trim()
  const advancedFilterActive = !!options.advancedFilterActive
  const plazaCampus = options.plazaCampus || 'all'
  const plazaSport = options.plazaSport || 'all'
  const plazaSort = options.plazaSort || 'recommend'
  const onlineCount = options.onlineCount || 0

  if (keyword) {
    return {
      reason: 'search',
      mark: '搜',
      title: `没有找到「${keyword}」相关的局`,
      desc: appendOnlineHint('换个关键词试试，或者清掉搜索再逛逛', onlineCount),
      primaryAction: 'clearSearch',
      primaryText: '清空搜索',
      secondaryAction: 'openFilter',
      secondaryText: '改改筛选',
    }
  }

  if (advancedFilterActive) {
    return {
      reason: 'filter',
      mark: '筛',
      title: '当前筛选太窄了',
      desc: appendOnlineHint('取消精准筛选，或改改条件再找一轮', onlineCount),
      primaryAction: 'clearFilter',
      primaryText: '取消精准筛选',
      secondaryAction: 'openFilter',
      secondaryText: '改改筛选',
    }
  }

  if (plazaCampus !== 'all' || plazaSport !== 'all' || plazaSort === 'today') {
    return {
      reason: 'chip',
      mark: '空',
      title: '这个条件下暂时没有局',
      desc: appendOnlineHint('重置校区、项目或「只看今天」后再看看', onlineCount),
      primaryAction: 'resetChips',
      primaryText: '重置快捷条件',
      secondaryAction: 'create',
      secondaryText: '我来组一局',
    }
  }

  return {
    reason: 'default',
    mark: '约',
    title: '这会儿还没有合适的局',
    desc: appendOnlineHint('自己发一个等人来 +1，或者去马上约找现在有空的人', onlineCount),
    primaryAction: 'create',
    primaryText: '我来组一局',
    secondaryAction: 'goInstant',
    secondaryText: '去马上约',
  }
}

function sortActivities(list, sortKey) {
  const today = formatDate(new Date())
  const sorted = list.slice()

  if (sortKey === 'latest') {
    sorted.sort((a, b) => b.createdAt - a.createdAt)
    return sorted
  }

  if (sortKey === 'almost_full') {
    sorted.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1
      if (a.isAlmostFull !== b.isAlmostFull) return a.isAlmostFull ? -1 : 1
      return a.spotsLeft - b.spotsLeft
    })
    return sorted
  }

  if (sortKey === 'today') {
    return sorted
      .filter((item) => item.eventDate === today)
      .sort((a, b) => {
        if (a.hot !== b.hot) return a.hot ? -1 : 1
        return (a.eventTime || '').localeCompare(b.eventTime || '')
      })
  }

  sorted.sort((a, b) => {
    if (a.hot !== b.hot) return a.hot ? -1 : 1
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1
    if (a.isAlmostFull !== b.isAlmostFull) return a.isAlmostFull ? -1 : 1
    return b.createdAt - a.createdAt
  })

  return sorted
}

function getActivitySortKey(activity) {
  return `${activity.eventDate || ''} ${activity.eventTime || '00:00'}`
}

function getMyActivities(userId) {
  if (!userId) return []

  const joinedMap = getJoinedMap()
  const joinedIds = Object.keys(joinedMap).filter((id) => joinedMap[id] === userId)

  const list = loadActivities()
    .filter((item) => joinedIds.includes(item.id) || item.members.some((m) => m.id === userId))
    .map((item) => {
      const normalized = normalizeActivity(item)
      const isHost = (normalized.members || []).some((m) => m.id === userId && m.isHost)
      const statusTone = normalized.status === 'ended' ? 'ended' : normalized.status === 'full' ? 'full' : 'open'
      const statusLabel =
        statusTone === 'ended' ? '已结束' : statusTone === 'full' ? '已满员' : '组局中'

      return Object.assign({}, normalized, {
        joined: true,
        joinLabel: '已加入',
        canJoin: false,
        isHost,
        roleLabel: isHost ? '我发起的' : '已加入',
        statusTone,
        statusLabel,
        canLeave: !isHost && statusTone !== 'ended',
      })
    })

  list.sort((a, b) => {
    const aEnded = a.statusTone === 'ended'
    const bEnded = b.statusTone === 'ended'
    if (aEnded !== bEnded) return aEnded ? 1 : -1

    const timeCompare = getActivitySortKey(a).localeCompare(getActivitySortKey(b))
    if (!aEnded && timeCompare !== 0) return timeCompare
    if (aEnded && timeCompare !== 0) return -timeCompare

    if (a.isHost !== b.isHost) return a.isHost ? -1 : 1
    return b.createdAt - a.createdAt
  })

  return list
}

function getPlazaBanners(limit = 3) {
  return loadActivities()
    .filter((item) => item.status === 'open' && item.hot)
    .slice(0, limit)
    .map((item) => ({
      id: item.id,
      title: item.title,
      desc: `${item.campusName} · 差 ${item.spotsLeft} 人`,
      sportName: item.sportName,
      timeLabel: item.timeLabel,
    }))
}

function getPlazaFeed(options = {}) {
  const {
    campus = 'all',
    sport = 'all',
    sort = 'recommend',
    keyword = '',
    userId = '',
    useAdvancedFilter = false,
    preference = null,
  } = options

  let filters = {
    campus,
    sport,
    userId,
  }

  if (useAdvancedFilter && preference) {
    filters = Object.assign({}, filters, {
      sport: preference.scheduleSport !== 'all' ? preference.scheduleSport : sport,
      campus: preference.scheduleCampus !== 'all' ? preference.scheduleCampus : campus,
      eventDate: preference.scheduleDate || '',
      experience: preference.scheduleExperience || 'all',
      gender: preference.scheduleGender || 'all',
      groupSize: preference.scheduleGroupSize || 'all',
      goal: preference.scheduleGoal || 'all',
      userId,
    })
  }

  let activities = getActivities(filters)

  if (sort === 'today') {
    const today = formatDate(new Date())
    activities = activities.filter((item) => item.eventDate === today)
  }

  activities = searchActivities(activities, keyword)
  activities = sortActivities(activities, sort)

  const openList = activities.filter((item) => item.status === 'open')
  const myActivities = getMyActivities(userId)
  const hostCount = myActivities.filter((item) => item.isHost).length

  return {
    banners: getPlazaBanners(),
    stats: {
      openCount: openList.length,
      hotCount: openList.filter((item) => item.hot).length,
      totalMembers: openList.reduce((sum, item) => sum + item.memberCount, 0),
      myCount: myActivities.length,
      hostCount,
      myBadgeText:
        myActivities.length > 99 ? '99+' : myActivities.length > 0 ? String(myActivities.length) : '',
    },
    activities,
    myActivities,
  }
}

function getActivities(filters = {}) {
  const {
    sport = 'all',
    campus = 'all',
    timeSlot = 'all',
    eventDate = '',
    experience = 'all',
    gender = 'all',
    groupSize = 'all',
    goal = 'all',
    userId = '',
  } = filters

  let list = loadActivities()

  if (sport !== 'all') {
    list = list.filter((item) => item.sport === sport)
  }

  if (campus !== 'all') {
    list = list.filter((item) => item.campus === campus)
  }

  if (eventDate) {
    list = list.filter((item) => item.eventDate === eventDate)
  } else if (timeSlot !== 'all') {
    list = list.filter((item) => item.timeSlot === timeSlot)
  }

  if (experience !== 'all') {
    list = list.filter((item) => matchesExperience(item.experience, experience))
  }

  if (gender !== 'all') {
    list = list.filter((item) => matchesGender(item.genderReq, gender))
  }

  if (groupSize !== 'all') {
    list = list.filter((item) => matchesGroupSize(item.maxMembers, groupSize))
  }

  if (goal !== 'all') {
    list = list.filter((item) => item.goal === goal)
  }

  list = list.map((item) => withMembership(item, userId))

  list.sort((a, b) => {
    if (a.hot !== b.hot) return a.hot ? -1 : 1
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1
    return b.createdAt - a.createdAt
  })

  return list
}

function withMembership(activity, userId = '') {
  const normalized = activity.memberCount != null ? activity : normalizeActivity(activity)
  const joinedMap = getJoinedMap()
  const joinedByMap = !!(userId && joinedMap[normalized.id] === userId)
  const isMember = joinedByMap || (normalized.members || []).some((m) => m.id === userId)

  return Object.assign({}, normalized, {
    joined: isMember,
    joinLabel: isMember ? '已加入' : normalized.status === 'full' ? '已满员' : '+1 加入',
    canJoin: !isMember && normalized.status === 'open',
  })
}

function getActivityById(activityId, userId = '') {
  const list = loadActivities()
  const activity = list.find((item) => item.id === activityId)
  if (!activity) return null
  return withMembership(normalizeActivity(activity), userId)
}

function getBoardStats(filters = {}) {
  const list = getActivities(filters)
  const openList = list.filter((item) => item.status === 'open')
  const hotList = openList.filter((item) => item.hot)

  return {
    total: list.length,
    openCount: openList.length,
    hotCount: hotList.length,
    totalMembers: openList.reduce((sum, item) => sum + item.memberCount, 0),
  }
}

function joinActivity(activityId, userInfo) {
  const activities = loadActivities()
  const index = activities.findIndex((item) => item.id === activityId)

  if (index < 0) {
    return { ok: false, message: '组局不存在或已结束' }
  }

  const activity = activities[index]

  if (activity.members.some((m) => m.id === userInfo.id)) {
    return {
      ok: true,
      message: '你已经在局里了',
      activity: withMembership(normalizeActivity(activity), userInfo.id),
    }
  }

  if (activity.members.length >= activity.maxMembers) {
    return { ok: false, message: '这局已经满员了' }
  }

  activity.members.push({
    id: userInfo.id,
    nickname: userInfo.nickname,
    avatarText: userInfo.avatarText || (userInfo.nickname || '同').slice(0, 1),
    isHost: false,
  })

  const normalized = normalizeActivity(activity)
  activities[index] = normalized
  saveActivities(activities)

  const joinedMap = getJoinedMap()
  joinedMap[activityId] = userInfo.id
  saveJoinedMap(joinedMap)

  return {
    ok: true,
    message: '加入成功，已进组局群聊',
    activity: withMembership(normalized, userInfo.id),
    sharePromise: shareActivity(normalized),
  }
}

function leaveActivity(activityId, userId) {
  const activities = loadActivities()
  const index = activities.findIndex((item) => item.id === activityId)

  if (index < 0) {
    return { ok: false, message: '组局不存在' }
  }

  const activity = activities[index]
  const memberIndex = activity.members.findIndex((m) => m.id === userId)

  if (memberIndex < 0) {
    return { ok: false, message: '你还没有加入这局' }
  }

  if (activity.members[memberIndex].isHost) {
    return { ok: false, message: '发起人暂不支持退出，可联系管理员' }
  }

  activity.members.splice(memberIndex, 1)
  const normalized = normalizeActivity(activity)
  activities[index] = normalized
  saveActivities(activities)

  const joinedMap = getJoinedMap()
  if (joinedMap[activityId] === userId) {
    delete joinedMap[activityId]
    saveJoinedMap(joinedMap)
  }

  return {
    ok: true,
    message: '已退出组局',
    activity: withMembership(normalized, userId),
    sharePromise: shareActivity(normalized),
  }
}

function validateCreatePayload(payload = {}) {
  const title = (payload.title || '').trim()
  const location = (payload.location || '').trim()
  const eventDate = (payload.eventDate || '').trim()
  const eventTime = (payload.eventTime || '').trim()
  const note = (payload.note || '').trim()
  const tags = Array.isArray(payload.tags) ? payload.tags : []
  const maxMembers = Number(payload.maxMembers)

  if (!title) {
    return { ok: false, field: 'title', message: '请填写组局标题' }
  }
  if (title.length < 2 || title.length > 40) {
    return { ok: false, field: 'title', message: '标题需为 2-40 个字' }
  }

  if (!location) {
    return { ok: false, field: 'location', message: '请填写见面地点' }
  }
  if (location.length < 2 || location.length > 40) {
    return { ok: false, field: 'location', message: '地点需为 2-40 个字' }
  }

  if (!eventDate) {
    return { ok: false, field: 'eventDate', message: '请选择活动日期' }
  }

  const today = formatDate(new Date())
  if (eventDate < today) {
    return { ok: false, message: '活动日期不能早于今天' }
  }

  if (!eventTime) {
    return { ok: false, message: '请选择活动时间' }
  }

  const sportOption = SPORT_OPTIONS.find((item) => item.key === payload.sport && item.key !== 'all')
  if (!sportOption) {
    return { ok: false, message: '请选择运动项目' }
  }

  if (!payload.campus || !CAMPUS_MAP[payload.campus]) {
    return { ok: false, message: '请选择校区' }
  }

  if (!Number.isInteger(maxMembers) || maxMembers < 2 || maxMembers > 20) {
    return { ok: false, message: '人数上限需为 2-20 人' }
  }

  if (note.length > 120) {
    return { ok: false, message: '补充说明最多 120 字' }
  }

  if (tags.length > 3) {
    return { ok: false, message: '最多 3 个标签' }
  }

  for (let i = 0; i < tags.length; i += 1) {
    const tag = String(tags[i] || '').trim()
    if (!tag) {
      return { ok: false, message: '标签不能为空' }
    }
    if (tag.length > 12) {
      return { ok: false, message: '单个标签最多 12 字' }
    }
  }

  return { ok: true, message: '' }
}

function createActivity(payload, userInfo) {
  if (!userInfo || !userInfo.id) {
    return { ok: false, message: '请先登录后再发起组局' }
  }

  const validation = validateCreatePayload(payload)
  if (!validation.ok) {
    return validation
  }

  const activities = loadActivities()
  const id = `act_${Date.now()}`
  const title = payload.title.trim()
  const location = payload.location.trim()
  const note = (payload.note || '').trim()
  const tags = (payload.tags || []).map((tag) => String(tag).trim()).filter(Boolean)
  const campusName = CAMPUS_MAP[payload.campus] || payload.campus
  const sportOption = SPORT_OPTIONS.find((item) => item.key === payload.sport)
  const eventDate = payload.eventDate
  const eventTime = payload.eventTime
  const dateLabel = formatDisplayDate(eventDate)
  const timeSlot = payload.timeSlot || getRelativeSlot(eventDate)

  const activity = normalizeActivity({
    id,
    title,
    sport: payload.sport,
    sportName: sportOption ? sportOption.name : payload.sport,
    goal: payload.goal || 'casual',
    goalName: payload.goalName || '随便动动',
    campus: payload.campus,
    campusName,
    location,
    timeSlot,
    eventDate,
    eventTime,
    timeLabel: payload.timeLabel || `${dateLabel} ${eventTime}`,
    dateLabel,
    experience: payload.experience || 'all',
    experienceName: payload.experienceName || getOptionName(EXPERIENCE_OPTIONS, payload.experience),
    genderReq: payload.genderReq || 'all',
    genderReqName: payload.genderReqName || getOptionName(GENDER_OPTIONS, payload.genderReq),
    maxMembers: Number(payload.maxMembers) || 4,
    members: [
      {
        id: userInfo.id,
        nickname: userInfo.nickname,
        avatarText: userInfo.avatarText || (userInfo.nickname || '同').slice(0, 1),
        isHost: true,
      },
    ],
    tags,
    note,
    hot: false,
    status: 'open',
    roomId: `room_${id}`,
    createdAt: Date.now(),
  })

  activities.unshift(activity)
  saveActivities(activities)

  const joinedMap = getJoinedMap()
  joinedMap[id] = userInfo.id
  saveJoinedMap(joinedMap)

  return {
    ok: true,
    message: '组局发布成功',
    activity: withMembership(activity, userInfo.id),
    sharePromise: shareActivity(activity),
  }
}

function buildRoomContext(activity, userInfo, previousContext) {
  const normalized = activity.memberCount != null ? activity : normalizeActivity(activity)
  const host = (normalized.members || []).find((m) => m.isHost) || (normalized.members || [])[0]
  const sameRoom =
    previousContext &&
    previousContext.roomId === normalized.roomId &&
    Array.isArray(previousContext.messages) &&
    previousContext.messages.length > 0

  const messages = sameRoom
    ? previousContext.messages
    : [
        {
          id: 1,
          role: 'system',
          content: `欢迎加入「${normalized.title}」，当前 ${normalized.memberCount}/${normalized.maxMembers} 人。可以在群里约具体见面细节。`,
        },
      ]

  return {
    roomId: normalized.roomId,
    activityId: normalized.id,
    activityTitle: normalized.title,
    isGroup: true,
    matchedUser: host
      ? {
          id: host.id,
          nickname: host.nickname,
          avatarText: host.avatarText,
          tags: normalized.tags || [],
        }
      : null,
    groupMembers: normalized.members || [],
    memberCount: normalized.memberCount,
    maxMembers: normalized.maxMembers,
    matchKind: 'schedule',
    goal: normalized.goalName,
    time: normalized.timeLabel,
    campus: normalized.campusName,
    location: normalized.location,
    myContact: (previousContext && sameRoom && previousContext.myContact) || '',
    partnerContact: (previousContext && sameRoom && previousContext.partnerContact) || '',
    currentUserId: (userInfo && userInfo.id) || '',
    messages,
  }
}

module.exports = {
  SPORT_OPTIONS,
  EXPERIENCE_OPTIONS,
  GENDER_OPTIONS,
  GROUP_SIZE_OPTIONS,
  GOAL_OPTIONS,
  SORT_OPTIONS,
  QUICK_ENTRIES,
  CAMPUS_MAP,
  TIME_MAP,
  getDefaultPreference,
  savePreference,
  loadPreference,
  buildPreferenceSummary,
  countActiveFilters,
  searchActivities,
  resolvePlazaEmptyState,
  formatDisplayDate,
  getRelativeSlot,
  getActivities,
  getActivityById,
  getBoardStats,
  getMyActivities,
  getPlazaFeed,
  getDailyTopicPreview,
  saveSharedActivities,
  mergePlazaActivities,
  shareActivity,
  getBootstrapActivities,
  isHealthyActivityList,
  joinActivity,
  leaveActivity,
  validateCreatePayload,
  createActivity,
  withMembership,
  buildRoomContext,
  formatDate,
}
