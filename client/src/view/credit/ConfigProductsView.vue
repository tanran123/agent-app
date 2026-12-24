<script setup>
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  createProduct, fetchConfigChanges, fetchConfigVersions, fetchProducts, fetchProject,
  fetchProjectConfigCheck, fetchProjectTasks, fetchStandardFields, removeProduct, saveProduct, toggleProduct
} from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";
import ConfigBar from "@/components/ConfigBar.vue";
import Drawer from "@/components/Drawer.vue";
import { askConfirm } from "@/utils/confirm";

const BASE_CATS = ["对公流动资金类", "对公固定资产与项目类", "对公贸易融资类", "表外与专项类"];
const route = useRoute();
const view = ref(null);
const error = ref("");
const keyword = ref("");
const category = ref("");
const status = ref("");
const page = ref(1);
const size = 6;
const marked = ref([]);
const extraCats = ref([]);
const pane = ref("");
const form = ref(null);
const refsForm = ref(null);
const inspect = ref(null);
const impact = ref(null);
const catName = ref("");
const refKw = ref("");
const refCat = ref("");
const refType = ref("");
const refPage = ref(1);
const refItem = ref(null);
const inheritId = ref("");
const assist = ref("");
let located = false;

const load = async () => {
  const id = route.params.projectId;
  const [project, products, fields, check, tasks, changes, versions] = await Promise.all([
    fetchProject(id), fetchProducts(id), fetchStandardFields(id), fetchProjectConfigCheck(id),
    fetchProjectTasks(id), fetchConfigChanges(id), fetchConfigVersions(id)
  ]);
  return { project, products, fields, check, tasks, changes, versions };
};

function pid() {
  return route.params.projectId;
}

function enabledKeys(fields) {
  return new Set(fields.filter((row) => row.status === "启用").map((row) => row.key));
}

function refStats(product, fields) {
  const enabled = enabledKeys(fields);
  const refs = product.refs || [];
  const valid = refs.filter((key) => enabled.has(key)).length;
  return { valid, all: refs.length, pending: refs.length - valid };
}

function cats(products) {
  return [...new Set([...BASE_CATS, ...extraCats.value, ...products.map((row) => row.category).filter(Boolean)])];
}

function filtered(products) {
  return products.filter((row) => {
    if (status.value && row.status !== status.value) return false;
    if (category.value && row.category !== category.value) return false;
    const q = keyword.value.trim();
    if (!q) return true;
    return [row.name, row.code, row.category].join(" ").includes(q);
  });
}

function paged(products) {
  const rows = filtered(products);
  const start = (page.value - 1) * size;
  return rows.slice(start, start + size);
}

function pages(products) {
  return Math.max(1, Math.ceil(filtered(products).length / size));
}

function fieldOf(fields, key) {
  return fields.find((row) => row.key === key);
}

function report(product, fields) {
  const stats = refStats(product, fields);
  const missing = !product.name || !product.category;
  return {
    product,
    missing,
    ...stats,
    blocked: missing || !stats.valid
  };
}

