<script setup>
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { createProject, fetchClients, fetchProjects, removeProject, saveProject, setProjectStatus } from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";
import { askConfirm } from "@/utils/confirm";

const route = useRoute();
const router = useRouter();
const view = ref(null);
const clientId = computed(() => String(route.query.client || ""));
const form = ref(null);
const error = ref("");
const clients = ref([]);
const keyword = ref("");
const clientFilter = ref("");
const typeFilter = ref("");
const statusFilter = ref("");
const leadFilter = ref("");
const micFilter = ref("");
const startFrom = ref("");
const startTo = ref("");
const sortKey = ref("name");
const sortAsc = ref(false);
const mode = ref("card");
const detailId = ref("");
const page = ref(1);
const size = ref(10);
const load = async () => {
  const [projects, list] = await Promise.all([fetchProjects(), fetchClients()]);
  clients.value = list;
  return projects;
};

async function save() {
  error.value = "";
  try {
    if (form.value.id) {
      await saveProject(form.value.id, form.value);
      form.value = null;
      if (view.value) await view.value.reload();
      return;
    }
    const row = await createProject(form.value);
    form.value = null;
    if (row && row.id) router.push("/projects/" + row.id + "/overview");
    else if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

function enter(row) {
  if (row.status === "已关闭") {
    error.value = "已关闭项目不能进入任务，可查看或重新开启。";
    return;
  }
  router.push("/projects/" + row.id + "/overview");
}

async function toggleClose(row) {
  error.value = "";
  const closed = row.status === "已关闭";
  const next = closed ? "执行中" : "已关闭";
  const ok = await askConfirm("确认" + (closed ? "重新开启" : "关闭") + "项目「" + row.name + "」？", {
    title: closed ? "重新开启项目" : "关闭项目", confirmText: closed ? "确认开启" : "确认关闭"
  });
  if (!ok) return;
  try {
    await setProjectStatus(row.id, next);
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

async function remove(row) {
  error.value = "";
  if (row.taskCount) {
    error.value = "该项目已有审计任务，无法删除。";
    return;
  }
  const ok = await askConfirm("确认删除项目「" + row.name + "」（" + row.no + "）？", {
    title: "删除项目", confirmText: "确认删除", danger: true
  });
  if (!ok) return;
  try {
    await removeProject(row.id);
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

function resetFilters() {
  keyword.value = "";
  clientFilter.value = "";
  typeFilter.value = "";
  statusFilter.value = "";
  leadFilter.value = "";
  micFilter.value = "";
  startFrom.value = "";
  startTo.value = "";
  page.value = 1;
}

function toggleSort(key) {
  if (sortKey.value === key) sortAsc.value = !sortAsc.value;
  else { sortKey.value = key; sortAsc.value = true; }
}

function filtered(list) {
  const q = keyword.value.trim();
  const client = clientId.value || clientFilter.value;
  return list.filter((row) => {
    if (client && row.clientId !== client) return false;
    if (typeFilter.value && row.auditType !== typeFilter.value) return false;
    if (statusFilter.value && row.status !== statusFilter.value) return false;
    if (leadFilter.value && row.lead !== leadFilter.value) return false;
    if (micFilter.value && row.mic !== micFilter.value) return false;
    if (startFrom.value && String(row.start || "") < startFrom.value) return false;
    if (startTo.value && String(row.end || "") > startTo.value) return false;
    if (!q) return true;
    return [row.name, row.no, row.bankName, row.auditType, row.lead, row.mic, row.status].join(" ").includes(q);
  });
}

function sorted(list) {
  const rows = filtered(list).slice();
  rows.sort((a, b) => {
    const va = a[sortKey.value];
    const vb = b[sortKey.value];
    const cmp = typeof va === "number" || typeof vb === "number"
      ? Number(va || 0) - Number(vb || 0)
      : String(va || "").localeCompare(String(vb || ""), "zh");
    return sortAsc.value ? cmp : -cmp;
  });
  return rows;
}

function paged(list) {
  const rows = sorted(list);
  const start = (page.value - 1) * size.value;
  return rows.slice(start, start + size.value);
}

function clientName() {
  const row = clients.value.find((item) => item.id === clientId.value);
  return row ? row.name : "";
}

function blank(row, copy) {
  if (row) {
    return {
      id: copy ? "" : row.id,
      name: row.name,
      no: copy ? "" : row.no,
      clientId: row.clientId,
      auditType: row.auditType,
      lead: row.lead,
      mic: row.mic,
      institution: row.institution,
      scope: row.scope,
      start: row.start,
      end: row.end,
      status: row.status || "执行中",
      clientLocked: true,
      copy: !!copy
    };
  }
  return {
    id: "", name: "", no: "",
    clientId: clientId.value || (clients.value[0] ? clients.value[0].id : ""),
    auditType: "常规信贷审计", lead: "", mic: "", institution: "", scope: "", start: "", end: "",
    status: "执行中", clientLocked: !!clientId.value, copy: false
  };
}
</script>

<template>
  <AsyncView ref="view" :load="load">
    <template #default="{ data }">
      <p v-if="error" class="notice danger">{{ error }}</p>
      <div class="hs-stack">
        <div class="hs-page-h">
          <div>
            <button v-if="clientId" type="button" class="hs-link" @click="router.push('/clients')">← 返回全部审计客户</button>
            <h1>{{ clientId ? clientName() + ' · 审计项目列表' : '审计项目管理' }}</h1>
            <p class="hs-muted">搜索名称、编号、客户。复制只带入基本信息与团队，不复制历史任务和审计资料。</p>
          </div>
          <button type="button" class="hs-btn navy" @click="form = blank()">＋ 新建审计项目</button>
        </div>
        <div class="hs-card">
          <div class="table-toolbar hs-filters">
            <input v-model="keyword" class="hs-input" placeholder="搜索名称、编号、客户" @input="page = 1" />
            <select v-if="!clientId" v-model="clientFilter" @change="page = 1">
              <option value="">全部审计客户</option>
              <option v-for="item in clients" :key="item.id" :value="item.id">{{ item.name }}</option>
            </select>
            <select v-model="typeFilter" @change="page = 1">
              <option value="">全部类型</option>
              <option>常规信贷审计</option>
              <option>专项信贷审计</option>
              <option>年度审计</option>
              <option>风险管理审计</option>
            </select>
            <select v-model="statusFilter" @change="page = 1">
              <option value="">全部状态</option>
              <option>执行中</option>
              <option>已关闭</option>
            </select>
            <select v-model="leadFilter" @change="page = 1">
              <option value="">全部 PIC</option>
              <option v-for="item in [...new Set(data.map((row) => row.lead).filter(Boolean))]" :key="item" :value="item">{{ item }}</option>
            </select>
            <select v-model="micFilter" @change="page = 1">
              <option value="">全部 MIC</option>
              <option v-for="item in [...new Set(data.map((row) => row.mic).filter(Boolean))]" :key="item" :value="item">{{ item }}</option>
            </select>
            <input v-model="startFrom" class="hs-input" type="date" title="项目期间起" @change="page = 1" />
            <input v-model="startTo" class="hs-input" type="date" title="项目期间止" @change="page = 1" />
            <select v-model="sortKey">
              <option value="name">按名称</option>
              <option value="no">按编号</option>
              <option value="start">按日期</option>
              <option value="lead">按人员</option>
              <option value="taskCount">按任务数</option>
              <option value="debtCount">按累计借据</option>
            </select>
            <button type="button" class="hs-btn" @click="sortAsc = !sortAsc">{{ sortAsc ? '升序' : '降序' }}</button>
            <button type="button" class="hs-btn" @click="resetFilters">重置筛选</button>
            <span class="spacer"></span>
            <button type="button" class="hs-btn" :class="{ navy: mode === 'card' }" @click="mode = 'card'">卡片</button>
            <button type="button" class="hs-btn" :class="{ navy: mode === 'table' }" @click="mode = 'table'">表格</button>
          </div>
          <div v-if="!filtered(data).length" class="hs-empty">
            {{ data.length ? '没有匹配项目。' : '暂无审计项目。' }}
            <div v-if="!data.length" class="hs-actions" style="justify-content: center; margin-top: 12px">
              <button type="button" class="hs-btn navy" @click="form = blank()">＋ 新建审计项目</button>
            </div>
          </div>
          <div v-else-if="mode === 'card'" class="hs-list">
            <div v-for="row in paged(data)" :key="row.id" class="hs-row">
              <div>
                <div class="hs-kicker"><span>{{ row.bankName }}</span><span>·</span><span>{{ row.auditType }}</span><span>·</span><span class="mono">{{ row.no }}</span><span class="hs-badge" :class="row.status === '执行中' ? 'ok' : ''">{{ row.status }}</span></div>
                <div class="hs-title">{{ row.name }}</div>
                <div class="hs-muted">{{ row.scope }}</div>
                <div class="hs-meta">
                  <span>任务 {{ row.taskCount }} 期</span>
                  <span>累计借据 {{ row.debtCount || 0 }}</span>
                  <span>{{ row.start }} 至 {{ row.end }}</span>
                  <span>PIC {{ row.lead }}</span>
                  <span>MIC {{ row.mic || '未记录' }}</span>
                  <span>创建 {{ row.updatedAt || '未记录' }}</span>
                </div>
                <div v-if="detailId === row.id" class="kv" style="margin-top: 10px">
                  <div class="k">涉及机构</div><div>{{ row.institution || '—' }}</div>
                  <div class="k">审计范围</div><div>{{ row.scope || '—' }}</div>
                </div>
              </div>
              <div class="hs-actions">
                <button type="button" class="hs-link" @click="detailId = detailId === row.id ? '' : row.id">{{ detailId === row.id ? '收起' : '详情' }}</button>
                <button type="button" class="hs-link" @click="form = blank(row, false)">编辑</button>
                <button type="button" class="hs-link" @click="form = blank(row, true)">复制</button>
                <button type="button" class="hs-link" @click="toggleClose(row)">{{ row.status === '已关闭' ? '重新开启' : '关闭项目' }}</button>
                <button type="button" class="hs-link" @click="remove(row)">删除</button>
                <button type="button" class="hs-btn navy" @click="enter(row)">进入项目工作台 →</button>
              </div>
            </div>
          </div>
          <table v-else class="hs-table">
            <thead>
              <tr>
                <th><button type="button" class="hs-link" @click="toggleSort('name')">项目</button></th>
                <th>客户</th><th>类型</th><th>PIC</th><th>MIC</th><th>期间</th>
                <th class="num">任务</th><th class="num">借据</th><th>状态</th><th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in paged(data)" :key="row.id">
                <td>{{ row.name }}<div class="hs-muted mono">{{ row.no }}</div></td>
                <td>{{ row.bankName }}</td>
                <td>{{ row.auditType }}</td>
                <td>{{ row.lead }}</td>
                <td>{{ row.mic || '未记录' }}</td>
                <td>{{ row.start }} 至 {{ row.end }}</td>
                <td class="num">{{ row.taskCount }}</td>
                <td class="num">{{ row.debtCount || 0 }}</td>
                <td>{{ row.status }}</td>
                <td class="row-actions">
                  <button type="button" class="hs-link" @click="form = blank(row, false)">编辑</button>
                  <button type="button" class="hs-link" @click="form = blank(row, true)">复制</button>
                  <button type="button" class="hs-link" @click="toggleClose(row)">{{ row.status === '已关闭' ? '重开' : '关闭' }}</button>
                  <button type="button" class="hs-link" @click="remove(row)">删除</button>
                  <button type="button" class="hs-link" @click="enter(row)">进入</button>
                </td>
              </tr>
            </tbody>
          </table>
          <div v-if="filtered(data).length" class="hs-pager">
            <span>共 {{ filtered(data).length }} 条</span>
            <span class="spacer"></span>
            <button v-for="n in [5, 10, 20]" :key="n" type="button" :class="{ on: size === n }" @click="size = n; page = 1">{{ n }} 条</button>
            <button type="button" :disabled="page === 1" @click="page -= 1">上一页</button>
            <span>{{ page }} / {{ Math.max(1, Math.ceil(filtered(data).length / size)) }}</span>
            <button type="button" :disabled="page * size >= filtered(data).length" @click="page += 1">下一页</button>
          </div>
        </div>
        <div v-if="form" class="hs-card">
          <div class="hs-card-h"><h2>{{ form.id ? '编辑审计项目' : (form.copy ? '复制审计项目' : '新建审计项目') }}</h2></div>
          <div class="hs-card-b form-grid">
            <label class="field">归属审计客户 *
              <select v-model="form.clientId" :disabled="!!form.id || form.clientLocked">
                <option v-for="item in clients" :key="item.id" :value="item.id">{{ item.name }}</option>
              </select>
            </label>
            <label class="field">项目编号 *<input v-model="form.no" type="text" :disabled="!!form.id" /></label>
            <label class="field">审计项目名称 *<input v-model="form.name" type="text" /></label>
            <label class="field">审计类型 *
              <select v-model="form.auditType">
                <option>常规信贷审计</option>
                <option>专项信贷审计</option>
                <option>年度审计</option>
                <option>风险管理审计</option>
              </select>
            </label>
            <label class="field">项目 PIC *<input v-model="form.lead" type="text" /></label>
            <label class="field">项目 MIC *<input v-model="form.mic" type="text" /></label>
            <label class="field">涉及分支机构范围<input v-model="form.institution" type="text" /></label>
            <label class="field">开始日期 *<input v-model="form.start" type="date" /></label>
            <label class="field">预计结束日期 *<input v-model="form.end" type="date" /></label>
            <label class="field full">审计范围说明<textarea v-model="form.scope"></textarea></label>
            <div class="field full">
              <div class="hs-actions">
                <button type="button" class="hs-btn" @click="form = null">取消</button>
                <button type="button" class="hs-btn navy" @click="save">{{ form.id ? '保存修改' : '创建并进入项目工作台' }}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </AsyncView>
</template>
