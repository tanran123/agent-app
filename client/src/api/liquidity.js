import request from './request'

const params = (jurisdiction, version) => {
  const query = {}
  if (jurisdiction) query.jurisdiction = jurisdiction
  if (version) query.version = version
  return query
}

export const fetchLiquidityVersions = (jurisdiction = '') =>
  request.get('/liquidity/versions', { params: jurisdiction ? { jurisdiction } : {} })

export const fetchLiquidityMeta = (jurisdiction, version) =>
  request.get('/liquidity/meta', { params: params(jurisdiction, version) })

export const fetchLiquidityProducts = (jurisdiction, version) =>
  request.get('/liquidity/products', { params: params(jurisdiction, version) })

export const fetchLiquidityProduct = (code, jurisdiction, version) =>
  request.get('/liquidity/products/' + encodeURIComponent(code), { params: params(jurisdiction, version) })

export const createLiquidityProduct = (body) => request.post('/liquidity/products', body)

export const saveLiquidityProduct = (code, body) =>
  request.put('/liquidity/products/' + encodeURIComponent(code), body)

export const copyLiquidityProduct = (code, body) =>
  request.post('/liquidity/products/' + encodeURIComponent(code) + '/copy', body)

export const deleteLiquidityProduct = (code, jurisdiction, version) =>
  request.delete('/liquidity/products/' + encodeURIComponent(code), { params: params(jurisdiction, version) })

export const createLiquidityField = (code, body) =>
  request.post('/liquidity/products/' + encodeURIComponent(code) + '/fields', body)

export const saveLiquidityField = (code, fieldCode, body) =>
  request.put('/liquidity/products/' + encodeURIComponent(code) + '/fields/' + encodeURIComponent(fieldCode), body)

export const deleteLiquidityField = (code, fieldCode, jurisdiction, version) =>
  request.delete('/liquidity/products/' + encodeURIComponent(code) + '/fields/' + encodeURIComponent(fieldCode), {
    params: params(jurisdiction, version)
  })

export const fetchLiquidityRules = (jurisdiction, version) =>
  request.get('/liquidity/rules', { params: params(jurisdiction, version) })

export const fetchLiquidityParams = (jurisdiction, version) =>
  request.get('/liquidity/params', { params: params(jurisdiction, version) })

export const fetchLiquidityDictionaries = (jurisdiction, version, productCode = '') =>
  request.get('/liquidity/dictionaries', {
    params: { ...params(jurisdiction, version), ...(productCode ? { product_code: productCode } : {}) }
  })

export const saveLiquidityGroup = (code, groupCode, body) =>
  groupCode
    ? request.put('/liquidity/products/' + encodeURIComponent(code) + '/groups/' + encodeURIComponent(groupCode), body)
    : request.post('/liquidity/products/' + encodeURIComponent(code) + '/groups', body)

export const deleteLiquidityGroup = (code, groupCode, jurisdiction, version) =>
  request.delete('/liquidity/products/' + encodeURIComponent(code) + '/groups/' + encodeURIComponent(groupCode), {
    params: params(jurisdiction, version)
  })

export const validateLiquidityGroups = (code, jurisdiction, version) =>
  request.post('/liquidity/products/' + encodeURIComponent(code) + '/groups/validate', params(jurisdiction, version))

export const saveLiquidityFieldGroup = (code, groupCode, body) =>
  groupCode
    ? request.put('/liquidity/products/' + encodeURIComponent(code) + '/field-groups/' + encodeURIComponent(groupCode), body)
    : request.post('/liquidity/products/' + encodeURIComponent(code) + '/field-groups', body)

export const deleteLiquidityFieldGroup = (code, groupCode, jurisdiction, version) =>
  request.delete('/liquidity/products/' + encodeURIComponent(code) + '/field-groups/' + encodeURIComponent(groupCode), {
    params: params(jurisdiction, version)
  })

