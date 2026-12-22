import * as libraryService from "../service/LibraryService.js";

export function registerLibrary(router) {
  router.get("/credit/projects/:id/standard-fields", async (ctx) => { ctx.body = await libraryService.listStandardFields(ctx.params.id); });
  router.post("/credit/projects/:id/standard-fields", async (ctx) => {
    ctx.status = 201;
    ctx.body = await libraryService.createStandardField(ctx.params.id, ctx.request.body || {});
  });
  router.put("/credit/projects/:id/standard-fields/:key", async (ctx) => { ctx.body = await libraryService.saveStandardField(ctx.params.id, ctx.params.key, ctx.request.body || {}); });
  router.post("/credit/projects/:id/standard-fields/:key/toggle", async (ctx) => { ctx.body = await libraryService.toggleStandardField(ctx.params.id, ctx.params.key); });
  router.post("/credit/projects/:id/standard-fields/:key/copy", async (ctx) => { ctx.body = await libraryService.copyStandardField(ctx.params.id, ctx.params.key); });
  router.delete("/credit/projects/:id/standard-fields/:key", async (ctx) => { ctx.body = await libraryService.removeStandardField(ctx.params.id, ctx.params.key); });

  router.get("/credit/projects/:id/rule-sets", async (ctx) => { ctx.body = await libraryService.listRuleSets(ctx.params.id); });
  router.post("/credit/projects/:id/rules", async (ctx) => {
    ctx.status = 201;
    ctx.body = await libraryService.createRule(ctx.params.id, ctx.request.body || {});
  });
  router.put("/credit/rule-sets/:id/rules/:ruleId", async (ctx) => { ctx.body = await libraryService.saveRule(ctx.params.ruleId, ctx.request.body || {}); });
  router.delete("/credit/projects/:id/rules/:ruleId", async (ctx) => { ctx.body = await libraryService.removeRule(ctx.params.id, ctx.params.ruleId); });
  router.post("/credit/rule-sets/:id/rules/:ruleId/toggle", async (ctx) => { ctx.body = await libraryService.toggleRule(ctx.params.ruleId); });
  router.get("/credit/rule-sets/:id/validate", async (ctx) => { ctx.body = await libraryService.validateRuleSet(ctx.params.id); });
  router.post("/credit/rule-sets/:id/publish", async (ctx) => { ctx.body = await libraryService.publishRuleSet(ctx.params.id); });
  router.get("/credit/projects/:id/audit-rules", async (ctx) => { ctx.body = await libraryService.listAuditRules(ctx.params.id); });
  router.post("/credit/audit-rules/:ruleNo/toggle", async (ctx) => { ctx.body = await libraryService.toggleAuditRule(ctx.params.ruleNo); });
  router.get("/credit/projects/:id/procedures", async (ctx) => { ctx.body = await libraryService.listProcedures(ctx.params.id); });
  router.get("/credit/projects/:id/dimensions", async (ctx) => { ctx.body = await libraryService.listDimensions(ctx.params.id); });
  router.post("/credit/dimensions/:code/toggle", async (ctx) => { ctx.body = await libraryService.toggleDimension(ctx.params.code, ctx.query.projectId); });

  router.get("/credit/projects/:id/knowledge-entries", async (ctx) => { ctx.body = await libraryService.listKnowledgeEntries(ctx.params.id); });
  router.post("/credit/projects/:id/knowledge-entries", async (ctx) => {
    ctx.status = 201;
    ctx.body = await libraryService.createKnowledgeEntry(ctx.params.id, ctx.request.body || {});
  });
  router.get("/credit/projects/:id/knowledge-refs", async (ctx) => { ctx.body = await libraryService.listKnowledgeRefs(ctx.params.id); });
  router.post("/credit/projects/:id/knowledge-refs", async (ctx) => {
    ctx.status = 201;
    ctx.body = await libraryService.createKnowledgeRef(ctx.params.id, ctx.request.body || {});
  });
  router.get("/credit/projects/:id/knowledge-gaps", async (ctx) => { ctx.body = await libraryService.listConfigGaps(ctx.params.id); });
  router.get("/credit/projects/:id/products", async (ctx) => { ctx.body = await libraryService.listProducts(ctx.params.id); });
  router.post("/credit/projects/:id/products", async (ctx) => {
    ctx.status = 201;
    ctx.body = await libraryService.createProduct(ctx.params.id, ctx.request.body || {});
  });
  router.put("/credit/projects/:id/products/:productId", async (ctx) => { ctx.body = await libraryService.saveProduct(ctx.params.id, ctx.params.productId, ctx.request.body || {}); });
  router.post("/credit/projects/:id/products/:productId/copy", async (ctx) => {
    ctx.status = 201;
    ctx.body = await libraryService.copyProduct(ctx.params.id, ctx.params.productId);
  });
  router.delete("/credit/projects/:id/products/:productId", async (ctx) => { ctx.body = await libraryService.removeProduct(ctx.params.id, ctx.params.productId); });
  router.post("/credit/projects/:id/products/:productId/toggle", async (ctx) => { ctx.body = await libraryService.toggleProduct(ctx.params.productId); });
  router.post("/credit/projects/:id/products/:productId/publish", async (ctx) => { ctx.body = await libraryService.publishProduct(ctx.params.productId); });
  router.get("/credit/projects/:id/ai-extraction-configs", async (ctx) => { ctx.body = await libraryService.listAiConfigs(ctx.params.id); });
  router.get("/credit/projects/:id/knowledge-rollup", async (ctx) => { ctx.body = await libraryService.knowledgeRollup(ctx.params.id); });
  router.get("/credit/dicts", async (ctx) => { ctx.body = await libraryService.listDicts(); });
  router.post("/dict-types", async (ctx) => {
    ctx.status = 201;
    ctx.body = await libraryService.createDictType(ctx.request.body || {});
  });
  router.post("/dict-types/:code/items", async (ctx) => {
    ctx.status = 201;
    ctx.body = await libraryService.createDictItem(ctx.params.code, ctx.request.body || {});
  });
}
