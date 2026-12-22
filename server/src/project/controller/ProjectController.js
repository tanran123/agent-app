import * as projectService from "../service/ProjectService.js";

export function registerProject(router) {
  router.get("/credit/overview", async (ctx) => { ctx.body = await projectService.overview(); });
  router.get("/credit/projects", async (ctx) => { ctx.body = await projectService.listProjects(); });
  router.post("/credit/projects", async (ctx) => {
    ctx.status = 201;
    ctx.body = await projectService.createProject(ctx.request.body || {});
  });
  router.put("/credit/projects/:id", async (ctx) => { ctx.body = await projectService.updateProject(ctx.params.id, ctx.request.body || {}); });
  router.post("/credit/projects/:id/status", async (ctx) => { ctx.body = await projectService.setProjectStatus(ctx.params.id, (ctx.request.body || {}).status); });
  router.delete("/credit/projects/:id", async (ctx) => { ctx.body = await projectService.removeProject(ctx.params.id); });
  router.get("/credit/projects/:id", async (ctx) => { ctx.body = await projectService.getProject(ctx.params.id); });
  router.get("/credit/projects/:id/members", async (ctx) => { ctx.body = await projectService.listMembers(ctx.params.id); });
  router.get("/credit/projects/:id/activity", async (ctx) => { ctx.body = await projectService.listActivity(ctx.params.id); });
  router.get("/credit/projects/:id/config-check", async (ctx) => { ctx.body = await projectService.configCheck(ctx.params.id); });
  router.get("/credit/projects/:id/config/versions", async (ctx) => { ctx.body = await projectService.listConfigVersions(ctx.params.id); });
  router.get("/credit/projects/:id/config/changes", async (ctx) => { ctx.body = await projectService.listConfigChanges(ctx.params.id); });
  router.get("/credit/projects/:id/config/checks", async (ctx) => { ctx.body = await projectService.configPending(ctx.params.id); });
  router.post("/credit/projects/:id/config/versions", async (ctx) => {
    ctx.status = 201;
    ctx.body = await projectService.publishConfig(ctx.params.id, ctx.request.body || {});
  });
}
