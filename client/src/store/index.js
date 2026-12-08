import { createStore } from 'vuex'
import { fetchBootstrap } from '@/api/bootstrap'
import { allowedOrgIds } from '@/utils/auth'

function versionsFor(state) {
  return state.versions.filter((item) => item.jurisdiction === state.jurisdiction)
}

function allowedOrgSet() {
  const list = allowedOrgIds()
  return list.includes('*') ? null : new Set(list)
}

/** 当前机构必须在账号授权范围内；越权时自动落到第一个授权机构。 */
function alignOrg(state) {
  const allowed = allowedOrgSet()
  const current = state.orgs.find((item) => item.id === state.orgId)
  if (allowed) {
    if (current && allowed.has(current.id)) return
    const next = state.orgs.find((item) => item.jurisdiction === state.jurisdiction && allowed.has(item.id))
      || state.orgs.find((item) => allowed.has(item.id))
    if (next) {
      state.orgId = next.id
      state.jurisdiction = next.jurisdiction
      return
    }
    state.orgId = ''
    return
  }
  const list = state.orgs.filter((item) => item.jurisdiction === state.jurisdiction)
  if (!list.length || list.some((item) => item.id === state.orgId)) return
  state.orgId = list[0].id
}

const store = createStore({
  state() {
    return {
      ready: false,
      error: '',
      customers: [],
      jurisdictions: [],
      versions: [],
      orgs: [],
      customerId: 'c-city',
      orgId: 'hk-branch',
      jurisdiction: 'HK',
      versionId: 'rv-hk-2026-1',
      baseDate: '2026-09-30',
      versionContextHidden: false,
    }
  },
  getters: {
    versionsForJurisdiction(state) {
      return versionsFor(state)
    },
    currentVersion(state) {
      return state.versions.find((item) => item.id === state.versionId) || versionsFor(state)[0] || null
    },
  },
  mutations: {
    setBootstrap(state, data) {
      state.customers = data.customers || []
      state.jurisdictions = data.jurisdictions || []
      state.versions = data.versions || []
      state.orgs = data.orgs || []
      alignOrg(state)
      const list = versionsFor(state)
      if (!list.some((item) => item.id === state.versionId)) {
        const next = list.find((item) => item.status === 'published') || list[0]
        if (next) state.versionId = next.id
      }
      state.ready = true
      state.error = ''
    },
    setError(state, message) {
      state.error = message || ''
    },
    setVersionContextHidden(state, hidden) {
      state.versionContextHidden = !!hidden
    },
    setJurisdiction(state, code) {
      const allowed = allowedOrgSet()
      if (allowed && !state.orgs.some((item) => item.jurisdiction === code && allowed.has(item.id))) return
      state.jurisdiction = code
      alignOrg(state)
      const list = versionsFor(state)
      const next = list.find((item) => item.status === 'published') || list[0]
      if (next) state.versionId = next.id
    },
    setOrg(state, id) {
      const org = state.orgs.find((item) => item.id === id)
      if (!org) return
      const allowed = allowedOrgSet()
      if (allowed && !allowed.has(org.id)) return
      state.orgId = id
      state.jurisdiction = org.jurisdiction
      const list = versionsFor(state)
      const next = list.find((item) => item.status === 'published') || list[0]
      if (next) state.versionId = next.id
    },
  },
  actions: {
    async loadBootstrap({ commit }) {
      try {
        const data = await fetchBootstrap()
        commit('setBootstrap', data)
      } catch (err) {
        commit('setError', err.message || '接口没有连上')
      }
    },
  },
})

export default store