async function run(fn) {
  error.value = "";
  try {
    await fn();
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

function openCreate(copy) {
  form.value = {
    name: copy ? copy.name + "（副本）" : "",
    code: "",
    category: copy && copy.category ? copy.category : BASE_CATS[0],
    desc: copy ? (copy.desc || "") : "",
    templateId: copy ? copy.id : "",
    refs: copy ? (copy.refs || []).slice() : [],
    copying: !!copy
  };
  pane.value = "form";
}

function similar(products) {
  const name = String((form.value && form.value.name) || "").trim();
  if (!name || (form.value && form.value.id)) return [];
  return products.filter((row) => row.id !== (form.value && form.value.templateId) && (row.name.includes(name) || name.includes(row.name))).slice(0, 5);
}

function useAsTemplate(products, id) {
  if (!form.value) return;
  form.value.templateId = id;
  applyTemplate(products);
}

function openEdit(row) {
  form.value = { id: row.id, name: row.name, code: row.code, category: row.category, desc: row.desc || "" };
  pane.value = "form";
}

function applyTemplate(products) {
  const src = products.find((row) => row.id === form.value.templateId);
  if (!src || form.value.id) return;
  form.value.category = src.category;
  form.value.desc = src.desc || "";
  form.value.refs = (src.refs || []).slice();
}

async function saveForm(openRefs) {
  const body = form.value;
  if (!body) return;
  if (!String(body.name || "").trim() || !String(body.category || "").trim()) {
    error.value = "名称与类别必填。";
    return;
  }
  await run(async () => {
    if (body.id) {
      await saveProduct(pid(), body.id, { name: body.name, code: body.code, category: body.category, desc: body.desc });
      pane.value = "";
      form.value = null;
      return;
    }
    const created = await createProduct(pid(), {
      name: body.name, code: body.code, category: body.category, desc: body.desc, refs: body.refs || []
    });
    pane.value = "";
    form.value = null;
    if (openRefs) openRefsPane(created);
  });
}

function resetRefFilter() {
  refKw.value = "";
  refCat.value = "";
  refType.value = "";
  refPage.value = 1;
  refItem.value = null;
  inheritId.value = "";
}

function openRefsPane(row) {
  refsForm.value = { id: row.id, name: row.name, selected: (row.refs || []).slice(), enableAfterSave: false };
  resetRefFilter();
  pane.value = "refs";
}

function enabledItems(fields) {
  return fields.filter((row) => {
    if (row.status !== "启用") return false;
    if (refCat.value && row.category !== refCat.value) return false;
    if (refType.value && row.dataType !== refType.value) return false;
    const q = refKw.value.trim();
    if (!q) return true;
    return [row.name, row.key, row.desc, row.definition].join(" ").includes(q);
  });
}

function pagedItems(fields) {
  const rows = enabledItems(fields);
  return rows.slice((refPage.value - 1) * 20, refPage.value * 20);
}

function toggleKey(key) {
  const list = refsForm.value.selected;
  refsForm.value.selected = list.includes(key) ? list.filter((item) => item !== key) : list.concat(key);
}

function pickGroup(fields, cat) {
  const keys = enabledItems(fields).filter((row) => row.category === cat).map((row) => row.key);
  const set = new Set(refsForm.value.selected.concat(keys));
  refsForm.value.selected = [...set];
}

function inherit(products) {
  const src = products.find((row) => row.id === inheritId.value);
  if (!src) return;
  const set = new Set(refsForm.value.selected.concat(src.refs || []));
  refsForm.value.selected = [...set];
}

function clearRefFilter() {
  refKw.value = "";
  refCat.value = "";
  refType.value = "";
  refPage.value = 1;
}

function itemPages(fields) {
  return Math.max(1, Math.ceil(enabledItems(fields).length / 20));
}

function neededItems(fields) {
  return fields.filter((row) => row.status === "启用" && Array.isArray(row.refsRules) && row.refsRules.length);
}

function missingNeeded(fields) {
  if (!refsForm.value) return [];
  const picked = new Set(refsForm.value.selected);
  return neededItems(fields).filter((row) => !picked.has(row.key));
}

function fillNeeded(fields) {
  const keys = missingNeeded(fields).map((row) => row.key);
  refsForm.value.selected = [...new Set(refsForm.value.selected.concat(keys))];
}

function selectedGroups(fields) {
  if (!refsForm.value) return [];
  const map = new Map();
  for (const key of refsForm.value.selected) {
    const row = fieldOf(fields, key);
    const cat = (row && row.category) || "未分组";
    if (!map.has(cat)) map.set(cat, []);
    map.get(cat).push(key);
  }
  return [...map.entries()];
}

async function saveRefs(products, fields) {
  const body = refsForm.value;
  if (body.batchIds) {
    if (!body.previewed) {
      body.previewed = true;
      return;
    }
    const rows = preview(products, fields);
    if (rows.some((row) => row.empty)) {
      error.value = "有产品将没有有效引用，已阻止保存。";
      return;
    }
    await run(async () => {
      for (const row of rows) await saveProduct(pid(), row.id, { refs: row.next });
      pane.value = "";
      refsForm.value = null;
      marked.value = [];
    });
    return;
  }
  await run(async () => {
    await saveProduct(pid(), body.id, { refs: body.selected, enableAfterSave: body.enableAfterSave });
    pane.value = "";
    refsForm.value = null;
  });
}

async function toggle(row) {
  if (row.status === "启用") {
    const ok = await askConfirm("确认停用产品「" + row.name + "」？正式变更随项目统一发布。", { title: "停用产品", confirmText: "确认停用" });
    if (!ok) return;
  }
  await run(() => toggleProduct(pid(), row.id));
}

function copy(row) {
  openCreate(row);
}

async function drop(row) {
  const ok = await askConfirm("删除将同时移除该产品的引用关系。启用产品需先停用。", { title: "删除产品", confirmText: "确认删除" });
  if (!ok) return;
  await run(() => removeProduct(pid(), row.id));
}

function allFiltered(products) {
  marked.value = filtered(products).map((row) => row.id);
}

function pageChecked(products) {
  const rows = paged(products);
  return rows.length && rows.every((row) => marked.value.includes(row.id));
}

function togglePage(products, on) {
  const ids = paged(products).map((row) => row.id);
  marked.value = on ? [...new Set(marked.value.concat(ids))] : marked.value.filter((id) => !ids.includes(id));
}

function toggleMark(id, on) {
  marked.value = on ? marked.value.concat(id) : marked.value.filter((item) => item !== id);
}

function openBatch(products) {
  refsForm.value = {
    id: "",
    name: "已选 " + marked.value.length + " 个产品",
    selected: [],
    enableAfterSave: false,
    batchIds: marked.value.slice(),
    mode: "追加",
    names: products.filter((row) => marked.value.includes(row.id)).map((row) => row.name),
    previewed: false
  };
  resetRefFilter();
  pane.value = "refs";
}

function preview(products, fields) {
  const body = refsForm.value;
  if (!body || !body.batchIds) return [];
  const enabled = enabledKeys(fields);
  return products.filter((row) => body.batchIds.includes(row.id)).map((row) => {
    const current = row.refs || [];
    let next = current.slice();
    if (body.mode === "追加") next = [...new Set(current.concat(body.selected))];
    if (body.mode === "移除") next = current.filter((key) => !body.selected.includes(key));
    if (body.mode === "替换") next = body.selected.slice();
    const valid = next.filter((key) => enabled.has(key)).length;
    const added = next.filter((key) => !current.includes(key)).length;
    const removed = current.filter((key) => !next.includes(key)).length;
    return { id: row.id, name: row.name, before: current.length, added, removed, valid, next, empty: !valid };
  });
}

async function batchStatus(products, on) {
  const rows = products.filter((row) => marked.value.includes(row.id));
  if (on) {
    const bad = rows.filter((row) => !(row.refs || []).length);
    if (bad.length) {
      error.value = "缺少有效引用的产品时整批不修改。";
      return;
    }
  }
  await run(async () => {
    for (const row of rows) {
      if (on && row.status !== "启用") await toggleProduct(pid(), row.id);
      if (!on && row.status === "启用") await toggleProduct(pid(), row.id);
    }
  });
}

function addCat() {
  const name = catName.value.trim();
  if (!name) return;
  if (extraCats.value.includes(name) || BASE_CATS.includes(name)) {
    error.value = "同名不可重复。";
    return;
  }
  extraCats.value = extraCats.value.concat(name);
  catName.value = "";
}

function dropCat(name, products) {
  if (products.some((row) => row.category === name)) {
    error.value = "正在使用的类别不能删除。";
    return;
  }
  extraCats.value = extraCats.value.filter((item) => item !== name);
}

const inspectRows = computed(() => inspect.value || []);

function locate(products) {
  const id = String(route.query.product || "");
  if (!id || located) return;
  const idx = filtered(products).findIndex((row) => row.id === id);
  if (idx >= 0) page.value = Math.floor(idx / size) + 1;
  located = true;
}

watch(() => route.query.product, () => { located = false; });
</script>

<template>
  <AsyncView ref="view" :load="load">
    <template #default="{ data }">
      <p v-if="error" class="notice danger">{{ error }}</p>
      <p v-if="assist" class="hs-note">{{ assist }}</p>
      <div class="hs-stack tight">
        <div class="hs-page-h">
          <div>
            <h1>信贷产品配置</h1>
            <p class="hs-muted">与公共配置库共用项目版本。产品只引用公共定义，移除引用不会删除公共信息项。</p>
          </div>
          <div class="hs-actions">
            <button type="button" class="hs-btn" @click="pane = 'cats'">类别字典</button>
            <button type="button" class="hs-btn" @click="inspect = data.products.map((row) => report(row, data.fields)); pane = 'check'">完整性检查</button>
            <button type="button" class="hs-btn" @click="impact = data.products; pane = 'impact'">影响分析</button>
            <button type="button" class="hs-btn navy" @click="openCreate()">＋ 新建产品</button>
          </div>
        </div>
        <ConfigBar
          :project="data.project"
          :check="data.check"
          :changes="data.changes"
          :versions="data.versions"
          :tasks="data.tasks"
          :project-id="pid()"
          @published="view && view.reload()"
        />
        {{ locate(data.products) }}
        <div class="hs-filters pad">
          <input v-model="keyword" placeholder="搜索名称、编码、类别" @input="page = 1">
          <select v-model="category" @change="page = 1">
            <option value="">全部类别</option>
            <option v-for="item in cats(data.products)" :key="item">{{ item }}</option>
          </select>
          <select v-model="status" @change="page = 1">
            <option value="">全部状态</option>
            <option>启用</option>
            <option>停用</option>
          </select>
          <button type="button" class="hs-link" @click="keyword = ''; category = ''; status = ''; page = 1">清除筛选</button>
          <span class="hs-muted">共 {{ filtered(data.products).length }} 个产品</span>
        </div>
        <div class="hs-note">
          已选 {{ marked.length }} 个产品
          <button type="button" class="hs-link" @click="allFiltered(data.products)">全选筛选结果</button>
          <button type="button" class="hs-link" @click="marked = []">清空</button>
          <button type="button" class="hs-btn" :disabled="!marked.length" @click="openBatch(data.products)">批量配置引用</button>
          <button type="button" class="hs-btn" :disabled="!marked.length" @click="batchStatus(data.products, true)">批量启用</button>
          <button type="button" class="hs-btn" :disabled="!marked.length" @click="batchStatus(data.products, false)">批量停用</button>
        </div>
        <div class="hs-card">
          <div v-if="!filtered(data.products).length" class="hs-empty">
            {{ data.products.length ? '没有匹配产品。' : '暂无信贷产品。新产品初始停用，编码可空自动生成。' }}
            <div v-if="!data.products.length" class="hs-actions" style="justify-content: center; margin-top: 12px">
              <button type="button" class="hs-btn navy" @click="openCreate()">＋ 新建产品</button>
            </div>
          </div>
          <table v-else class="hs-table dense">
            <thead>
              <tr>
                <th>
                  <input type="checkbox" :checked="pageChecked(data.products)" @change="togglePage(data.products, $event.target.checked)">
                </th>
                <th>产品名称 / 编码</th>
                <th>产品类别</th>
                <th>引用信息项</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in paged(data.products)" :key="row.id" :class="{ on: route.query.product === row.id }">
                <td><input type="checkbox" :checked="marked.includes(row.id)" @change="toggleMark(row.id, $event.target.checked)"></td>
                <td>
                  <b>{{ row.name }}</b>
                  <div class="hs-muted">{{ row.code }}</div>
                </td>
                <td>{{ row.category }}</td>
                <td>
                  <button type="button" class="hs-link" @click="inspect = [report(row, data.fields)]; pane = 'check'">
                    {{ refStats(row, data.fields).valid }} 条有效
                    <span v-if="refStats(row, data.fields).pending"> · {{ refStats(row, data.fields).pending }} 条失效</span>
                  </button>
                </td>
                <td><span class="hs-badge" :class="row.status === '启用' ? 'ok' : 'warn'">{{ row.status }}</span></td>
                <td>
                  <div class="hs-actions">
                    <button type="button" class="hs-link" @click="openRefsPane(row)">引用配置</button>
                    <button type="button" class="hs-link" @click="openEdit(row)">编辑</button>
                    <button type="button" class="hs-link" @click="copy(row)">复制</button>
                    <button type="button" class="hs-link" @click="inspect = [report(row, data.fields)]; pane = 'check'">检查</button>
                    <button type="button" class="hs-link" @click="toggle(row)">{{ row.status === '启用' ? '停用' : '启用' }}</button>
                    <button type="button" class="hs-link" @click="drop(row)">删除</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <div class="hs-pager">
            <button type="button" :disabled="page <= 1" @click="page -= 1">上一页</button>
            <span>{{ page }} / {{ pages(data.products) }}</span>
            <button type="button" :disabled="page >= pages(data.products)" @click="page += 1">下一页</button>
          </div>
        </div>
      </div>

      <Drawer :open="pane === 'form'" :title="form && form.id ? '编辑产品' : (form && form.copying ? '复制产品' : '新建信贷产品')" :center="false" side product @close="pane = ''; form = null">
        <p v-if="error" class="notice danger">{{ error }}</p>
        <div v-if="form" class="form-grid">
          <div v-if="!form.id" class="field full"><label>沿用已有产品配置（选填）</label>
            <select v-model="form.templateId" @change="applyTemplate(data.products)">
              <option value="">从空白开始</option>
              <option v-for="row in data.products" :key="row.id" :value="row.id">{{ row.name }} · {{ (row.refs || []).length }} 条引用</option>
            </select>
          </div>
          <div class="field"><label>产品名称 *</label><input v-model="form.name"></div>
          <div class="field"><label>产品编码</label><input v-model="form.code" :disabled="!!form.id" placeholder="可空自动生成"></div>
          <div class="field full"><label>产品类别 *</label>
            <select v-model="form.category">
              <option v-for="item in cats(data.products)" :key="item">{{ item }}</option>
            </select>
          </div>
          <div class="field full"><label>产品说明</label><textarea v-model="form.desc" rows="3"></textarea></div>
          <div v-if="similar(data.products).length" class="field full">
            <span class="hs-muted">相似产品</span>
            <div v-for="row in similar(data.products)" :key="row.id" class="hs-ii-row">
              <div>{{ row.name }} · {{ row.code }}</div>
              <button type="button" class="hs-link" @click="useAsTemplate(data.products, row.id)">用作模板</button>
            </div>
          </div>
        </div>
        <template #footer>
          <button type="button" class="hs-btn" @click="pane = ''; form = null">取消</button>
          <button v-if="form && !form.id" type="button" class="hs-btn navy" @click="saveForm(true)">创建并配置引用</button>
          <button type="button" class="hs-btn navy" @click="saveForm(false)">{{ form && form.id ? '保存修改' : '确认保存' }}</button>
        </template>
      </Drawer>

      <Drawer :open="pane === 'refs'" :title="(refsForm && refsForm.batchIds ? '批量配置引用' : '引用配置') + ' · ' + (refsForm && refsForm.name || '')" center pick @close="pane = ''; refsForm = null">
        <p v-if="error" class="notice danger">{{ error }}</p>
        <p class="hs-muted">只列出启用项。保存后至少保留一条有效引用。停用产品可勾选保存后启用。</p>
        <div v-if="refsForm && refsForm.batchIds" class="hs-actions" style="margin-bottom: 8px">
          <button type="button" class="hs-btn" :class="{ navy: refsForm.mode === '追加' }" @click="refsForm.mode = '追加'; refsForm.previewed = false">追加</button>
          <button type="button" class="hs-btn" :class="{ navy: refsForm.mode === '移除' }" @click="refsForm.mode = '移除'; refsForm.previewed = false">移除</button>
          <button type="button" class="hs-btn" :class="{ navy: refsForm.mode === '替换' }" @click="refsForm.mode = '替换'; refsForm.previewed = false">替换</button>
          <span class="hs-muted">{{ refsForm.mode === '追加' ? '保留已有引用，补入所选项' : refsForm.mode === '移除' ? '仅解除所选引用，其他项保留' : '所选集合覆盖原有全部引用' }}</span>
        </div>
        <table v-if="refsForm && refsForm.batchIds && refsForm.previewed" class="hs-table dense">
          <thead><tr><th>产品</th><th>原有</th><th>新增</th><th>移除</th><th>保存后有效</th></tr></thead>
          <tbody>
            <tr v-for="row in preview(data.products, data.fields)" :key="row.id">
              <td>{{ row.name }}</td><td>{{ row.before }}</td><td>{{ row.added }}</td><td>{{ row.removed }}</td>
              <td>{{ row.empty ? '将无有效引用' : row.valid }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="refsForm && !refItem" class="hs-ii3" style="grid-template-columns: 1.65fr 1fr">
          <section>
            <div class="hs-pane-h">可选项 · {{ enabledItems(data.fields).length }}</div>
            <div v-if="missingNeeded(data.fields).length" class="hs-note">
              规则还缺 {{ missingNeeded(data.fields).length }} 个可用信息项。
              <button type="button" class="hs-link" @click="fillNeeded(data.fields)">补齐可用项</button>
            </div>
            <div class="hs-filters pad">
              <input v-model="refKw" placeholder="搜索名称、编码或业务口径" @input="refPage = 1">
              <select v-model="refCat" @change="refPage = 1">
                <option value="">全部维度</option>
                <option v-for="item in [...new Set(data.fields.map((row) => row.category).filter(Boolean))]" :key="item">{{ item }}</option>
              </select>
              <select v-model="refType" @change="refPage = 1">
                <option value="">数据类型</option>
                <option v-for="item in [...new Set(data.fields.map((row) => row.dataType).filter(Boolean))]" :key="item">{{ item }}</option>
              </select>
              <button type="button" class="hs-link" @click="clearRefFilter">清除筛选</button>
            </div>
            <div class="hs-actions" style="padding: 8px 16px">
              <button type="button" class="hs-link" @click="refsForm.selected = [...new Set(refsForm.selected.concat(enabledItems(data.fields).map((row) => row.key)))]">全选筛选结果</button>
              <button type="button" class="hs-link" @click="refsForm.selected = refsForm.selected.filter((key) => !enabledItems(data.fields).some((row) => row.key === key))">取消筛选结果</button>
              <button type="button" class="hs-link" @click="pickGroup(data.fields, refCat)" :disabled="!refCat">整组选择维度</button>
            </div>
            <div v-for="row in pagedItems(data.fields)" :key="row.key" class="hs-ii-row" :class="{ on: refsForm.selected.includes(row.key) }">
              <input type="checkbox" :checked="refsForm.selected.includes(row.key)" @click.stop @change="toggleKey(row.key)">
              <button type="button" @click="refItem = row">
                <div class="li-title">{{ row.name }}</div>
                <div class="li-code">{{ row.key }} · {{ row.category }}</div>
                <div class="li-desc">{{ row.dataType }}</div>
              </button>
            </div>
            <div class="hs-pager">
              <button type="button" :disabled="refPage <= 1" @click="refPage -= 1">上一页</button>
              <span>{{ refPage }} / {{ itemPages(data.fields) }}</span>
              <button type="button" :disabled="refPage >= itemPages(data.fields)" @click="refPage += 1">下一页</button>
            </div>
          </section>
          <article>
            <div class="hs-pane-h">
              已选 {{ refsForm.selected.length }}
              <button type="button" class="hs-link" @click="refsForm.selected = []">清空</button>
            </div>
            <div class="hs-actions" style="padding: 12px 16px">
              <select v-model="inheritId">
                <option value="">从其他产品继承</option>
                <option v-for="row in data.products.filter((item) => item.id !== refsForm.id)" :key="row.id" :value="row.id">{{ row.name }}</option>
              </select>
              <button type="button" class="hs-btn" :disabled="!inheritId" @click="inherit(data.products)">合并可用引用</button>
            </div>
            <template v-for="group in selectedGroups(data.fields)" :key="group[0]">
              <div class="hs-sec">{{ group[0] }}</div>
              <div v-for="key in group[1]" :key="key" class="hs-ii-row">
                <button type="button" @click="refItem = fieldOf(data.fields, key)">
                  <div class="li-title">
                    {{ (fieldOf(data.fields, key) && fieldOf(data.fields, key).name) || key }}
                    <span class="hs-link" @click.stop="toggleKey(key)">移除</span>
                  </div>
                  <div class="li-code">{{ key }} · {{ (fieldOf(data.fields, key) && fieldOf(data.fields, key).status) || '失效' }}</div>
                </button>
              </div>
            </template>
            <p v-if="!refsForm.selected.length" class="hs-muted" style="padding: 12px 16px">还没有引用。至少保留一条有效引用后再保存。</p>
            <label class="hs-muted" style="display:flex;gap:8px;align-items:center;padding:12px 16px">
              <input type="checkbox" v-model="refsForm.enableAfterSave"> 保存引用后启用该产品
            </label>
          </article>
        </div>
        <div v-else-if="refItem">
          <button type="button" class="hs-link" @click="refItem = null">返回引用配置</button>
          <h3>{{ refItem.name }}</h3>
          <p>{{ refItem.key }} · {{ refItem.category }} · {{ refItem.status }}</p>
          <p class="hs-muted">{{ refItem.desc || refItem.definition || '—' }}</p>
          <p>获取方式 {{ refItem.source }} · 数据标准 {{ refItem.dataType }} {{ refItem.unit }}</p>
        </div>
        <template #footer>
          <button type="button" class="hs-btn" @click="pane = ''; refsForm = null">取消</button>
          <button type="button" class="hs-btn navy" @click="saveRefs(data.products, data.fields)">{{ refsForm && refsForm.batchIds && !refsForm.previewed ? '预览变更' : (refsForm && refsForm.batchIds ? '确认保存' : '保存引用') }}</button>
        </template>
      </Drawer>

      <Drawer :open="pane === 'cats'" title="产品类别字典" center @close="pane = ''">
        <p class="hs-muted">同名不可重复。改名同步更新当前产品，不修改历史快照。正在使用的类别不能删除。</p>
        <table class="hs-table dense">
          <thead><tr><th>类别</th><th>使用产品数</th><th></th></tr></thead>
          <tbody>
            <tr v-for="item in cats(data.products)" :key="item">
              <td>{{ item }}</td>
              <td>{{ data.products.filter((row) => row.category === item).length }}</td>
              <td><button type="button" class="hs-link" @click="dropCat(item, data.products)">删除</button></td>
            </tr>
          </tbody>
        </table>
        <div class="hs-actions" style="margin-top: 12px">
          <input v-model="catName" placeholder="新类别">
          <button type="button" class="hs-btn navy" @click="addCat">新增</button>
        </div>
      </Drawer>

      <Drawer :open="pane === 'check'" title="产品配置完整性检查" center @close="pane = ''; inspect = null">
        <p class="hs-muted">具备一个有效引用只表示达到启用的最低要求，仍可能缺少其他规则输入。</p>
        <table class="hs-table dense">
          <thead><tr><th>产品</th><th>基本信息</th><th>有效引用</th><th>失效引用</th></tr></thead>
          <tbody>
            <tr v-for="row in inspectRows" :key="row.product.id">
              <td>{{ row.product.name }}</td>
              <td>{{ row.missing ? '缺名称或类别' : '已填' }}</td>
              <td>{{ row.valid }}</td>
              <td>{{ row.pending }}</td>
            </tr>
          </tbody>
        </table>
        <template #footer>
          <button type="button" class="hs-btn" @click="pane = ''">关闭</button>
          <button v-if="inspectRows.length === 1" type="button" class="hs-btn navy" @click="openRefsPane(inspectRows[0].product)">调整引用</button>
        </template>
      </Drawer>

      <Drawer :open="pane === 'impact'" title="影响分析" center @close="pane = ''; impact = null">
        <p class="hs-muted">用于判断修改前后哪些对象需要关注。历史任务是否更新另看任务版本。</p>
        <table class="hs-table dense">
          <thead><tr><th>产品</th><th>引用信息项</th><th>任务</th></tr></thead>
          <tbody>
            <tr v-for="row in (impact || [])" :key="row.id">
              <td>{{ row.name }}</td>
              <td>{{ (row.refs || []).length }}</td>
              <td>{{ data.tasks.length }} 个项目任务（版本各自锁定）</td>
            </tr>
          </tbody>
        </table>
      </Drawer>
    </template>
  </AsyncView>
</template>
