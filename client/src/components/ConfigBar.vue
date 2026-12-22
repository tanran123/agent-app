<script setup>
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { publishConfigVersion } from "@/api/credit";
import Drawer from "@/components/Drawer.vue";

const props = defineProps({
  project: { type: Object, required: true },
  check: { type: Object, required: true },
  changes: { type: Array, default: () => [] },
  versions: { type: Array, default: () => [] },
  tasks: { type: Array, default: () => [] },
  projectId: { type: String, required: true }
});
const emit = defineEmits(["published"]);
const router = useRouter();

const pane = ref("");
const detail = ref(null);
const hintOpen = ref(false);
const form = ref({ version: "", note: "" });
const error = ref("");

const pending = computed(() => (props.changes || []).filter((row) => row.status === "未发布"));
const blocking = computed(() => (props.check.checks || []).filter((row) => row.level === "阻断"));
const hints = computed(() => (props.check.checks || []).filter((row) => row.level === "提醒"));
const upgradeable = computed(() => (props.tasks || []).filter((row) => row.upgradeable));

const statusText = computed(() => {
  if (pending.value.length) return pending.value.length + " 项待发布";
  return "已保存且无待发布修改";
});

watch(pane, (value) => {
  error.value = "";
  if (value === "publish") {
    const stamp = new Date();
    const p = (n) => String(n).padStart(2, "0");
    form.value = {
      version: "CFG-" + stamp.getFullYear() + "-" + p(stamp.getMonth() + 1) + "-" + p(stamp.getDate()) + "-" + (props.versions.length + 1),
      note: ""
    };
  }
});

async function publish() {
  error.value = "";
  if (props.check.blockingCount || blocking.value.length) {
    error.value = "存在阻断时先修正，再确认发布。";
    pane.value = "check";
    return;
  }
  if (!String(form.value.version || "").trim() || !String(form.value.note || "").trim()) {
    error.value = "版本号必须填写且不能重复，并填写本次修改说明。";
    return;
  }
  try {
    await publishConfigVersion(props.projectId, { version: form.value.version.trim(), note: form.value.note.trim() });
    pane.value = "";
    emit("published");
  } catch (err) {
    error.value = err.message;
  }
}
</script>

