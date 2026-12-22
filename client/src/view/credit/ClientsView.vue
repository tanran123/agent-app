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
const typeFilter = ref("");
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

function filtered(list) {
  return list.filter((row) => {
    const q = keyword.value.trim();
    const hit = !q || [row.name, row.code, row.shortName, row.type].join(" ").includes(q);
    return hit && (!typeFilter.value || row.type === typeFilter.value);
  });
}

function sorted(list) {
  const rows = filtered(list).slice();
  rows.sort((a, b) => {
    const va = String(a[sortKey.value] || "");
    const vb = String(b[sortKey.value] || "");
    const cmp = va.localeCompare(vb, "zh");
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
  size.value = n;
  page.value = 1;
}
</script>

<template>
  <AsyncView ref="view" :load="load">
    <template #default="{ data }">
      <p v-if="error" class="notice danger">{{ error }}</p>
      <div class="hs-stack">
        <div class="hs-page-h">
          <div>
            <h1>审计客户管理（被审计银行及金融机构）</h1>
            <p class="hs-muted">平台最上层业务入口：维护被审计机构基本信息与项目归集；点击任一审计客户即可进入该机构的审计项目列表。</p>
          </div>
          <div class="hs-actions">
            <input v-model="keyword" class="hs-input" placeholder="搜索名称、简称、编码、类型..." @input="page = 1" />
            <button type="button" class="hs-btn navy" @click="form = blank()">＋ 新建审计客户</button>
          </div>
        </div>
        <div v-if="form" class="hs-card">
          <div class="hs-card-h"><h2>{{ form.creating ? '新建审计客户' : '编辑审计客户' }}</h2></div>
          <div class="hs-card-b form-grid">
            <div class="field"><label>审计客户全称 *</label><input v-model="form.name" type="text"></div>
            <div class="field"><label>客户编码 *</label><input v-model="form.code" type="text"></div>
            <div class="field"><label>客户简称</label><input v-model="form.shortName" type="text"></div>
            <div class="field"><label>机构类型</label>
              <select v-model="form.type">
                <option v-for="item in TYPES" :key="item">{{ item }}</option>
              </select>
            </div>
            <div class="field"><label>所属集团</label><input v-model="form.groupName" type="text"></div>
            <div class="field"><label>业务联系人</label><input v-model="form.contact" type="text"></div>
            <div class="field full"><label>机构基本情况</label><textarea v-model="form.profile"></textarea></div>
            <p v-if="error" class="notice danger field full">{{ error }}</p>
            <div class="field full">
              <div class="hs-actions">
                <button type="button" class="hs-btn" @click="form = null">取消</button>
                <button type="button" class="hs-btn navy" @click="save">保存审计客户档案</button>
              </div>
            </div>
          </div>
        </div>
        <div class="hs-card">
          <div class="table-toolbar">
            <select v-model="typeFilter" @change="page = 1">
              <option value="">全部机构类型</option>
              <option v-for="item in TYPES" :key="item" :value="item">{{ item }}</option>
            </select>
            <span class="hs-muted">共 {{ filtered(data).length }} 条</span>
          </div>
          <div v-if="!filtered(data).length" class="hs-empty">
            {{ data.length ? '没有匹配客户。' : '暂无审计客户。' }}
            <div v-if="!data.length" class="hs-actions" style="justify-content: center; margin-top: 12px">
              <button type="button" class="hs-btn navy" @click="form = blank()">＋ 新建审计客户</button>
            </div>
          </div>
          <table v-else class="hs-table">
            <thead>
              <tr>
                <th><button type="button" class="hs-link" @click="toggleSort('name')">名称 / 编码 {{ sortKey === 'name' ? (sortAsc ? '↑' : '↓') : '↕' }}</button></th>
                <th>机构类型</th>
                <th class="num">已建项目数</th>
                <th class="num">执行中项目</th>
                <th>最近项目</th>
                <th>最近任务基准日</th>
                <th>联系人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in paged(data)" :key="row.id">
                <td><span class="cell-strong">{{ row.name }}</span><span class="cell-sub">{{ row.code }} · {{ row.shortName }}</span></td>
                <td>{{ row.type }}</td>
                <td class="num">{{ row.projectCount }}</td>
                <td class="num">{{ row.executingProjectCount }}</td>
                <td>
                  <button v-if="row.latestProjectId" type="button" class="hs-link" @click="router.push('/projects/' + row.latestProjectId + '/overview')">{{ row.latestProjectName }}</button>
                  <span v-else class="hs-muted">尚未立项</span>
                </td>
                <td>{{ row.latestBenchmarkDate || '暂无已完成任务' }}</td>
                <td>{{ row.contact }}</td>
                <td class="row-actions">
                  <button type="button" class="hs-link" @click="router.push('/clients/' + row.id)">详情</button>
                  <button type="button" class="hs-link" @click="form = blank(row)">编辑</button>
                  <button type="button" class="hs-link" @click="remove(row)">删除</button>
                  <button type="button" class="hs-link" @click="router.push({ path: '/projects', query: { client: row.id } })">查看项目列表</button>
                </td>
              </tr>
            </tbody>
          </table>
          <div class="hs-pager">
            <span>共 {{ filtered(data).length }} 条</span>
            <span class="spacer"></span>
            <button v-for="n in [5, 10, 20, 50]" :key="n" type="button" :class="{ on: size === n }" @click="setSize(n)">{{ n }} 条</button>
            <button type="button" :disabled="page === 1" @click="page -= 1">上一页</button>
            <span>{{ page }} / {{ Math.max(1, Math.ceil(filtered(data).length / size)) }}</span>
            <button type="button" :disabled="page * size >= filtered(data).length" @click="page += 1">下一页</button>
          </div>
        </div>
      </div>
    </template>
  </AsyncView>
</template>
