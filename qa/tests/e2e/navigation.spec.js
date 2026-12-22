import { test, expect } from "@playwright/test";
import { installAuth } from "../../fixtures/auth.js";
import { env } from "../../fixtures/env.js";

const pages = [
  { path: "/", title: "工作台", anchor: "审计项目" },
  { path: "/clients", title: "审计客户", anchor: "江苏银行" },
  { path: "/projects", title: "审计项目", anchor: "江苏银行财务审计项目" },
  { path: "/sample", title: "示例记录", anchor: "item-1" },
  { path: "/tasks", title: "任务工作台", anchor: "任务" },
  { path: "/system/users", title: "用户管理", anchor: "admin" }
];

test.describe("框架页面只读导航", () => {
  test.beforeEach(async ({ page }) => {
    await installAuth(page);
  });

  for (const item of pages) {
    test(item.path + " 加载并渲染数据", async ({ page }) => {
      await page.goto(item.path);
      await expect(page).not.toHaveURL(/\/login/);
      await expect(page.locator("main")).toBeVisible();
      await expect(page.locator(".notice.danger")).toHaveCount(0);
      await expect(page.locator("body")).toContainText(item.title);
      if (item.anchor) {
        await expect(page.locator("main")).toContainText(item.anchor);
      }
      if (item.path === "/") {
        await expect(page.locator("main")).toContainText("工作台");
      }
    });
  }
});
