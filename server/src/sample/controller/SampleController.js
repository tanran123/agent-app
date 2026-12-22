import { bootstrap, createSampleTask, health, healthQa, listItems, listSampleTasks, saveItem } from "../service/SampleService.js";
import { forwardChat } from "../service/AgentProxyService.js";

export function registerSample(router) {
  router.get("/health", async (ctx) => {
    ctx.body = await health();
  });
  if (process.env.QA_PROBE === "1") {
    router.get("/health/qa", async (ctx) => {
      ctx.body = await healthQa();
    });
  }
  router.get("/bootstrap", async (ctx) => {
    ctx.body = await bootstrap();
  });
  router.get("/items", async (ctx) => {
    ctx.body = await listItems();
  });
  router.put("/items/:id", async (ctx) => {
    ctx.body = await saveItem(ctx.params.id, ctx.request.body || {});
  });
  router.get("/tasks", async (ctx) => {
    ctx.body = await listSampleTasks();
  });
  router.post("/tasks", async (ctx) => {
    ctx.status = 201;
    ctx.body = await createSampleTask(ctx.request.body || {});
  });
  router.post("/agent/chat", async (ctx) => {
    try {
      const result = await forwardChat(ctx);
      ctx.status = result.status;
      ctx.body = result.body;
    } catch (err) {
      console.error(err);
      ctx.status = 502;
      ctx.body = { error: "服务异常" };
    }
  });
}
