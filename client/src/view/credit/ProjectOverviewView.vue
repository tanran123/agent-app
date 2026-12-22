<script setup>
import { useRoute, useRouter } from "vue-router";
import {
  fetchAccounts, fetchConfigChanges, fetchKnowledgeEntries, fetchKnowledgeRefs, fetchMetrics, fetchProducts,
  fetchProject, fetchProjectConfigCheck, fetchProjectMembers, fetchProjectTasks,
  fetchRuleSets, fetchStandardFields
} from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";

const route = useRoute();
const router = useRouter();
const load = async () => {
  const id = route.params.projectId;
  const [project, members, check, tasks, fields, accounts, metrics, rules, entries, refs, products, changes] = await Promise.all([
    fetchProject(id), fetchProjectMembers(id), fetchProjectConfigCheck(id),
    fetchProjectTasks(id), fetchStandardFields(id), fetchAccounts(id), fetchMetrics(id), fetchRuleSets(id),
    fetchKnowledgeEntries(id), fetchKnowledgeRefs(id), fetchProducts(id), fetchConfigChanges(id)
  ]);
  return { project, members, check, tasks, fields, accounts, metrics, rules, entries, refs, products, changes };
};

function pid() {
  return route.params.projectId;
}
</script>

<template>
  <AsyncView :load="load">
    <template #default="{ data }">
      <div class="hs-stack tight">
        <div class="hs-page-h">
          <div>
            <button type="button" class="hs-link" @click="router.push('/projects')">← 返回审计项目列表</button>
            <div class="hs-kicker"><span class="mono">{{ data.project.no }}</span><span>{{ data.project.auditType }}</span><span class="hs-badge" :class="data.project.status === '执行中' ? 'ok' : ''">{{ data.project.status }}</span></div>
            <h1>{{ data.project.name }}</h1>
            <p class="hs-muted">{{ data.project.bankName }} · {{ data.project.auditType }} · {{ data.project.start }} 至 {{ data.project.end }}　PIC {{ data.project.lead }}　MIC {{ data.project.mic || '未记录' }}</p>
          </div>
          <div class="hs-actions">
            <button type="button" class="hs-btn" @click="router.push('/projects/' + pid() + '/config/overview')">版本记录</button>
            <button type="button" class="hs-btn" @click="router.push('/projects/' + pid() + '/config/overview')">配置总览 →</button>
            <button type="button" class="hs-btn navy" @click="router.push('/projects/' + pid() + '/tasks')">全部任务 →</button>
          </div>
        </div>
        <div class="hs-grid-2">
          <div class="hs-card">
            <div class="hs-card-h"><h2>基本信息</h2></div>
            <div class="hs-card-b kv">
              <div class="k">审计客户</div><div>{{ data.project.bankName }}</div>
              <div class="k">项目 PIC</div><div>{{ data.project.lead }}</div>
              <div class="k">项目 MIC</div><div>{{ data.project.mic || '—' }}</div>
              <div class="k">涉及机构</div><div>{{ data.project.institution }}</div>
              <div class="k">审计范围</div><div>{{ data.project.scope }}</div>
            </div>
          </div>
          <div class="hs-card">
            <div class="hs-card-h"><h2>项目范围与团队</h2></div>
            <table class="hs-table dense">
              <thead><tr><th>成员</th><th>角色</th><th>部门</th></tr></thead>
              <tbody>
                <tr v-if="!data.members.length"><td colspan="3" class="hs-muted">暂无项目成员。</td></tr>
                <tr v-for="row in data.members" :key="row.id"><td>{{ row.name }}</td><td>{{ row.role }}</td><td>{{ row.dept }}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="hs-verbar">
          <span><b>项目当前正式版本</b> {{ data.project.configVersion }}</span>
          <span class="hs-muted">未发布变更 {{ data.check.pendingChanges }} · 阻断 {{ data.check.blockingCount }}</span>
          <span class="spacer"></span>
          <button type="button" class="hs-link" @click="router.push('/projects/' + pid() + '/config/overview')">运行检查并发布</button>
        </div>
        <div class="hs-libtabs">
          <button type="button" @click="router.push('/projects/' + pid() + '/config/library?section=info_items')">
            <span>审计信息项</span><b>{{ data.fields.length }}</b>
            <div class="hs-muted">数据标准与获取来源</div>
          </button>
          <button type="button" @click="router.push('/projects/' + pid() + '/config/library?section=financial')">
            <span>财务信息项配置</span><b>{{ data.accounts.length + data.metrics.length }}</b>
            <div class="hs-muted">财务科目与指标公式</div>
          </button>
          <button type="button" @click="router.push('/projects/' + pid() + '/config/library?section=rules')">
            <span>五级分类规则</span><b>{{ data.rules.rules.length }}</b>
            <div class="hs-muted">公式、AI 判断与结论</div>
          </button>
          <button type="button" @click="router.push('/projects/' + pid() + '/config/library?section=knowledge')">
            <span>专业知识与依据</span><b>{{ data.entries.length + data.refs.length }}</b>
            <div class="hs-muted">专业知识、制度与缺口</div>
          </button>
        </div>
        <div class="hs-grid-2">
          <div class="hs-card">
            <div class="hs-card-h">
              <h2>信贷产品配置</h2>
              <button type="button" class="hs-link" @click="router.push('/projects/' + pid() + '/config/products')">管理产品 →</button>
            </div>
            <div class="hs-card-b">
              已启用 {{ data.products.filter((row) => row.status === '启用').length }} / {{ data.products.length }} 类
              · 已发布 {{ data.products.filter((row) => row.publishStatus === '已发布').length }}
            </div>
          </div>
          <div class="hs-card">
            <div class="hs-card-h"><h2>最近修改</h2></div>
            <table class="hs-table dense">
              <thead><tr><th>时间</th><th>事项</th></tr></thead>
              <tbody>
                <tr v-for="row in data.changes.slice(0, 6)" :key="row.id"><td>{{ row.at }}</td><td>{{ row.summary }}</td></tr>
                <tr v-if="!data.changes.length"><td colspan="2" class="hs-muted">暂无修改记录</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="hs-card">
          <div class="hs-card-h">
            <h2>审计任务</h2>
            <button type="button" class="hs-link" @click="router.push('/projects/' + pid() + '/tasks')">全部任务 →</button>
          </div>
          <table class="hs-table dense">
            <thead><tr><th>审计任务 / 基准日</th><th>PIC / MIC</th><th>配置版本</th><th>审阅进度</th><th>状态</th><th></th></tr></thead>
              <tbody>
              <tr v-if="!data.tasks.length"><td colspan="6" class="hs-muted">暂无审计任务。<button type="button" class="hs-link" @click="router.push('/projects/' + pid() + '/tasks')">去新建</button></td></tr>
              <tr v-for="row in data.tasks" :key="row.id">
                <td><span class="cell-strong">{{ row.name }}</span><span class="cell-sub">{{ row.id }} · {{ row.benchmarkDate }}</span></td>
                <td>PIC {{ row.lead }}<div class="hs-muted">MIC {{ row.mic || '未记录' }}</div></td>
                <td>{{ row.configVersion || '未锁定' }}</td>
                <td>{{ row.reviewedCount }} / {{ row.debtCount }}</td>
                <td><span class="hs-badge" :class="row.status === '已完成' || row.status === '已归档' ? 'ok' : 'warn'">{{ row.status }}</span></td>
                <td><button type="button" class="hs-link" @click="router.push('/tasks/' + row.id + '/w5')">进入工作台</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </AsyncView>
</template>
