import * as financialService from "../service/FinancialService.js";

export function registerFinancial(router) {
  router.get("/credit/projects/:id/financial-basic/accounts", async (ctx) => { ctx.body = await financialService.listAccounts(ctx.params.id); });
  router.post("/credit/projects/:id/financial-basic/accounts", async (ctx) => {
    ctx.status = 201;
    ctx.body = await financialService.createAccount(ctx.params.id, ctx.request.body || {});
  });
  router.put("/credit/projects/:id/financial-basic/accounts/:itemId", async (ctx) => { ctx.body = await financialService.saveAccount(ctx.params.id, ctx.params.itemId, ctx.request.body || {}); });
  router.post("/credit/projects/:id/financial-basic/accounts/:itemId/toggle", async (ctx) => { ctx.body = await financialService.toggleAccount(ctx.params.itemId); });
  router.get("/credit/projects/:id/financial-basic/metrics", async (ctx) => { ctx.body = await financialService.listMetrics(ctx.params.id); });
  router.post("/credit/projects/:id/financial-basic/metrics", async (ctx) => {
    ctx.status = 201;
    ctx.body = await financialService.createMetric(ctx.params.id, ctx.request.body || {});
  });
  router.put("/credit/projects/:id/financial-basic/metrics/:itemId", async (ctx) => { ctx.body = await financialService.saveMetric(ctx.params.id, ctx.params.itemId, ctx.request.body || {}); });
  router.post("/credit/projects/:id/financial-basic/metrics/:itemId/toggle", async (ctx) => { ctx.body = await financialService.toggleMetric(ctx.params.itemId); });
  router.get("/credit/projects/:id/evaluation-standards", async (ctx) => { ctx.body = await financialService.listEvalVersions(ctx.params.id); });
  router.post("/credit/projects/:id/evaluation-standards/preview", async (ctx) => { ctx.body = financialService.previewEvalImport(ctx.request.body || {}); });
  router.post("/credit/projects/:id/evaluation-standards/import", async (ctx) => {
    ctx.status = 201;
    ctx.body = await financialService.confirmEvalImport(ctx.params.id, ctx.request.body || {});
  });
  router.get("/credit/evaluation-standards/:id", async (ctx) => { ctx.body = await financialService.listBenchmarks(ctx.params.id); });
}
