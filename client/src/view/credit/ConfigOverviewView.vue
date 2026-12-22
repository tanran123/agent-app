<script setup>
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  fetchAccounts, fetchConfigChanges, fetchConfigVersions, fetchKnowledgeEntries, fetchKnowledgeRefs, fetchMetrics, fetchProducts,
  fetchProject, fetchProjectConfigCheck, fetchProjectKnowledgeGaps, fetchProjectTasks, fetchRuleSets, fetchStandardFields
} from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";
import Drawer from "@/components/Drawer.vue";

const route = useRoute();
const router = useRouter();
const pane = ref("");
const detail = ref(null);
const load = async () => {
  const id = route.params.projectId;
  const [project, fields, accounts, metrics, rules, entries, refs, gaps, products, check, tasks, changes, versions] = await Promise.all([
    fetchProject(id), fetchStandardFields(id), fetchAccounts(id), fetchMetrics(id), fetchRuleSets(id),
    fetchKnowledgeEntries(id), fetchKnowledgeRefs(id), fetchProjectKnowledgeGaps(id), fetchProducts(id),
    fetchProjectConfigCheck(id), fetchProjectTasks(id), fetchConfigChanges(id), fetchConfigVersions(id)
  ]);
  return { project, fields, accounts, metrics, rules, entries, refs, gaps, products, check, tasks, changes, versions };
};

function pid() {
  return route.params.projectId;
}

function lib(section) {
  router.push("/projects/" + pid() + "/config/library?section=" + section);
}

function goProduct(id) {
  router.push("/projects/" + pid() + "/config/products" + (id ? "?product=" + encodeURIComponent(id) : ""));
}

function refStats(product, fields) {
  const enabled = new Set(fields.filter((row) => row.status === "启用").map((row) => row.key));
  const refs = product.refs || [];
  const valid = refs.filter((key) => enabled.has(key)).length;
  return { valid, all: refs.length, pending: refs.length - valid };
}

function cover(products, fields) {
  return products.reduce((acc, row) => {
    const stats = refStats(row, fields);
    acc.valid += stats.valid;
    acc.all += stats.all;
    acc.pending += stats.pending;
    return acc;
  }, { valid: 0, all: 0, pending: 0 });
}

function recent(changes) {
  return changes.slice(0, 5);
}
</script>

