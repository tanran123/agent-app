/**
 * 系统管理入口。实现在 admin/controller、admin/service、admin/dao；菜单仍从这里导出，给 CONTENT.md 登记用。
 */
export {
  MENUS,
  login, logout, sessionInfo, menuTree,
  listUsers, createUser, updateUser, toggleUser, resetPassword,
  listRoles, createRole, updateRole, toggleRole, saveRoleMenus,
  listLoginLogs, listOperationLogs,
  listLlm, activeLlm, createLlm, updateLlm, toggleLlm, defaultLlm, testLlm,
  listTokenLogs, createTokenLog
} from "./admin/service/AdminService.js";
