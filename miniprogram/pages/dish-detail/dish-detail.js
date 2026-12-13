const { callCloud } = require('../../utils/cloud')

const DIFFICULTY_MAP = {
  easy: '简单',
  medium: '中等',
  hard: '困难'
}

Page({
  data: {
    dishId: '',
    dish: null,
    loading: true,
    loadError: '',
    isOwner: false,
    difficultyLabel: ''
  },

  onLoad(options) {
    if (options.id) {
      this.setData({ dishId: options.id })
      this.loadDish(options.id)
    } else {
      this.setData({ loading: false, loadError: '缺少菜品 ID' })
    }
  },

  async loadDish(id) {
    this.setData({ loading: true, loadError: '' })
    try {
      const app = getApp()
      const openid = app.globalData.openid || await app.waitForUser()
      const dishRes = await callCloud('getDishes', { dishId: id })
      if (dishRes && dishRes.success && dishRes.data && !Array.isArray(dishRes.data) && dishRes.data._id === id) {
        const dish = dishRes.data
        this.setData({
          dish,
          loading: false,
          loadError: '',
          isOwner: dish._openid === openid,
          difficultyLabel: DIFFICULTY_MAP[dish.difficulty] || '简单'
        })
      } else {
        const msg = (dishRes && dishRes.error) || '加载失败'
        this.setData({ loading: false, loadError: msg })
        wx.showToast({ title: msg, icon: 'none' })
      }
    } catch (err) {
      console.error('加载菜品详情失败:', err)
      this.setData({ loading: false, loadError: '加载失败，请检查网络后重试' })
    }
  },

  retryLoad() {
    if (this.data.dishId) {
      this.loadDish(this.data.dishId)
    }
  },

  editDish() {
    wx.navigateTo({ url: `/pages/add-dish/add-dish?id=${this.data.dish._id}` })
  },

  async deleteDish() {
    const that = this
    wx.showModal({
      title: '确认下架',
      content: `确定要下架"${this.data.dish.name}"吗？`,
      async success(res) {
        if (res.confirm) {
          try {
            const result = await callCloud('deleteDish', { dishId: that.data.dish._id })
            if (result.success) {
              wx.showToast({ title: '已下架', icon: 'success' })
              setTimeout(() => wx.navigateBack(), 1000)
            } else {
              wx.showToast({ title: result.error || '操作失败', icon: 'none' })
            }
          } catch (err) {
            wx.showToast({ title: '操作失败', icon: 'none' })
          }
        }
      }
    })
  }
})
