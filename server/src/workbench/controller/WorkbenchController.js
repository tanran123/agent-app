import * as workbenchService from "../service/WorkbenchService.js";

export function registerWorkbench(router) {
  router.get("/credit/tasks/:taskId/import/batches", async (ctx) => { ctx.body = await workbenchService.listImportBatches(ctx.params.taskId); });
  router.get("/credit/tasks/:taskId/import/template", async (ctx) => { ctx.body = await workbenchService.importTemplate(ctx.params.taskId); });
  router.post("/credit/tasks/:taskId/import/preview", async (ctx) => { ctx.body = await workbenchService.previewImport(ctx.params.taskId, ctx.request.body || {}); });
  router.post("/credit/tasks/:taskId/import/batches", async (ctx) => {
    ctx.status = 201;
    ctx.body = await workbenchService.createImportBatch(ctx.params.taskId, ctx.request.body || {});
  });
  router.get("/credit/tasks/:taskId/docs/raw-files", async (ctx) => { ctx.body = await workbenchService.listRawFiles(ctx.params.taskId); });
  router.post("/credit/tasks/:taskId/docs/raw-files", async (ctx) => {
    ctx.status = 201;
    ctx.body = await workbenchService.createRawFile(ctx.params.taskId, ctx.request.body || {});
  });
  router.post("/credit/raw-files/:id/parse", async (ctx) => { ctx.body = await workbenchService.parseRawFile(ctx.params.id, ctx); });
  router.get("/credit/tasks/:taskId/docs/markdown-docs", async (ctx) => { ctx.body = await workbenchService.listMarkdownDocs(ctx.params.taskId); });
  router.post("/credit/markdown-docs/:id/confirm", async (ctx) => { ctx.body = await workbenchService.confirmMarkdown(ctx.params.id); });
  router.get("/credit/tasks/:taskId/discrepancies", async (ctx) => { ctx.body = await workbenchService.listDiscrepancies(ctx.params.taskId); });
  router.get("/credit/tasks/:taskId/debts", async (ctx) => { ctx.body = await workbenchService.listDebts(ctx.params.taskId, ctx.query || {}); });
  router.get("/credit/tasks/:taskId/risk-profiles", async (ctx) => { ctx.body = await workbenchService.listRiskProfiles(ctx.params.taskId); });
  router.get("/credit/debts/:id/detail", async (ctx) => { ctx.body = await workbenchService.debtDetail(ctx.params.id); });
  router.get("/credit/debts/:id/history", async (ctx) => { ctx.body = await workbenchService.debtHistory(ctx.params.id); });
  router.put("/credit/debts/:id/review", async (ctx) => { ctx.body = await workbenchService.reviewDebt(ctx.params.id, ctx.request.body || {}); });
  router.get("/credit/tasks/:taskId/customers", async (ctx) => { ctx.body = await workbenchService.listCustomers(ctx.params.taskId); });
  router.get("/credit/tasks/:taskId/contracts", async (ctx) => { ctx.body = await workbenchService.listContracts(ctx.params.taskId); });
  router.post("/credit/customers/:id/verify", async (ctx) => { ctx.body = await workbenchService.verifyCustomer(ctx.params.id); });
  router.get("/credit/tasks/:taskId/analysis-tasks", async (ctx) => { ctx.body = await workbenchService.listAnalysisTasks(ctx.params.taskId); });
  router.get("/credit/tasks/:taskId/analyses", async (ctx) => { ctx.body = await workbenchService.listAnalyses(ctx.params.taskId); });
  router.post("/credit/tasks/:taskId/analyses/run", async (ctx) => {
    ctx.status = 202;
    ctx.body = await workbenchService.runAnalyses(ctx.params.taskId, ctx);
  });
  router.get("/credit/tasks/:taskId/judgments", async (ctx) => { ctx.body = await workbenchService.listJudgments(ctx.params.taskId); });
  router.get("/credit/tasks/:taskId/extraction-tasks", async (ctx) => { ctx.body = await workbenchService.listExtractionTasks(ctx.params.taskId); });
  router.post("/credit/tasks/:taskId/extraction-tasks", async (ctx) => {
    ctx.status = 201;
    ctx.body = await workbenchService.startExtraction(ctx.params.taskId, ctx);
  });
  router.get("/credit/tasks/:taskId/runs/plan", async (ctx) => {
    ctx.body = await workbenchService.runPlan(ctx.params.taskId, ctx.query || {});
  });
  router.post("/credit/tasks/:taskId/runs", async (ctx) => {
    ctx.status = 202;
    ctx.body = await workbenchService.startRun(ctx.params.taskId, ctx.request.body || {}, ctx);
  });
  router.get("/credit/tasks/:taskId/runs/:jobId", async (ctx) => {
    ctx.body = await workbenchService.getRun(ctx.params.taskId, ctx.params.jobId);
  });
  router.get("/credit/tasks/:taskId/deliverables", async (ctx) => { ctx.body = await workbenchService.listDeliverables(ctx.params.taskId); });

  router.get("/credit/experiences", async (ctx) => { ctx.body = await workbenchService.listExperiences(); });
  router.post("/credit/experiences", async (ctx) => {
    ctx.status = 201;
    ctx.body = await workbenchService.createExperience(ctx.request.body || {});
  });
  router.get("/credit/ai-discoveries", async (ctx) => { ctx.body = await workbenchService.listDiscoveries(); });
  router.post("/credit/ai-discoveries/:id/action", async (ctx) => { ctx.body = await workbenchService.discoveryAction(ctx.params.id, String((ctx.request.body || {}).action || "")); });
  router.get("/credit/discussions", async (ctx) => { ctx.body = await workbenchService.listDiscussions(); });
  router.post("/credit/discussions", async (ctx) => {
    ctx.status = 201;
    ctx.body = await workbenchService.createDiscussion(ctx.request.body || {});
  });
  router.get("/credit/knowledge-gaps", async (ctx) => { ctx.body = await workbenchService.listKnowledgeGaps(); });
  router.get("/credit/business-logs", async (ctx) => { ctx.body = await workbenchService.listBusinessLogs(); });
  router.get("/credit/groups", async (ctx) => { ctx.body = await workbenchService.listGroups(); });
  router.post("/credit/debts/:id/watch", async (ctx) => { ctx.body = await workbenchService.watchDebt(ctx.params.id, ctx.request.body || {}); });
  router.post("/credit/debts/:id/recycle", async (ctx) => { ctx.body = await workbenchService.recycleDebt(ctx.params.id, ctx.request.body || {}); });
  router.get("/credit/tasks/:taskId/run-logs", async (ctx) => { ctx.body = await workbenchService.listRunLogs(ctx.params.taskId); });
  router.get("/credit/tasks/:taskId/debts/export", async (ctx) => { ctx.body = await workbenchService.exportDebts(ctx.params.taskId); });
  router.put("/credit/experiences/:id", async (ctx) => { ctx.body = await workbenchService.saveExperience(ctx.params.id, ctx.request.body || {}); });
  router.post("/credit/experiences/:id/submit-review", async (ctx) => { ctx.body = await workbenchService.submitExperienceReview(ctx.params.id); });
  router.post("/credit/discussions/:id/comments", async (ctx) => { ctx.body = await workbenchService.addDiscussionComment(ctx.params.id, ctx.request.body || {}); });
}
