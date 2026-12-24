<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { GLOBAL_NAV, PROJECT_TABS, TASK_GROUPS, navLevel, projectIdOf, projectTitle, taskIdOf, taskStepOf, taskTitle } from "@/utils/nav";
import { auth, can, clearSession, refreshSession } from "@/utils/auth";
import { fetchSession, logoutSession } from "@/api/admin";
import { fetchAuditTask, fetchClients, fetchCreditOverview, fetchProducts, fetchProject, fetchProjectTasks } from "@/api/credit";
import { useContext } from "@/composables/useContext";
import AgentDock from "@/components/AgentDock.vue";
import ConfirmDialog from "@/components/ConfirmDialog.vue";
import { provideAgentForms } from "@/composables/useAgentForm";

provideAgentForms();
const route = useRoute();
const router = useRouter();
const navShown = ref(false);
const project = ref(null);
const task = ref(null);
const siblings = ref([]);
const counts = ref({ clients: 0, projects: 0, products: 0 });
const { session, loadBootstrap } = useContext();

const isLogin = computed(() => route.path === "/login");
const user = computed(() => auth.user);
const level = computed(() => navLevel(route.path));
const projectId = computed(() => projectIdOf(route.path) || (task.value && task.value.projectId) || "");
const taskId = computed(() => taskIdOf(route.path));
const step = computed(() => taskStepOf(route.path) || "overview");
const viewKey = computed(() => route.fullPath);
const pageTitle = computed(() => {
  if (level.value === "task") return taskTitle(step.value);
  if (level.value === "project") return projectTitle(route.path);
  return route.meta.title || "工作台";
});

const crumbs = computed(() => {
  const items = [{ label: "全局工作台", path: "/" }];
  if (level.value === "global") {
    if (route.path !== "/") items.push({ label: pageTitle.value });
    return items;
  }
  if (project.value) items.push({ label: project.value.bankName, path: "/clients/" + project.value.clientId });
  if (project.value) items.push({ label: project.value.name, path: "/projects/" + project.value.id + "/overview" });
  if (level.value === "task" && task.value) items.push({ label: task.value.name });
  items.push({ label: pageTitle.value });
  return items;
});

async function loadContext() {
  project.value = null;
  task.value = null;
  siblings.value = [];
  try {
    const [overview, clients] = await Promise.all([fetchCreditOverview(), fetchClients()]);
    counts.value = { clients: (clients || []).length, projects: (overview.projects || []).length, products: 0 };
    if (taskId.value) {
      task.value = await fetchAuditTask(taskId.value);
      if (task.value && task.value.projectId) {
        project.value = await fetchProject(task.value.projectId);
        siblings.value = await fetchProjectTasks(task.value.projectId);
      }
    } else if (projectIdOf(route.path)) {
      project.value = await fetchProject(projectIdOf(route.path));
      siblings.value = await fetchProjectTasks(projectIdOf(route.path));
    }
    if (project.value) {
      const products = await fetchProducts(project.value.id);
      counts.value = { ...counts.value, products: (products || []).length };
    }
  } catch {
    project.value = null;
    task.value = null;
  }
}

async function boot() {
  loadBootstrap();
  if (!auth.user) return;
  try {
    const data = await fetchSession(auth.user.username);
    refreshSession(data);
  } catch (err) {
    if (/停用|不存在/.test(err.message || "")) {
      clearSession();
      router.replace("/login");
    }
  }
}

onMounted(boot);
watch(() => route.fullPath, loadContext, { immediate: true });

function go(path, query) {
  navShown.value = false;
  router.push(query ? { path, query } : path);
}

function groupActive(group) {
  return group.ids.includes(step.value);
}

async function logout() {
  try {
    await logoutSession({ username: user.value ? user.value.username : "" });
  } catch {
    // 退出以本地会话为准
  }
  clearSession();
  router.push("/login");
}

function switchTask(id) {
  go("/tasks/" + id + "/" + (step.value || "overview"));
}
</script>