export const fetchLiquidityDataStandards = (jurisdiction, version) =>
  request.get('/liquidity/data-standards', { params: params(jurisdiction, version) })

export const saveLiquidityDataStandard = (body) =>
  body.originalCode
    ? request.put('/liquidity/data-standards/' + encodeURIComponent(body.originalCode), body)
    : request.post('/liquidity/data-standards', body)

export const deleteLiquidityDataStandard = (standardCode, jurisdiction, version) =>
  request.delete('/liquidity/data-standards/' + encodeURIComponent(standardCode), {
    params: params(jurisdiction, version)
  })

export const saveLiquidityDictionary = (body) =>
  body.originalCode
    ? request.put('/liquidity/dictionaries/' + encodeURIComponent(body.originalCode), body)
    : request.post('/liquidity/dictionaries', body)

export const deleteLiquidityDictionary = (dictCode, jurisdiction, version) =>
  request.delete('/liquidity/dictionaries/' + encodeURIComponent(dictCode), { params: params(jurisdiction, version) })

export const saveLiquidityDictionaryItem = (dictCode, itemCode, body) =>
  itemCode
    ? request.put('/liquidity/dictionaries/' + encodeURIComponent(dictCode) + '/items/' + encodeURIComponent(itemCode), body)
    : request.post('/liquidity/dictionaries/' + encodeURIComponent(dictCode) + '/items', body)

export const deleteLiquidityDictionaryItem = (dictCode, itemCode, jurisdiction, version, productCode = '') =>
  request.delete('/liquidity/dictionaries/' + encodeURIComponent(dictCode) + '/items/' + encodeURIComponent(itemCode), {
    params: { ...params(jurisdiction, version), ...(productCode ? { product_code: productCode } : {}) }
  })

export const saveLiquidityRuleScope = (code, body) =>
  request.post('/liquidity/products/' + encodeURIComponent(code) + '/rule-scopes', body)

export const deleteLiquidityRuleScope = (code, id, jurisdiction, version) =>
  request.delete('/liquidity/products/' + encodeURIComponent(code) + '/rule-scopes/' + encodeURIComponent(id), {
    params: params(jurisdiction, version)
  })

export const fetchLiquidityRule = (ruleId, jurisdiction, version) =>
  request.get('/liquidity/rules/' + encodeURIComponent(ruleId), { params: params(jurisdiction, version) })

export const fetchLiquidityRuleOptions = (jurisdiction, version) =>
  request.get('/liquidity/rules/options', { params: params(jurisdiction, version) })

export const createLiquidityRule = (body) =>
  request.post('/liquidity/rules', body)

export const setLiquidityRuleStatus = (ruleId, body) =>
  request.post('/liquidity/rules/' + encodeURIComponent(ruleId) + '/status', body)

export const validateLiquidityRule = (ruleId, body, jurisdiction, version) =>
  request.post('/liquidity/rules/' + encodeURIComponent(ruleId) + '/validate', body, {
    params: params(jurisdiction, version)
  })

export const saveLiquidityRule = (ruleId, body) =>
  request.put('/liquidity/rules/' + encodeURIComponent(ruleId), body)

export const trialLiquidityRule = (ruleId, body) =>
  request.post('/liquidity/rules/' + encodeURIComponent(ruleId) + '/trial-run', body)

export const fetchLiquidityRuleRevisions = (ruleId, jurisdiction, version) =>
  request.get('/liquidity/rules/' + encodeURIComponent(ruleId) + '/revisions', {
    params: params(jurisdiction, version)
  })

export const fetchLiquidityRuleDiff = (ruleId, from, to, jurisdiction, version) =>
  request.get('/liquidity/rules/' + encodeURIComponent(ruleId) + '/diff', {
    params: { ...params(jurisdiction, version), from, to }
  })

export const rollbackLiquidityRule = (ruleId, body) =>
  request.post('/liquidity/rules/' + encodeURIComponent(ruleId) + '/rollback', body)
