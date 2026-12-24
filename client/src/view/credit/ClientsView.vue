<script setup>
import { ref } from "vue";
import { useRouter } from "vue-router";
import { createClient, fetchClients, removeClient, saveClient } from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";
import { askConfirm } from "@/utils/confirm";

const router = useRouter();
const view = ref(null);
const form = ref(null);
const error = ref("");
const keyword = ref("");
const page = ref(1);
const size = ref(10);
const sortKey = ref("name");
const sortAsc = ref(true);
const TYPES = ["国有银行", "股份制银行", "城商行", "农商行", "政策性银行", "金融租赁公司"];
const load = () => fetchClients();

function blank(row) {
  return {
    creating: !row,
    id: row ? row.id : "",
    code: row ? row.code : "",
    name: row ? row.name : "",
    shortName: row ? row.shortName : "",
    type: row ? row.type : "股份制银行",
    groupName: row ? row.groupName : "",
    profile: row ? row.profile : "",
    contact: row ? row.contact : "",
    phone: row ? row.phone : "",
    status: row ? row.status : "正常"
  };
}

async function save() {
  error.value = "";
  try {
    if (form.value.creating) await createClient(form.value);
    else await saveClient(form.value.id, form.value);
    form.value = null;
    keyword.value = "";
    page.value = 1;
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

async function remove(row) {
  error.value = "";
  if (row.projectCount) {
    error.value = "该客户已有 " + row.projectCount + " 个审计项目，无法删除。";
    return;
  }
  const ok = await askConfirm("确认删除审计客户「" + row.name + "」（" + row.code + "）？", {
    title: "删除审计客户", confirmText: "确认删除", danger: true
  });
  if (!ok) return;
  try {
    await removeClient(row.id);
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

function toggleSort(key) {
  if (sortKey.value === key) sortAsc.value = !sortAsc.value;
  else { sortKey.value = key; sortAsc.value = true; }
}

function arrow(key) {
  if (sortKey.value !== key) return "";
  return sortAsc.value ? " ↑" : " ↓";
}

function goProjects(row) {
  router.push({ path: "/projects", query: { client: row.id } });
}

function filtered(list) {
  const q = keyword.value.trim();
  if (!q) return list;
  return list.filter((row) => [row.name, row.code, row.shortName, row.type].join(" ").includes(q));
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

function setSize(n) {
  size.value = Number(n);
  page.value = 1;
}

function pages(list) {
  return Math.max(1, Math.ceil(filtered(list).length / size.value));
}
</script>

<template>
  <AsyncView ref="view" :load="load">
    <template #default="{ data }">
      <p v-if="error" class="notice danger">{{ error }}</p>
      <div class="clients-page">
        <div class="clients-head">
          <div>
            <h1>审计客户管理（被审计银行及金融机构）</h1>
            <p>平台最上层业务入口：维护被审计机构基本信息与项目归集；点击任一审计客户即可进入该机构的审计项目列表。</p>
          </div>
          <div class="clients-tools">
            <label class="clients-search">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3-3"/></svg>
              <input v-model="keyword" placeholder="搜索名称、简称、编码、类型..." @input="page = 1">
            </label>
            <button type="button" class="hs-btn navy" @click="form = blank()">＋ 新建审计客户</button>
          </div>
        </div>
        <form v-if="form" class="clients-form" @submit.prevent="save">
          <h2>{{ form.creating ? '新建审计客户' : '编辑审计客户' }}</h2>
          <div class="field"><label>审计客户全称 *</label><input v-model="form.name" required placeholder="如：东海城市商业银行股份有限公司"></div>
          <div class="field"><label>客户编码 *</label><input v-model="form.code" required placeholder="请输入客户编码"></div>
          <div class="field"><label>客户简称</label><input v-model="form.shortName" placeholder="如：东海城商行"></div>
          <div class="field"><label>机构类型</label>
            <select v-model="form.type">
              <option v-for="item in TYPES" :key="item">{{ item }}</option>
            </select>
          </div>
          <div class="field"><label>所属集团</label><input v-model="form.groupName" placeholder="如适用"></div>
          <div class="field"><label>业务联系人</label><input v-model="form.contact" placeholder="姓名及部门职务"></div>
          <div class="field" style="grid-column: 1 / -1"><label>机构基本情况</label><textarea v-model="form.profile" placeholder="资产规模、核心对公信贷业务特征" rows="3"></textarea></div>
          <p v-if="error" class="notice danger" style="grid-column: 1 / -1">{{ error }}</p>
          <div class="actions">
            <button type="button" class="hs-btn" @click="form = null">取消</button>
            <button type="submit" class="hs-btn navy">保存审计客户档案</button>
          </div>
        </form>
        <div class="clients-table">
          <div v-if="!filtered(data).length" class="hs-empty">
            {{ data.length ? '暂无匹配客户。' : '暂无审计客户。' }}
            <div v-if="!data.length" class="hs-actions" style="justify-content: center; margin-top: 12px">
              <button type="button" class="hs-btn navy" @click="form = blank()">＋ 新建审计客户</button>
            </div>
          </div>
          <table v-else class="hs-table">
            <thead>
              <tr>
                <th>
                  <button type="button" class="hs-link" @click="toggleSort('name')">审计客户名称{{ arrow('name') }}</button>
                  /
                  <button type="button" class="hs-link" @click="toggleSort('code')">编码{{ arrow('code') }}</button>
                </th>
                <th><button type="button" class="hs-link" @click="toggleSort('type')">机构类型{{ arrow('type') }}</button></th>
                <th class="num"><button type="button" class="hs-link" @click="toggleSort('projectCount')">已建项目数{{ arrow('projectCount') }}</button></th>
                <th class="num"><button type="button" class="hs-link" @click="toggleSort('executingProjectCount')">执行中项目{{ arrow('executingProjectCount') }}</button></th>
                <th><button type="button" class="hs-link" @click="toggleSort('latestProjectName')">最近审计项目{{ arrow('latestProjectName') }}</button></th>
                <th><button type="button" class="hs-link" @click="toggleSort('latestBenchmarkDate')">最近任务基准日{{ arrow('latestBenchmarkDate') }}</button></th>
                <th><button type="button" class="hs-link" @click="toggleSort('contact')">客户联系人{{ arrow('contact') }}</button></th>
                <th style="text-align: right">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in paged(data)" :key="row.id">
                <td>
                  <button type="button" class="name-btn" @click="goProjects(row)">
                    <span class="cell-strong">{{ row.name }}</span>
                    <span class="code-sub">{{ row.code }} · {{ row.shortName }}</span>
                  </button>
                </td>
                <td>{{ row.type }}</td>
                <td class="num">{{ row.projectCount }}</td>
                <td class="num exec">{{ row.executingProjectCount }}</td>
                <td>
                  <button v-if="row.latestProjectId" type="button" class="hs-link" @click="router.push('/projects/' + row.latestProjectId + '/overview')">{{ row.latestProjectName }}</button>
                  <span v-else class="hs-muted">尚未立项</span>
                </td>
                <td class="date-cell">{{ row.latestBenchmarkDate || '暂无已完成任务' }}</td>
                <td>{{ row.contact }}</td>
                <td class="row-actions">
                  <button type="button" class="hs-link" @click="router.push('/clients/' + row.id)">详情</button>
                  <button type="button" class="hs-link" @click="form = blank(row)">编辑</button>
                  <button type="button" class="hs-link danger" @click="remove(row)">删除</button>
                  <button type="button" class="hs-link" @click="goProjects(row)">查看项目列表 →</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="clients-pager">
          <span>{{ filtered(data).length ? '共 ' + filtered(data).length + ' 条' : '暂无匹配客户' }}</span>
          <select :value="size" @change="setSize($event.target.value)">
            <option :value="5">5 条/页</option>
            <option :value="10">10 条/页</option>
            <option :value="20">20 条/页</option>
            <option :value="50">50 条/页</option>
          </select>
          <button type="button" :disabled="page === 1" @click="page -= 1">上一页</button>
          <span>{{ page }} / {{ pages(data) }}</span>
          <button type="button" :disabled="page >= pages(data)" @click="page += 1">下一页</button>
        </div>
      </div>
    </template>
  </AsyncView>
</template>
