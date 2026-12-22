<script setup>
import { reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { createAuditTask, fetchConfigVersions, fetchProject, fetchProjectTasks, removeAuditTask, saveAuditTask, upgradeAuditTask } from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";
import Drawer from "@/components/Drawer.vue";
import { askConfirm } from "@/utils/confirm";

const route = useRoute();
const router = useRouter();
const view = ref(null);
const error = ref("");
const form = ref(null);
const moreId = ref("");
const upgradeOpen = ref(false);
const card = ref(false);
const page = ref(1);
const size = ref(10);
const q = reactive({ k: "", y: "", s: "", p: "", m: "" });

const load = async () => {
  const id = route.params.projectId;
  const [project, tasks, versions] = await Promise.all([fetchProject(id), fetchProjectTasks(id), fetchConfigVersions(id)]);
  return { project, tasks, versions };
};

const blank = (project) => ({
  no: "", name: "", periodLabel: "", benchmarkDate: "", objective: "",
  lead: project.lead || "", mic: project.mic || "", configVersion: project.configVersion || ""
});

function yearOf(row) {
  return String(row.benchmarkDate || "").slice(0, 4);
}

function bucket(row) {
  return row.status === "已完成" || row.status === "已归档" ? "已完成" : "准备中";
}

function filtered(tasks) {
  return tasks.filter((row) => {
    const key = (q.k || "").trim().toLowerCase();
    if (key && !(row.name || "").toLowerCase().includes(key) && !(row.id || "").toLowerCase().includes(key)) return false;
    if (q.y && yearOf(row) !== q.y) return false;
    if (q.s && bucket(row) !== q.s) return false;
    if (q.p && row.lead !== q.p) return false;
    if (q.m && (row.mic || "") !== q.m) return false;
    return true;
  });
}

function uniq(list) {
  return [...new Set(list.filter(Boolean))];
}

function clearFilter() {
  q.k = ""; q.y = ""; q.s = ""; q.p = ""; q.m = "";
  page.value = 1;
}

function setStat(s) {
  q.s = s;
  page.value = 1;
}

function setSize(n) {
  size.value = n;
  page.value = 1;
}

function pct(row) {
  if (!row.debtCount) return 0;
  return Math.round((row.reviewedCount / row.debtCount) * 100);
}

async function submit(enter) {
  error.value = "";
  try {
    const body = form.value;
    if (body.id) {
      await saveAuditTask(body.id, {
        name: body.name, periodLabel: body.periodLabel, benchmarkDate: body.benchmarkDate,
        objective: body.objective, lead: body.lead, mic: body.mic, status: body.status
      });
      form.value = null;
      if (view.value) await view.value.reload();
      return;
    }
    const row = await createAuditTask(route.params.projectId, {
      no: body.no, name: body.name, periodLabel: body.periodLabel, benchmarkDate: body.benchmarkDate,
      objective: body.objective, lead: body.lead, mic: body.mic, configVersion: body.configVersion
    });
    form.value = null;
    if (enter && row && row.id) {
      router.push("/tasks/" + row.id + "/w5");
      return;
    }
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

async function markDone(row) {
  moreId.value = "";
  const done = row.status === "已完成" || row.status === "已归档";
  const ok = await askConfirm(done ? "确认重新开启？" : "确认完成任务并锁定版本？", {
    title: done ? "重新开启任务" : "完成任务", confirmText: done ? "确认开启" : "确认完成"
  });
  if (!ok) return;
  error.value = "";
  try {
    await saveAuditTask(row.id, { ...row, status: done ? "准备中" : "已完成" });
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

async function upgrade(row) {
  const ok = await askConfirm("确认更新任务使用的配置？升级后需重新核对 " + (row.debtCount || 0) + " 笔借据。保留原始资料与历史版本。", {
    title: "升级配置版本", confirmText: "确认升级"
  });
  if (!ok) return;
  error.value = "";
  try {
    await upgradeAuditTask(row.id);
    upgradeOpen.value = false;
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

async function remove(row) {
  moreId.value = "";
  if (row.debtCount) {
    error.value = "存在在审借据，不能删除";
    return;
  }
  const ok = await askConfirm("确认删除无业务数据的任务？", { title: "删除任务", confirmText: "确认删除", danger: true });
  if (!ok) return;
  error.value = "";
  try {
    await removeAuditTask(row.id);
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

function csv(tasks) {
  const header = ["编号", "名称", "基准日", "PIC", "MIC", "配置版本", "状态"];
  const lines = [header.join(",")].concat(tasks.map((row) => [row.id, row.name, row.benchmarkDate, row.lead, row.mic, row.configVersion, row.status].join(",")));
  const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "审计任务清单.csv";
  a.click();
}
</script>

<template>
  <AsyncView ref="view" :load="load">
    <template #default="{ data }">
      <div class="hs-stack tight">
        <div class="hs-page-h">
          <h1>审计任务</h1>
          <div class="hs-actions">
            <button type="button" class="hs-btn" @click="csv(data.tasks)">导出任务清单</button>
            <button type="button" class="hs-btn navy" @click="form = blank(data.project)">＋ 新建审计任务</button>
          </div>
        </div>
        <div class="hs-stats3">
          <button type="button" :class="{ on: !q.s }" @click="setStat('')">全部任务 <b>{{ data.tasks.length }}</b></button>
          <button type="button" :class="{ on: q.s === '准备中' }" @click="setStat('准备中')">准备中 <b>{{ data.tasks.filter((row) => bucket(row) === '准备中').length }}</b></button>
          <button type="button" :class="{ on: q.s === '已完成' }" @click="setStat('已完成')">已完成 <b>{{ data.tasks.filter((row) => bucket(row) === '已完成').length }}</b></button>
        </div>
        <div class="hs-verbar">
          <span><b>项目当前正式版本</b> {{ data.project.configVersion || '暂无' }}</span>
          <button type="button" class="hs-link" @click="router.push('/projects/' + route.params.projectId + '/config/library?section=versions')">查看版本详情</button>
          <span class="spacer"></span>
          <button type="button" class="hs-upgrade" @click="upgradeOpen = true">可升级任务 · {{ data.tasks.filter((row) => row.upgradeable).length }}</button>
        </div>
        <div class="hs-card">
          <div class="hs-card-h">
            <h2>任务清单 · {{ filtered(data.tasks).length }}</h2>
            <div class="hs-toggle">
              <button type="button" :class="{ on: !card }" @click="card = false">列表</button>
              <button type="button" :class="{ on: card }" @click="card = true">卡片</button>
            </div>
          </div>
          <div class="hs-filters pad">
            <input v-model="q.k" placeholder="搜索任务名称、编号" @input="page = 1">
            <select v-model="q.y" @change="page = 1">
              <option value="">审计年度</option>
              <option v-for="y in uniq(data.tasks.map(yearOf))" :key="y" :value="y">{{ y }}</option>
            </select>
            <select v-model="q.s" @change="page = 1">
              <option value="">任务状态</option>
              <option value="准备中">准备中</option>
              <option value="已完成">已完成</option>
            </select>
            <select v-model="q.p" @change="page = 1">
              <option value="">任务 PIC</option>
              <option v-for="p in uniq(data.tasks.map((row) => row.lead))" :key="p" :value="p">{{ p }}</option>
            </select>
            <select v-model="q.m" @change="page = 1">
              <option value="">任务 MIC</option>
              <option v-for="m in uniq(data.tasks.map((row) => row.mic))" :key="m" :value="m">{{ m }}</option>
            </select>
            <button type="button" class="hs-btn" @click="clearFilter">清除筛选</button>
          </div>
          <div v-if="!filtered(data.tasks).length" class="hs-empty">
            {{ data.tasks.length ? '没有匹配任务。' : '暂无审计任务。创建时锁定当时项目正式版。' }}
            <div v-if="!data.tasks.length" class="hs-actions" style="justify-content: center; margin-top: 12px">
              <button type="button" class="hs-btn navy" @click="form = blank(data.project)">＋ 新建审计任务</button>
            </div>
          </div>
          <div v-else-if="card" class="hs-task-cards">
            <div v-for="row in filtered(data.tasks).slice((page - 1) * size, page * size)" :key="row.id" class="hs-task-card">
              <div>
                <b>{{ row.name }}</b>
                <span class="hs-muted">{{ row.id }} · {{ row.benchmarkDate }}</span>
              </div>
              <span class="hs-badge" :class="bucket(row) === '已完成' ? 'ok' : 'warn'">{{ bucket(row) }}</span>
              <div class="hs-muted">PIC {{ row.lead }} · {{ row.productCount }} 类产品 · {{ row.configVersion || '未锁定' }}</div>
              <button type="button" class="hs-link" @click="router.push('/tasks/' + row.id + '/w5')">进入工作台</button>
            </div>
          </div>
          <div v-else class="hs-table-wrap">
            <table class="hs-table dense">
              <thead>
                <tr>
                  <th>审计任务 / 基准日</th>
                  <th>审计团队</th>
                  <th>审计范围</th>
                  <th>配置版本</th>
                  <th>审阅进度</th>
                  <th>状态 / 环节</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in filtered(data.tasks).slice((page - 1) * size, page * size)" :key="row.id">
                  <td>
                    <span class="cell-strong">{{ row.name }}</span>
                    <span class="cell-sub">{{ row.id }} · {{ row.benchmarkDate }}</span>
                  </td>
                  <td>
                    <div>PIC {{ row.lead }}</div>
                    <div class="hs-muted">MIC {{ row.mic || '未记录' }}</div>
                    <div class="hs-muted">{{ row.memberCount }} 人</div>
                  </td>
                  <td>
                    <div>{{ row.productCount }} 类产品</div>
                    <div class="hs-muted">{{ row.customerCount }} 户 / {{ row.debtCount }} 笔</div>
                  </td>
                  <td>
                    <div>{{ row.configVersion || '未锁定' }}</div>
                    <div v-if="row.upgradeable" class="hs-badge warn">可升级</div>
                  </td>
                  <td>
                    <div class="hs-prog">
                      <i :style="{ width: pct(row) + '%' }"></i>
                    </div>
                    <span class="hs-muted">{{ row.reviewedCount }} / {{ row.debtCount }}</span>
                  </td>
                  <td>
                    <span class="hs-badge" :class="bucket(row) === '已完成' ? 'ok' : 'warn'">{{ bucket(row) }}</span>
                    <div class="hs-muted">{{ row.stage }}</div>
                  </td>
                  <td class="row-actions">
                    <button type="button" class="hs-link" @click="router.push('/tasks/' + row.id + '/w5')">进入工作台</button>
                    <button type="button" class="hs-link" @click="moreId = moreId === row.id ? '' : row.id">更多</button>
                    <div v-if="moreId === row.id" class="hs-more">
                      <button type="button" @click="form = { ...row }; moreId = ''">编辑</button>
                      <button v-if="row.upgradeable" type="button" @click="upgrade(row)">升级配置</button>
                      <button type="button" @click="markDone(row)">{{ bucket(row) === '已完成' ? '重新开启' : '标记已完成' }}</button>
                      <button type="button" @click="remove(row)">删除任务</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="hs-pager">
            <span>共 {{ filtered(data.tasks).length }} 条</span>
            <span class="spacer"></span>
            <button v-for="n in [5, 10, 20]" :key="n" type="button" :class="{ on: size === n }" @click="setSize(n)">{{ n }} 条</button>
            <button type="button" :disabled="page === 1" @click="page -= 1">上一页</button>
            <span>{{ page }} / {{ Math.max(1, Math.ceil(filtered(data.tasks).length / size)) }}</span>
            <button type="button" :disabled="page * size >= filtered(data.tasks).length" @click="page += 1">下一页</button>
          </div>
        </div>
      </div>
      <Drawer :open="!!form" :title="form && form.id ? '编辑审计任务' : '新建审计任务'" @close="form = null">
        <p v-if="error" class="notice danger">{{ error }}</p>
        <div v-if="form" class="form-grid">
          <label class="field"><span>编号</span><input v-model="form.no" :disabled="!!form.id"></label>
          <label class="field"><span>名称</span><input v-model="form.name"></label>
          <label class="field"><span>期间</span><input v-model="form.periodLabel"></label>
          <label class="field"><span>基准日</span><input v-model="form.benchmarkDate" type="date"></label>
          <label class="field"><span>PIC</span><input v-model="form.lead"></label>
          <label class="field"><span>MIC</span><input v-model="form.mic"></label>
          <label class="field full"><span>配置版本</span>
            <select v-model="form.configVersion" :disabled="!!form.id">
              <option v-if="data.project.configVersion" :value="data.project.configVersion">{{ data.project.configVersion }}（当前正式版）</option>
              <option v-for="row in data.versions.filter((item) => item.version !== data.project.configVersion && item.id !== data.project.configVersion)" :key="row.id" :value="row.version || row.id">{{ row.version || row.id }}</option>
            </select>
          </label>
          <label class="field full"><span>目标</span><textarea v-model="form.objective" rows="3"></textarea></label>
        </div>
        <template #footer>
          <button type="button" class="hs-btn" @click="form = null">取消</button>
          <button v-if="form && form.id" type="button" class="hs-btn navy" @click="submit(false)">保存修改</button>
          <template v-else>
            <button type="button" class="hs-btn navy" @click="submit(false)">创建任务</button>
            <button type="button" class="hs-btn navy" @click="submit(true)">创建并进入工作台</button>
          </template>
        </template>
      </Drawer>
      <Drawer :open="upgradeOpen" title="可升级任务" @close="upgradeOpen = false">
        <div v-if="data.tasks.filter((row) => row.upgradeable).length">
          <div v-for="row in data.tasks.filter((row) => row.upgradeable)" :key="row.id" class="hs-card" style="margin-bottom:12px">
            <div class="hs-card-h">
              <h3>{{ row.name }}</h3>
              <button type="button" class="hs-btn navy" @click="upgrade(row)">确认升级</button>
            </div>
            <div class="hs-card-b hs-muted">{{ row.configVersion }} → {{ data.project.configVersion }} · {{ row.debtCount }} 笔借据待核对</div>
          </div>
        </div>
        <p v-else class="hs-muted">暂无可升级任务</p>
      </Drawer>
    </template>
  </AsyncView>
</template>
