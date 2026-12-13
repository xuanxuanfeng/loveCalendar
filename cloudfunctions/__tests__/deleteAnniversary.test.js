const { createCloudMock, setOpenid, setCollectionData } = require('./helpers/mock-cloud')

function loadDeleteAnniversary() {
  jest.resetModules()
  const mockCloud = createCloudMock()
  jest.doMock('wx-server-sdk', () => mockCloud)
  return { main: require('../deleteAnniversary/index').main, mockCloud }
}

describe('deleteAnniversary', () => {
  test('兼容微信 SDK stats.removed 返回值并返回 deleted: true', async () => {
    const { main, mockCloud } = loadDeleteAnniversary()
    setOpenid(mockCloud, 'owner-openid')
    setCollectionData(mockCloud, 'anniversaries', { _id: 'a1', _openid: 'owner-openid', name: '恋爱纪念日' })
    mockCloud._collections.anniversaries._state.removeResult = { stats: { removed: 1 } }

    const res = await main({ anniversaryId: 'a1' })
    expect(res).toEqual({ success: true, deleted: true })
  })

  test('stats.removed 为 0 时返回 deleted: false', async () => {
    const { main, mockCloud } = loadDeleteAnniversary()
    setOpenid(mockCloud, 'owner-openid')
    setCollectionData(mockCloud, 'anniversaries', { _id: 'a1', _openid: 'owner-openid', name: '恋爱纪念日' })
    mockCloud._collections.anniversaries._state.removeResult = { stats: { removed: 0 } }

    const res = await main({ anniversaryId: 'a1' })
    expect(res).toEqual({ success: true, deleted: false })
  })

  test('非本人且非情侣拒绝删除', async () => {
    const { main, mockCloud } = loadDeleteAnniversary()
    setOpenid(mockCloud, 'stranger')
    setCollectionData(mockCloud, 'anniversaries', { _id: 'a1', _openid: 'owner-openid', name: '恋爱纪念日' })
    setCollectionData(mockCloud, 'couples', [])

    const res = await main({ anniversaryId: 'a1' })
    expect(res).toEqual({ success: false, error: '无权删除此纪念日' })
  })
})
