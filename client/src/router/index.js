import { createRouter, createWebHistory } from 'vue-router'
import DashboardView from '../view/DashboardView.vue'
import ItemsView from '../view/sample/ItemsView.vue'
import TasksView from '../view/sample/TasksView.vue'
import LoginView from '../view/system/LoginView.vue'
import UsersView from '../view/system/UsersView.vue'
import RolesView from '../view/system/RolesView.vue'
import PermissionsView from '../view/system/PermissionsView.vue'
import LogsView from '../view/system/LogsView.vue'
import LlmView from '../view/system/LlmView.vue'
import TokensView from '../view/system/TokensView.vue'
import GovernanceView from '../view/system/GovernanceView.vue'
import DictionariesView from '../view/system/DictionariesView.vue'
import ClientsView from '../view/credit/ClientsView.vue'
import ClientDetailView from '../view/credit/ClientDetailView.vue'
import ProjectsView from '../view/credit/ProjectsView.vue'
import ProjectOverviewView from '../view/credit/ProjectOverviewView.vue'
import ProjectTasksView from '../view/credit/ProjectTasksView.vue'
import ConfigOverviewView from '../view/credit/ConfigOverviewView.vue'
import ConfigLibraryView from '../view/credit/ConfigLibraryView.vue'
import ConfigProductsView from '../view/credit/ConfigProductsView.vue'
import KnowledgeView from '../view/credit/KnowledgeView.vue'
import TaskStepView from '../view/credit/TaskStepView.vue'
import DebtPortraitView from '../view/credit/DebtPortraitView.vue'
import { currentUser, can } from '@/utils/auth'
import { menuIdFor } from '@/utils/nav'

const routes = [
  { path: '/login', name: 'login', component: LoginView, meta: { public: true, title: '登录', full: true } },
  { path: '/', name: 'dashboard', component: DashboardView, meta: { title: '工作台' } },
  { path: '/clients', name: 'clients', component: ClientsView, meta: { title: '审计客户管理' } },
  { path: '/clients/:clientId', name: 'client-detail', component: ClientDetailView, meta: { title: '审计客户管理' } },
  { path: '/projects', name: 'projects', component: ProjectsView, meta: { title: '审计项目管理' } },
  { path: '/projects/:projectId', redirect: (to) => '/projects/' + to.params.projectId + '/overview' },
  { path: '/projects/:projectId/overview', name: 'project-overview', component: ProjectOverviewView, meta: { title: '项目概览' } },
  { path: '/projects/:projectId/tasks', name: 'project-tasks', component: ProjectTasksView, meta: { title: '审计任务' } },
  { path: '/projects/:projectId/config', redirect: (to) => '/projects/' + to.params.projectId + '/config/overview' },
  { path: '/projects/:projectId/config/overview', name: 'config-overview', component: ConfigOverviewView, meta: { title: '配置总览' } },
  { path: '/projects/:projectId/config/library', name: 'config-library', component: ConfigLibraryView, meta: { title: '公共配置库' }, beforeEnter: (to) => (to.query.section ? true : { path: to.path, query: { ...to.query, section: 'info_items' } }) },
  { path: '/projects/:projectId/config/products', name: 'config-products', component: ConfigProductsView, meta: { title: '信贷产品配置' } },
  { path: '/projects/:projectId/knowledge', redirect: (to) => '/projects/' + to.params.projectId + '/overview' },
  { path: '/knowledge', name: 'knowledge', component: KnowledgeView, meta: { title: '审计黄金知识库' } },
  { path: '/tasks/:taskId', redirect: (to) => '/tasks/' + to.params.taskId + '/overview' },
  { path: '/tasks/:taskId/import', redirect: (to) => '/tasks/' + to.params.taskId + '/w2' },
  { path: '/tasks/:taskId/docs', redirect: (to) => '/tasks/' + to.params.taskId + '/w3' },
  { path: '/tasks/:taskId/debts', name: 'task-debts', component: DebtPortraitView, meta: { title: '借据画像' } },
  { path: '/tasks/:taskId/analysis', redirect: (to) => '/tasks/' + to.params.taskId + '/w6' },
  { path: '/tasks/:taskId/deliverables', redirect: (to) => '/tasks/' + to.params.taskId + '/w7' },
  { path: '/tasks/:taskId/:step', name: 'task-step', component: TaskStepView, meta: { title: '审计任务' } },
  { path: '/sample', name: 'sample', component: ItemsView, meta: { title: '示例记录' } },
  { path: '/tasks', name: 'tasks', component: TasksView, meta: { title: '任务工作台' } },
  { path: '/system/governance', name: 'sys-governance', component: GovernanceView, meta: { title: '系统管理' } },
  { path: '/system/users', name: 'sys-users', component: UsersView, meta: { title: '用户管理' } },
  { path: '/system/roles', name: 'sys-roles', component: RolesView, meta: { title: '角色管理' } },
  { path: '/system/permissions', name: 'sys-perms', component: PermissionsView, meta: { title: '权限管理' } },
  { path: '/system/logs', name: 'sys-logs', component: LogsView, meta: { title: '操作日志' } },
  { path: '/system/llm', name: 'sys-llm', component: LlmView, meta: { title: '大模型配置' } },
  { path: '/system/tokens', name: 'sys-tokens', component: TokensView, meta: { title: 'Token 调用' } },
  { path: '/system/dictionaries', name: 'sys-dict', component: DictionariesView, meta: { title: '字典管理' } }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to) => {
  if (to.meta.public) return true
  const user = currentUser()
  if (!user) return { path: '/login', query: { redirect: to.fullPath } }
  const menuId = menuIdFor(to.path)
  if (menuId && menuId !== 'system' && !can(menuId) && to.path !== '/') return { path: '/' }
  return true
})

export default router
