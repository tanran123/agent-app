<script setup>
import { ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { fetchDebtDetail, fetchTaskDebts } from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";

const route = useRoute();
const router = useRouter();
const view = ref(null);
const load = async () => {
  const taskId = String(route.params.taskId || "");
  const board = await fetchTaskDebts(taskId);
  const debts = Array.isArray(board) ? board : (board.debts || []);
  const debtId = String(route.query.debt || (debts[0] ? debts[0].id : ""));
  const detail = debtId ? await fetchDebtDetail(debtId) : null;
  return { debts, detail };
};

function open(id) {
  router.replace({ path: "/tasks/" + route.params.taskId + "/debts", query: { debt: id } });
}

watch(() => [route.params.taskId, route.query.debt].join("|"), () => {
  if (view.value) view.value.reload();
});
</script>

<template>
  <AsyncView ref="view" :load="load">
    <template #default="{ data }">
      <div class="hs-stack">
        <div class="hs-page-h">
          <div>
            <h1>逐笔画像</h1>
            <p class="hs-muted">全局队列进入兼容审阅。八维依次为还款履约与贷款状态、征信与外部融资风险、财务状况与偿债能力、贷款用途与项目经营风险、抵质押与第二还款来源、债务重组与还款安排调整、借款人及集团风险特征、五级分类标准与风险判断。</p>
          </div>
          <div class="hs-actions">
            <button type="button" class="hs-btn" @click="router.push('/')">返回工作台</button>
            <button v-if="data.detail" type="button" class="hs-btn navy" @click="router.push('/tasks/' + route.params.taskId + '/w5?debt=' + data.detail.debt.id)">进入新版借据审阅</button>
            <button type="button" class="hs-btn" @click="router.push('/tasks/' + route.params.taskId + '/w6')">转 AI 分析与审计判断</button>
          </div>
        </div>
        <div class="hs-card">
          <div class="table-toolbar">
            <span class="hs-muted">在审借据 {{ data.debts.length }} 笔</span>
          </div>
          <table class="hs-table">
            <thead><tr><th>借据编号</th><th>贷款客户</th><th>产品</th><th>银行分类</th><th>画像状态</th><th>审阅状态</th><th></th></tr></thead>
            <tbody>
              <tr v-if="!data.debts.length"><td colspan="7" class="hs-muted">暂无在审借据。请先在任务工作台导入清单。</td></tr>
              <tr v-for="row in data.debts" :key="row.id" class="clickable" @click="open(row.id)">
                <td class="mono">{{ row.debtNo }}</td>
                <td>{{ row.customerName }}</td>
                <td>{{ row.productName }}</td>
                <td>{{ row.bankFiveTier }}</td>
                <td>{{ row.profileStatus }}</td>
                <td>{{ row.reviewStatus }}</td>
                <td><button type="button" class="hs-link" @click.stop="open(row.id)">查看画像</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="data.detail" class="hs-card">
          <div class="hs-card-h">
            <h2>{{ data.detail.debt.debtNo }} · {{ data.detail.debt.customerName }}</h2>
            <span class="hs-muted">余额 {{ data.detail.debt.balanceWan }} 万元 · {{ data.detail.debt.bankFiveTier }} · {{ data.detail.debt.reviewStatus }}</span>
          </div>
          <div class="hs-card-b">
            <p>{{ data.detail.debt.conclusionBasis }}</p>
            <p class="hs-muted">建议 {{ data.detail.debt.suggestedClass }} · {{ data.detail.debt.suggestedStage }} · 画像 {{ data.detail.profile && data.detail.profile.profileStatus }}</p>
          </div>
          <table class="hs-table">
            <thead><tr><th>维度</th><th>状态</th><th>摘要</th></tr></thead>
            <tbody>
              <tr v-if="!((data.detail.profile && data.detail.profile.dimensions) || []).length"><td colspan="3" class="hs-muted">暂无八维画像。</td></tr>
              <tr v-for="dim in ((data.detail.profile && data.detail.profile.dimensions) || [])" :key="dim.code">
                <td>{{ dim.code }} {{ dim.title }}</td>
                <td>{{ dim.status }}</td>
                <td>{{ dim.summary }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </AsyncView>
</template>
