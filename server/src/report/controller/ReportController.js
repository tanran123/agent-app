import * as reportService from "../service/ReportService.js";

export function registerReport(router) {
  router.get("/credit/tasks/:taskId/financial-reports", async (ctx) => { ctx.body = await reportService.listReports(ctx.params.taskId); });
  router.get("/credit/tasks/:taskId/customers/:customerId/financial-reports", async (ctx) => {
    ctx.body = await reportService.listCustomerReports(ctx.params.taskId, ctx.params.customerId);
  });
  router.post("/credit/tasks/:taskId/financial-reports", async (ctx) => {
    ctx.status = 201;
    ctx.body = await reportService.createReport(ctx.params.taskId, ctx.request.body || {});
  });
  router.get("/credit/financial-reports/:id", async (ctx) => { ctx.body = await reportService.getReport(ctx.params.id); });
  router.put("/credit/financial-reports/:id/lines", async (ctx) => { ctx.body = await reportService.saveLines(ctx.params.id, ctx.request.body || {}); });
  router.post("/credit/financial-reports/:id/confirm", async (ctx) => { ctx.body = await reportService.confirmReport(ctx.params.id); });
  router.post("/credit/financial-reports/:id/calculate", async (ctx) => { ctx.body = await reportService.calculateReport(ctx.params.id); });
}
