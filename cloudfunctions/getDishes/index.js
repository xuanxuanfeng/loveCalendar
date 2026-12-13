const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

const CATEGORIES = ['家常菜', '硬菜', '汤', '主食', '小吃', '饮品']

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const { dishId, category, keyword, onlyMine, page = 1, pageSize = 20 } = event || {}

  if (dishId !== undefined) {
    if (typeof dishId !== 'string' || !dishId.trim()) {
      return { success: false, error: '菜品 ID 不合法' }
    }
    try {
      const res = await db.collection('dishes').doc(dishId.trim()).get()
      if (!res || !res.data) {
        return { success: false, error: '菜品不存在' }
      }
      if (res.data.isActive !== true && res.data._openid !== wxContext.OPENID) {
        return { success: false, error: '菜品已下架' }
      }
      return { success: true, data: res.data }
    } catch (error) {
      const msg = (error && error.message) || ''
      if (/document\.get:fail.*(not exist|document not found)|cannot find document|文档不存在|记录不存在/i.test(msg)) {
        return { success: false, error: '菜品不存在' }
      }
      console.error('查询菜品详情失败:', error)
      return { success: false, error: msg || '查询菜品失败' }
    }
  }

  if (category && !CATEGORIES.includes(category)) {
    return { success: false, error: '分类不合法' }
  }
  if (!Number.isInteger(page) || !Number.isInteger(pageSize) || page < 1 || pageSize < 1 || pageSize > 50) {
    return { success: false, error: '分页参数不合法' }
  }

  try {
    const conditions = { isActive: true }

    if (category) {
      conditions.category = category
    }
    if (onlyMine) {
      conditions._openid = wxContext.OPENID
    }
    if (keyword && typeof keyword === 'string' && keyword.trim()) {
      const escaped = keyword.trim().slice(0, 50).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      conditions.name = db.RegExp({ regexp: escaped, options: 'i' })
    }

    const countResult = await db.collection('dishes').where(conditions).count()
    const total = countResult.total

    const result = await db.collection('dishes')
      .where(conditions)
      .orderBy('likeCount', 'desc')
      .orderBy('createdAt', 'desc')
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .get()

    return { success: true, data: result.data, total, page, pageSize }
  } catch (error) {
    return { success: false, error: error.message }
  }
}
