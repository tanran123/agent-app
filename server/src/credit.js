/** 信贷接口入口。各模块在 `src/<名>/` 下自己挂路由。 */
import { registerClient } from "./client/controller/ClientController.js";
import { registerProject } from "./project/controller/ProjectController.js";
import { registerTask } from "./task/controller/TaskController.js";
import { registerLibrary } from "./library/controller/LibraryController.js";
import { registerFinancial } from "./financial/controller/FinancialController.js";
import { registerReport } from "./report/controller/ReportController.js";
import { registerWorkbench } from "./workbench/controller/WorkbenchController.js";

export function registerCredit(router) {
  registerClient(router);
  registerProject(router);
  registerTask(router);
  registerLibrary(router);
  registerFinancial(router);
  registerReport(router);
  registerWorkbench(router);
}