<template>
  <div class="hs-cfg-sticky">
    <div class="hs-lib-bar">
      <div class="hs-cfg-status">
        <b>项目配置</b>
        <span class="hs-muted">{{ statusText }}</span>
        <button type="button" class="hs-link" @click="pane = 'pending'">查看修改</button>
        <button type="button" class="hs-link" @click="pane = 'history'">修改记录</button>
      </div>
      <div class="hs-actions">
        <button type="button" class="hs-btn warn" @click="pane = 'check'">配置检查 · {{ check.blockingCount }} 项阻断</button>
        <button type="button" class="hs-btn navy" @click="pane = 'publish'">发布项目版本</button>
      </div>
    </div>
    <div class="hs-verbar">
      <span>当前正式版本 <b>{{ project.configVersion }}</b></span>
      <button type="button" class="hs-link" @click="pane = 'versions'">版本记录</button>
      <span class="spacer"></span>
      <span class="hs-muted">已有任务保留原版本</span>
      <button type="button" class="hs-upgrade" @click="pane = 'tasks'">任务版本 → {{ upgradeable.length }}</button>
    </div>
  </div>

  <Drawer :open="pane === 'pending'" title="查看修改" center @close="pane = ''">
    <p class="hs-muted">本次待发布修改按模块汇总。发布前逐条确认是否混入其他人的产品或公共配置修改。</p>
    <p v-if="!pending.length" class="hs-empty">暂无待发布修改。</p>
    <table v-else class="hs-table dense">
      <thead><tr><th>时间</th><th>模块</th><th>操作说明</th><th>人员</th></tr></thead>
      <tbody>
        <tr v-for="row in pending" :key="row.id">
          <td>{{ row.at }}</td><td>{{ row.module }}</td><td>{{ row.summary }}</td><td>{{ row.actor }}</td>
        </tr>
      </tbody>
    </table>
  </Drawer>

  <Drawer :open="pane === 'history'" title="修改记录" center @close="pane = ''">
    <p class="hs-muted">项目配置操作记录，范围不限于本次待发布内容。</p>
    <p v-if="!changes.length" class="hs-empty">暂无修改记录。</p>
    <table v-else class="hs-table dense">
      <thead><tr><th>时间</th><th>模块</th><th>摘要</th><th>状态</th></tr></thead>
      <tbody>
        <tr v-for="row in changes" :key="row.id">
          <td>{{ row.at }}</td><td>{{ row.module }}</td><td>{{ row.summary }}</td><td>{{ row.status }}</td>
        </tr>
      </tbody>
    </table>
  </Drawer>

  <Drawer :open="pane === 'check'" title="配置检查" center @close="pane = ''">
    <p class="hs-muted">先定位阻断原因，修改后重新检查。提醒供核对，不能直接等同于阻断。</p>
    <div class="hs-sec"><span class="hs-serial">01</span><b>阻断 · {{ blocking.length }}</b></div>
    <p v-if="!blocking.length" class="hs-muted">当前无阻断项。</p>
    <div v-for="row in blocking" :key="row.code" class="hs-note">{{ row.level }} · {{ row.module }} · {{ row.title }}</div>
    <button type="button" class="hs-link" @click="hintOpen = !hintOpen">{{ hintOpen ? '收起提醒' : '展开提醒 · ' + hints.length }}</button>
    <div v-if="hintOpen">
      <p v-if="!hints.length" class="hs-muted">当前无提醒项。</p>
      <div v-for="row in hints" :key="row.code" class="hs-note">{{ row.level }} · {{ row.module }} · {{ row.title }}</div>
    </div>
  </Drawer>

  <Drawer :open="pane === 'publish'" title="发布项目版本" center @close="pane = ''">
    <p v-if="error" class="notice danger">{{ error }}</p>
    <p class="hs-muted">从任一页面发布，范围都包含公共配置库和信贷产品配置已保存的修改。规则与单个产品没有独立发布。</p>
    <div class="hs-sec"><span class="hs-serial">01</span><b>检查结果</b></div>
    <p>{{ check.blockingCount ? check.blockingCount + ' 项阻断，不能发布' : '无阻断' }} · 待发布 {{ pending.length }} 项</p>
    <div class="hs-sec"><span class="hs-serial">02</span><b>修改范围</b></div>
    <p class="hs-muted">{{ pending.map((row) => row.module).filter((item, i, list) => list.indexOf(item) === i).join('、') || '无待发布修改' }}</p>
    <div class="form-grid">
      <div class="field"><label>版本号 *</label><input v-model="form.version"></div>
      <div class="field full"><label>本次修改说明 *</label><textarea v-model="form.note" rows="3"></textarea></div>
    </div>
    <template #footer>
      <button type="button" class="hs-btn" @click="pane = ''">取消</button>
      <button type="button" class="hs-btn navy" :disabled="!!check.blockingCount" @click="publish">确认发布</button>
    </template>
  </Drawer>

  <Drawer :open="pane === 'versions'" title="版本记录" center @close="pane = ''; detail = null">
    <p class="hs-muted">历史版本保存的是发布当时的内容。旧记录若缺少完整快照，只能展示留存信息。</p>
    <p v-if="!versions.length" class="hs-empty">暂无正式版本。通过「发布项目版本」生成版本号。</p>
    <table v-else class="hs-table dense">
      <thead><tr><th>版本号</th><th>状态</th><th></th></tr></thead>
      <tbody>
        <tr v-for="row in versions" :key="row.id">
          <td>{{ row.version || row.id }}</td>
          <td>{{ row.status }}</td>
          <td><button type="button" class="hs-link" @click="detail = row">查看版本详情</button></td>
        </tr>
      </tbody>
    </table>
    <div v-if="detail" class="hs-detail" style="margin-top: 12px">
      <div class="hs-sec"><span class="hs-serial">01</span><b>{{ detail.version || detail.id }}</b></div>
      <p>发布说明　{{ detail.note || '—' }}</p>
      <p class="hs-muted">发布时间　{{ detail.publishedAt || '—' }}</p>
      <p class="hs-muted">不能用今天的配置补作历史证据。</p>
    </div>
  </Drawer>

  <Drawer :open="pane === 'tasks'" title="任务版本" center @close="pane = ''">
    <p class="hs-muted">未完成、未归档且满足升级条件的任务才计入可升级数。仅查看历史或发布项目均不会替换任务快照。</p>
    <table class="hs-table dense">
      <thead><tr><th>审计任务</th><th>锁定版本</th><th>状态</th><th>操作</th></tr></thead>
      <tbody>
        <tr v-if="!tasks.length"><td colspan="4" class="hs-muted">暂无任务。</td></tr>
        <tr v-for="row in tasks" :key="row.id">
          <td>{{ row.name }}</td>
          <td>{{ row.configVersion || '—' }}</td>
          <td>{{ row.status }}{{ row.upgradeable ? ' · 可升级' : '' }}</td>
          <td>
            <button v-if="row.upgradeable" type="button" class="hs-link" @click="router.push('/projects/' + projectId + '/tasks')">进入确认</button>
            <span v-else class="hs-muted">—</span>
          </td>
        </tr>
      </tbody>
    </table>
  </Drawer>
</template>
