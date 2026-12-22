<script setup>
import { useRouter } from "vue-router";
import { fetchCreditOverview } from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";

const router = useRouter();
const load = () => fetchCreditOverview();

function taskCount(data, projectId) {
  return data.tasks.filter((row) => row.projectId === projectId).length;
}
function debtCount(data, projectId) {
  const ids = new Set(data.tasks.filter((row) => row.projectId === projectId).map((row) => row.id));
  return data.debts.filter((row) => ids.has(row.taskId)).length;
}
function lockedCount(data, taskId) {
  return data.debts.filter((row) => row.taskId === taskId && row.locked).length;
}
function taskDebts(data, taskId) {
  return data.debts.filter((row) => row.taskId === taskId).length;
}
function projectName(data, projectId) {
  const row = data.projects.find((item) => item.id === projectId);
  return row ? row.name : projectId;
}
function taskPeriod(data, taskId) {
  const row = data.tasks.find((item) => item.id === taskId);
  return row ? row.periodLabel : taskId;
}
function clientCount(data) {
  return new Set(data.projects.map((row) => row.clientId)).size;
}
</script>

<template>
  <AsyncView :load="load">
    <template #default="{ data }">
      <div class="hs-stack">
        <div class="hs-page-h">
          <div>
            <h1>信贷审计作业平台 · 全局工作台</h1>
            <p class="hs-muted">业务组织主线：审计客户（被审计银行）→ 审计项目（跨季度配置中心）→ 审计任务（季度独立实施单元）→ 贷款客户与借据审阅</p>
          </div>
          <div class="hs-actions">
            <span class="hs-muted">审计客户数 {{ clientCount(data) }} · 审计项目数 {{ data.projects.length }}</span>
            <button type="button" class="hs-btn" @click="router.push('/clients')">管理审计客户</button>
            <button type="button" class="hs-btn navy" @click="router.push('/projects')">进入审计项目列表</button>
          </div>
        </div>

        <div class="hs-grid-12">
          <div class="hs-card">
            <div class="hs-card-h">
              <h2>审计项目快捷入口（跨季度配置与管理中心）</h2>
              <button type="button" class="hs-link" @click="router.push('/projects')">全部项目</button>
            </div>
            <div v-if="!data.projects.length" class="hs-empty">暂无审计项目。<button type="button" class="hs-link" @click="router.push('/projects')">去新建</button></div>
            <div v-else class="hs-list">
              <div v-for="row in data.projects" :key="row.id" class="hs-row">
                <div>
                  <div class="hs-kicker">
                    <span>{{ row.bankName }}</span><span>·</span><span>{{ row.auditType }}</span><span>·</span><span class="mono">{{ row.no }}</span>
                  </div>
                  <div class="hs-title">{{ row.name }}</div>
                  <div class="hs-meta">
                    <span>PIC {{ row.lead }}</span>
                    <span>·</span>
                    <span>MIC {{ row.mic || '未记录' }}</span>
                    <span>·</span>
                    <span class="mono">任务 {{ taskCount(data, row.id) }} 期 / 累计借据 {{ debtCount(data, row.id) }} 笔</span>
                    <span>·</span>
                    <span :class="row.status === '执行中' ? 'hs-badge ok' : ''">{{ row.status }}</span>
                  </div>
                </div>
                <button type="button" class="hs-btn navy" @click="router.push('/projects/' + row.id + '/overview')">进入项目工作台</button>
              </div>
            </div>
          </div>

          <div class="hs-card">
            <div class="hs-card-h">
              <h2>当前实施中的审计任务</h2>
              <span class="hs-muted">独立季度作业单元</span>
            </div>
            <div v-if="!data.tasks.filter((item) => item.status !== '已归档').length" class="hs-empty">暂无实施中任务。</div>
            <div v-else class="hs-list">
              <div v-for="row in data.tasks.filter((item) => item.status !== '已归档')" :key="row.id" class="hs-row">
                <div>
                  <div class="hs-muted">{{ projectName(data, row.projectId) }}</div>
                  <div class="hs-title">{{ row.periodLabel }} · {{ row.name }}</div>
                  <div class="hs-meta mono">基准日 {{ row.benchmarkDate }} · 借据 {{ lockedCount(data, row.id) }}/{{ taskDebts(data, row.id) }} 已锁定</div>
                </div>
                <button type="button" class="hs-btn line" @click="router.push('/tasks/' + row.id + '/w5')">进入任务</button>
              </div>
            </div>
          </div>
        </div>

        <div class="hs-card">
          <div class="hs-card-h">
            <h2>我的待审阅与待复核借据队列</h2>
            <span class="hs-muted">点击直达对应季度任务下的三栏式借据审阅界面</span>
          </div>
          <div style="overflow-x:auto">
            <table class="hs-table">
              <thead>
                <tr>
                  <th>所属任务</th><th>借据编号</th><th>贷款客户</th><th class="num">余额 (万元)</th>
                  <th>银行分类</th><th>规则异常数</th><th>审阅状态</th><th></th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="!data.debts.filter((item) => !item.locked).length"><td colspan="8" class="hs-muted">暂无待审阅借据。</td></tr>
                <tr v-for="row in data.debts.filter((item) => !item.locked).slice(0, 6)" :key="row.id">
                  <td>{{ taskPeriod(data, row.taskId) }}</td>
                  <td class="mono">{{ row.debtNo }}</td>
                  <td>{{ row.customerName }}</td>
                  <td class="num">{{ row.balanceWan }}</td>
                  <td>{{ row.bankFiveTier }}</td>
                  <td class="num">{{ (row.rulesHit || []).length }}</td>
                  <td>{{ row.reviewStatus }}</td>
                  <td><button type="button" class="hs-link" @click="router.push('/tasks/' + row.taskId + '/debts?debt=' + row.id)">进入审阅</button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="hs-note">注意区分：<b>审计客户</b>指被审计银行或金融机构（平台最上层）；<b>贷款客户档案</b>指被审计银行的借款企业（位于具体季度任务内）。</div>
      </div>
    </template>
  </AsyncView>
</template>
