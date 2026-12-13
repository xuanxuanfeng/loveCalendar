const { createCloudMock, setOpenid, setCollectionData } = require('./helpers/mock-cloud')

function loadGetDishes() {
  jest.resetModules()
  const mockCloud = createCloudMock()
  mockCloud.database().RegExp = jest.fn(opts => ({ __regexp: opts }))
  jest.doMock('wx-server-sdk', () => mockCloud)
  return { main: require('../getDishes/index').main, mockCloud }
}

describe('getDishes', () => {
  test('按 dishId 查询存在的启用菜品返回详情', async () => {
    const { main, mockCloud } = loadGetDishes()
    const dish = { _id: 'dish-1', _openid: 'other-user', name: '红烧肉', isActive: true }
    setCollectionData(mockCloud, 'dishes', dish)

    const res = await main({ dishId: 'dish-1' })
    expect(res).toEqual({ success: true, data: dish })
    expect(mockCloud._collections.dishes._state.docId).toBe('dish-1')
  })

  test.each([false, null, undefined])('按 dishId 查询非本人且 isActive=%s 的菜品返回已下架错误', async (isActiveVal) => {
    const { main, mockCloud } = loadGetDishes()
    setOpenid(mockCloud, 'viewer-openid')
    const dish = { _id: 'dish-2', _openid: 'owner-openid', name: '糖醋排骨' }
    if (isActiveVal !== undefined) dish.isActive = isActiveVal
    setCollectionData(mockCloud, 'dishes', dish)

    const res = await main({ dishId: 'dish-2' })
    expect(res).toEqual({ success: false, error: '菜品已下架' })
  })

  test.each([false, null, undefined])('按 dishId 查询本人且 isActive=%s 的菜品允许查看', async (isActiveVal) => {
    const { main, mockCloud } = loadGetDishes()
    setOpenid(mockCloud, 'owner-openid')
    const dish = { _id: 'dish-2', _openid: 'owner-openid', name: '糖醋排骨' }
    if (isActiveVal !== undefined) dish.isActive = isActiveVal
    setCollectionData(mockCloud, 'dishes', dish)

    const res = await main({ dishId: 'dish-2' })
    expect(res).toEqual({ success: true, data: dish })
  })

  test('按 dishId 查询不存在菜品（null 或文档不存在抛错）返回菜品不存在', async () => {
    const { main, mockCloud } = loadGetDishes()
    setCollectionData(mockCloud, 'dishes', null)
    expect(await main({ dishId: 'missing-1' })).toEqual({ success: false, error: '菜品不存在' })

    mockCloud._collections.dishes.doc('missing-2').get.mockRejectedValueOnce(new Error('document.get:fail document with _id missing-2 does not exist'))
    expect(await main({ dishId: 'missing-2' })).toEqual({ success: false, error: '菜品不存在' })

    mockCloud._collections.dishes.doc('missing-3').get.mockRejectedValueOnce(new Error('document.get:fail -501001 resource system error. Document not found'))
    expect(await main({ dishId: 'missing-3' })).toEqual({ success: false, error: '菜品不存在' })
  })

  test('集合不存在等非文档错误不会误报为菜品不存在', async () => {
    const { main, mockCloud } = loadGetDishes()
    setCollectionData(mockCloud, 'dishes', null)
    mockCloud._collections.dishes.doc('x').get.mockRejectedValueOnce(new Error('collection.get:fail collection does not exist'))

    const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
    const res = await main({ dishId: 'x' })
    spy.mockRestore()

    expect(res.success).toBe(false)
    expect(res.error).toContain('collection does not exist')
  })

  test('dishId 非法时返回参数错误', async () => {
    const { main } = loadGetDishes()
    expect(await main({ dishId: '' })).toEqual({ success: false, error: '菜品 ID 不合法' })
    expect(await main({ dishId: '   ' })).toEqual({ success: false, error: '菜品 ID 不合法' })
    expect(await main({ dishId: 123 })).toEqual({ success: false, error: '菜品 ID 不合法' })
  })

  test('列表查询拒绝非整数分页并对搜索关键词转义正则字符', async () => {
    const { main, mockCloud } = loadGetDishes()
    expect(await main({ page: 1.5 })).toEqual({ success: false, error: '分页参数不合法' })
    expect(await main({ pageSize: '10' })).toEqual({ success: false, error: '分页参数不合法' })

    const dishes = [{ _id: 'd1', name: '番茄(炒)蛋', isActive: true }]
    setCollectionData(mockCloud, 'dishes', dishes)

    const res = await main({ category: '家常菜', keyword: '番茄(炒)+', page: 1, pageSize: 10 })
    expect(res).toEqual({ success: true, data: dishes, total: 1, page: 1, pageSize: 10 })
    expect(mockCloud._collections.dishes._state.whereData.name).toEqual({
      __regexp: { regexp: '番茄\\(炒\\)\\+', options: 'i' }
    })
  })
})