<template>
  <AsyncView :load="load">
    <template #default="{ data }">
      <div class="hs-stack tight">
        <div class="hs-page-h">
          <div>
            <h1>项目配置总览</h1>
            <p>{{ data.project.name }} · {{ data.project.no }} · {{ data.project.bankName }}</p>
          </div>
          <button type="button" class="hs-btn" @click="pane = 'versions'">版本记录</button>
        </div>
        <div class="hs-ov-kpis">
          <div><span>当前正式版本</span><b>{{ data.project.configVersion || '无历史版本' }}</b></div>
          <div><span>待发布修改</span><b>{{ data.check.pendingChanges }} 项</b></div>
          <div><span>可升级任务</span><b>{{ data.tasks.filter((row) => row.upgradeable).length }}</b></div>
        </div>
        <div class="hs-card">
          <div class="hs-card-h">
            <h2>01 公共配置库</h2>
            <button type="button" class="hs-link" @click="lib('info_items')">进入公共配置库 →</button>
          </div>
          <div class="hs-libtabs">
            <button type="button" @click="lib('info_items')">
              <span>审计信息项 →</span><b>{{ data.fields.length }}</b>
              <div class="hs-muted">数据标准与获取来源</div>
            </button>
            <button type="button" @click="lib('financial')">
              <span>财务信息项配置 →</span><b>{{ data.accounts.length + data.metrics.length }}</b>
              <div class="hs-muted">财务科目与指标公式</div>
            </button>
            <button type="button" @click="lib('rules')">
              <span>五级分类规则 →</span><b>{{ data.rules.rules.length }}</b>
              <div class="hs-muted">公式、AI 判断与结论</div>
            </button>
            <button type="button" @click="lib('knowledge')">
              <span>专业知识与依据 →</span><b>{{ data.entries.length + data.refs.length + data.gaps.length }}</b>
              <div class="hs-muted">专业知识、制度与缺口</div>
            </button>
          </div>
          <p class="hs-muted" style="padding: 0 16px 12px">财务定义与引用它的审计信息项分别统计，不能把两者相加当成清单字段数。</p>
        </div>
        <div class="hs-card">
          <div class="hs-card-h">
            <h2>02 信贷产品配置</h2>
            <button type="button" class="hs-link" @click="goProduct()">管理产品 →</button>
          </div>
          <div class="hs-ov-kpis" style="border: 0; border-bottom: 1px solid #E2E8F0">
            <div><span>启用产品</span><b>{{ data.products.filter((row) => row.status === '启用').length }}</b></div>
            <div><span>有效引用总数</span><b>{{ cover(data.products, data.fields).valid }}</b></div>
            <div><span>待核对引用</span><b>{{ cover(data.products, data.fields).pending }}</b></div>
          </div>
          <p class="hs-muted" style="padding: 8px 16px">按产品分别计数，同一个信息项被多个产品采用时会计入多次。</p>
          <table class="hs-table dense">
            <thead><tr><th>产品</th><th>有效引用 / 全部</th><th>状态</th><th>操作</th></tr></thead>
            <tbody>
              <tr v-if="!data.products.length"><td colspan="4" class="hs-muted">暂无信贷产品。</td></tr>
              <tr v-for="row in data.products" :key="row.id">
                <td>
                  <b>{{ row.name }}</b>
                  <div class="hs-muted">{{ row.code }}</div>
                </td>
                <td>{{ refStats(row, data.fields).valid }} / {{ refStats(row, data.fields).all }}</td>
                <td><span class="hs-badge" :class="row.status === '启用' ? 'ok' : 'warn'">{{ row.status }}</span></td>
                <td><button type="button" class="hs-link" @click="goProduct(row.id)">查看产品</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="hs-card">
          <div class="hs-card-h">
            <h2>最近修改</h2>
            <button type="button" class="hs-link" @click="lib('info_items')">前往公共配置库检查与发布 →</button>
          </div>
          <p v-if="!data.changes.length" class="hs-empty">暂无记录</p>
          <table v-else class="hs-table dense">
            <thead><tr><th>时间</th><th>模块</th><th>摘要</th><th>状态</th></tr></thead>
            <tbody>
              <tr v-for="row in recent(data.changes)" :key="row.id">
                <td>{{ row.at }}</td><td>{{ row.module }}</td><td>{{ row.summary }}</td><td>{{ row.status }}</td>
              </tr>
            </tbody>
          </table>
          <p class="hs-muted" style="padding: 8px 16px 12px">完整历史在公共配置库的「修改记录」。点击「前往公共配置库检查与发布」只进入配置页面，仍需主动检查和确认发布。</p>
        </div>
      </div>
      <Drawer :open="pane === 'versions'" title="版本记录" center @close="pane = ''; detail = null">
        <p class="hs-muted">历史版本保存的是发布当时的内容。旧记录若缺少完整快照，只能展示留存信息。</p>
        <p v-if="!data.versions.length" class="hs-empty">暂无正式版本。</p>
        <table v-else class="hs-table dense">
          <thead><tr><th>版本号</th><th>状态</th><th></th></tr></thead>
          <tbody>
            <tr v-for="row in data.versions" :key="row.id">
              <td>{{ row.version || row.id }}</td>
              <td>{{ row.status }}</td>
              <td><button type="button" class="hs-link" @click="detail = row">查看版本详情</button></td>
            </tr>
          </tbody>
        </table>
        <div v-if="detail" class="hs-detail" style="margin-top: 12px">
          <p>发布说明　{{ detail.note || '—' }}</p>
          <p class="hs-muted">发布时间　{{ detail.publishedAt || '—' }}</p>
        </div>
      </Drawer>
    </template>
  </AsyncView>
</template>
