import Koa from "koa";
import Router from "@koa/router";
import cors from "@koa/cors";
import bodyParser from "koa-bodyparser";
import { registerAdmin } from "./admin/controller/AdminController.js";
import { registerSample } from "./sample/controller/SampleController.js";
import { registerCredit } from "./credit.js";

const app = new Koa();
const router = new Router({ prefix: "/api" });

registerSample(router);
registerAdmin(router);
registerCredit(router);

app.use(cors());
app.use(bodyParser({ jsonLimit: "32mb" }));
app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    const status = Number(err.status) || 500;
    ctx.status = status;
    if (status >= 500) console.error(err);
    ctx.body = { error: status >= 500 ? "服务异常" : (err.message || "服务异常") };
  }
});
app.use(router.routes());
app.use(router.allowedMethods());

const port = Number(process.env.PORT || 8780);
app.listen(port, "127.0.0.1", () => {
  console.log("Koa listening on http://127.0.0.1:" + port);
});
