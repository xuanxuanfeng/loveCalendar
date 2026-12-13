const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const { recordId } = event

  try {
    if (!recordId || typeof recordId !== 'string') {
      return { success: false, error: '记录 ID 无效' }
    }

    // 查询记录是否存在
    const existingRecord = await db.collection('records').doc(recordId).get()

    if (!existingRecord.data) {
      return {
        success: false,
        error: '记录不存在'
      }
    }

    // 检查用户权限：允许自己或情侣关系中的另一方删除
    let hasPermission = existingRecord.data._openid === wxContext.OPENID

    if (!hasPermission) {
      // 检查是否有情侣关系（查询 user1Openid 或 user2Openid 包含当前用户的记录）
      const coupleResult = await db.collection('couples').where({
        $or: [
          { user1Openid: wxContext.OPENID },
          { user2Openid: wxContext.OPENID }
        ],
        isActive: true
      }).get()

      if (coupleResult.data.length > 0) {
        const couple = coupleResult.data[0]
        // 检查记录是否属于情侣关系中的另一方
        if (existingRecord.data._openid === couple.user1Openid || existingRecord.data._openid === couple.user2Openid) {
          hasPermission = true
        }
      }
    }

    if (!hasPermission) {
      return {
        success: false,
        error: '无权删除此记录'
      }
    }

    const record = existingRecord.data
    const images = new Set(record.images || [])
    let offset = 0
    while (true) {
      const versions = await db.collection('recordVersions').where({ recordId }).skip(offset).limit(100).get()
      for (const version of versions.data) {
        for (const url of version.images || []) images.add(url)
      }
      if (versions.data.length < 100) break
      offset += versions.data.length
    }

    // 删除记录
    const deleteResult = await db.collection('records').doc(recordId).remove()
    const removed = deleteResult.stats ? deleteResult.stats.removed : (deleteResult.deleted || deleteResult.removed || 0)
    if (!removed) return { success: true, deleted: false }
    await db.collection('recordVersions').where({ recordId }).remove()
    await db.collection('recordComments').where({ recordId }).remove()

    // 如果记录包含图片，删除相关图片（逐批容错并检查逐文件结果）
    const failedImages = []
    if (images.size > 0) {
      // 已在上方验证记录归属，直接清理，避免删除记录后 deleteImages 无法验证归属。
      const fileList = [...images].filter(url => typeof url === 'string' && url.startsWith('cloud://'))
      for (let i = 0; i < fileList.length; i += 50) {
        const batch = fileList.slice(i, i + 50)
        try {
          const deleteFileResult = await cloud.deleteFile({ fileList: batch })
          const resultList = (deleteFileResult && Array.isArray(deleteFileResult.fileList)) ? deleteFileResult.fileList : []
          for (const item of resultList) {
            if (item && item.status !== 0) {
              failedImages.push({ fileID: item.fileID, status: item.status, errMsg: item.errMsg })
            }
          }
        } catch (imageDeleteError) {
          console.error('删除图片批次失败:', imageDeleteError)
          for (const fileID of batch) {
            failedImages.push({ fileID, errMsg: imageDeleteError.message || '删除失败' })
          }
        }
      }
      if (failedImages.length > 0) {
        console.error('部分图片删除失败:', failedImages)
      }
    }

    const response = {
      success: true,
      deleted: removed > 0
    }
    if (failedImages.length > 0) {
      response.failedImages = failedImages
    }
    return response
  } catch (error) {
    return {
      success: false,
      error: error.message
    }
  }
}
