import * as clientService from "../service/ClientService.js";

export function registerClient(router) {
  router.get("/credit/clients", async (ctx) => { ctx.body = await clientService.listClients(); });
  router.get("/credit/clients/code-suggestion", async (ctx) => { ctx.body = await clientService.suggestClientCode(); });
  router.post("/credit/clients", async (ctx) => {
    ctx.status = 201;
    ctx.body = await clientService.createClient(ctx.request.body || {});
  });
  router.put("/credit/clients/:id", async (ctx) => { ctx.body = await clientService.updateClient(ctx.params.id, ctx.request.body || {}); });
  router.delete("/credit/clients/:id", async (ctx) => { ctx.body = await clientService.removeClient(ctx.params.id); });
  router.get("/credit/clients/:id", async (ctx) => { ctx.body = await clientService.getClient(ctx.params.id); });
}