<template>
  <router-view v-if="isLogin" />
  <div v-else class="app-frame">
    <div v-if="navShown" class="side-mask" @click="navShown = false"></div>
    <aside class="side-nav sn-shell" :class="{ shown: navShown }">
      <button type="button" class="sn-brand" @click="go('/')">
        <span class="dl-wordmark">Deloitte<span>.</span></span>
        <strong>CRAI</strong>
        <span>Corporate Risk &amp; Audit Intelligence</span>
      </button>
      <nav class="sn-scroll" aria-label="页面">
        <template v-if="level === 'global'">
          <div class="sn-group-title">全局导航</div>
          <button v-for="item in GLOBAL_NAV.filter((row) => can(row.id) || row.id === 'system')" :key="item.id" type="button" class="sn-item" :class="{ active: item.path === '/' ? route.path === '/' : route.path.indexOf(item.path) === 0 || (item.id === 'system' && route.path.indexOf('/system') === 0) }" @click="go(item.path)">
            <span>{{ item.label }}</span>
            <span v-if="item.id === 'clients'" class="sn-count">{{ counts.clients }}</span>
            <span v-if="item.id === 'projects'" class="sn-count">{{ counts.projects }}</span>
          </button>
        </template>

        <template v-else-if="level === 'project'">
          <button type="button" class="sn-back" @click="go('/projects')">返回审计项目列表</button>
          <div v-if="project" class="sn-context">
            <div class="sn-context-kicker">审计项目工作台 · 统一配置中心</div>
            <div class="sn-context-title">{{ project.name }}</div>
            <div class="sn-context-sub">{{ project.bankName }}</div>
          </div>
          <button v-for="item in PROJECT_TABS.filter((row) => row.group === 'main')" :key="item.id" type="button" class="sn-item" :class="{ active: route.path === '/projects/' + projectId + '/' + item.path }" @click="go('/projects/' + projectId + '/' + item.path)">
            <span>{{ item.label }}</span>
            <span v-if="item.id === 'tasks'" class="sn-count">{{ siblings.length }}</span>
          </button>
          <div class="sn-config-title">项目配置</div>
          <div class="sn-config">
            <button v-for="item in PROJECT_TABS.filter((row) => row.group === 'config')" :key="item.id" type="button" class="sn-item" :class="{ active: route.path.indexOf('/' + item.path) >= 0 }" @click="go('/projects/' + projectId + '/' + item.path, item.id === 'config_library' ? { section: 'info_items' } : undefined)">
              <span>{{ item.label }}</span>
              <span v-if="item.id === 'config_products'" class="sn-count">{{ counts.products }}</span>
            </button>
          </div>
        </template>

        <template v-else>
          <button type="button" class="sn-back" @click="go(projectId ? '/projects/' + projectId + '/tasks' : '/projects')">返回审计项目工作台</button>
          <div v-if="task" class="sn-context">
            <div class="sn-context-kicker">审计任务工作台 · 独立实施单元</div>
            <div class="sn-context-title">{{ task.name }}</div>
            <div class="sn-context-sub">基准日 {{ task.benchmarkDate }}</div>
          </div>
          <button v-for="group in TASK_GROUPS" :key="group.id" type="button" class="sn-item" :class="{ active: groupActive(group) }" @click="go('/tasks/' + taskId + '/' + group.path)">
            <span>{{ group.label }}</span>
          </button>
        </template>
      </nav>
      <div v-if="user" class="sn-user">
        <div class="sn-user-kicker">当前角色与身份</div>
        <div class="sn-user-card">
          <span class="sn-avatar">{{ user.name.slice(0, 1) }}</span>
          <div class="sn-user-meta">
            <strong>{{ user.name }}</strong>
            <span>{{ user.roleName }}</span>
          </div>
          <button type="button" class="sn-logout" @click="logout">退出</button>
        </div>
      </div>
    </aside>
    <div class="app-main">
      <div v-if="user && !route.meta.full" class="top-bar">
        <button type="button" class="btn sm top-menu-toggle" @click="navShown = true">菜单</button>
        <nav class="crumbs" aria-label="面包屑">
          <template v-for="(item, index) in crumbs" :key="index">
            <span v-if="index" class="crumb-sep">/</span>
            <button v-if="item.path && index < crumbs.length - 1" type="button" class="crumb-link" @click="go(item.path)">{{ item.label }}</button>
            <span v-else-if="level === 'task' && item.label === (task && task.name)">
              <select class="task-switch" :value="taskId" @change="switchTask($event.target.value)">
                <option v-for="row in siblings" :key="row.id" :value="row.id">{{ row.name }}</option>
              </select>
            </span>
            <span v-else class="crumb-current">{{ item.label }}</span>
          </template>
        </nav>
        <div class="top-meta">
          <template v-if="level === 'task' && task">
            <span>数据基准日：<b>{{ task.benchmarkDate }}</b></span>
            <span>|</span>
            <span>规则版本：<b>{{ task.ruleVersion }}</b></span>
          </template>
          <template v-else-if="level === 'project' && project">
            <span>项目状态：<b>{{ project.status }}</b></span>
          </template>
          <template v-else>
            <span>审计客户 <b>{{ counts.clients }}</b> · 审计项目 <b>{{ counts.projects }}</b></span>
          </template>
        </div>
      </div>
      <main class="main-col">
        <AgentDock />
        <ConfirmDialog />
        <div id="auditBody">
          <p v-if="session.error" class="notice danger">{{ session.error }}</p>
          <router-view :key="viewKey" />
        </div>
      </main>
    </div>
  </div>
</template>
