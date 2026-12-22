import * as taskService from "../service/TaskService.js";

export function registerTask(router) {
  router.get("/credit/projects/:id/tasks", async (ctx) => { ctx.body = await taskService.listProjectTasks(ctx.params.id); });
  router.post("/credit/projects/:id/tasks", async (ctx) => {
    ctx.status = 201;
    ctx.body = await taskService.createTask(ctx.params.id, ctx.request.body || {});
  });
  router.put("/credit/tasks/:id", async (ctx) => { ctx.body = await taskService.updateTask(ctx.params.id, ctx.request.body || {}); });
  router.post("/credit/tasks/:id/upgrade", async (ctx) => { ctx.body = await taskService.upgradeTask(ctx.params.id); });
  router.delete("/credit/tasks/:id", async (ctx) => { ctx.body = await taskService.removeTask(ctx.params.id); });
  router.get("/credit/tasks/:id", async (ctx) => { ctx.body = await taskService.getTask(ctx.params.id); });
  router.get("/credit/tasks/:id/overview", async (ctx) => { ctx.body = await taskService.taskOverview(ctx.params.id); });
  router.post("/credit/tasks/:taskId/archive", async (ctx) => { ctx.body = await taskService.archiveTask(ctx.params.taskId); });
  router.get("/credit/tasks/:id/scope", async (ctx) => { ctx.body = await taskService.getScope(ctx.params.id); });
  router.put("/credit/tasks/:id/scope", async (ctx) => { ctx.body = await taskService.saveScope(ctx.params.id, ctx.request.body || {}); });
  router.post("/credit/tasks/:id/assign", async (ctx) => { ctx.body = await taskService.assignDebts(ctx.params.id, ctx.request.body || {}); });
  router.get("/credit/tasks/:id/changes", async (ctx) => { ctx.body = await taskService.listTaskChanges(ctx.params.id); });
}
