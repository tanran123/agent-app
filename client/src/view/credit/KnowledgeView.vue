<script setup>
import { computed, ref } from "vue";
import { actDiscovery, addDiscussionComment, createDiscussion, createExperience, fetchDiscoveries, fetchDiscussions, fetchExperiences, fetchKnowledgeGaps, submitExperienceReview } from "@/api/credit";
import { FIVE_TIER_FRAMEWORK, KNOWLEDGE_TABS } from "@/utils/nav";
import AsyncView from "@/components/AsyncView.vue";
import Drawer from "@/components/Drawer.vue";
import { askConfirm } from "@/utils/confirm";

const view = ref(null);
const error = ref("");
const tab = ref("workbench");
const tier = ref(FIVE_TIER_FRAMEWORK[0].code);
const form = ref(null);
const comment = ref({ id: "", body: "" });
const load = async () => {
  const [experiences, discoveries, discussions, gaps] = await Promise.all([
    fetchExperiences(), fetchDiscoveries(), fetchDiscussions(), fetchKnowledgeGaps()
  ]);
  return { experiences, discoveries, discussions, gaps };
};

const currentTier = computed(() => FIVE_TIER_FRAMEWORK.find((row) => row.code === tier.value) || FIVE_TIER_FRAMEWORK[0]);

function personal(list) {
  return list.filter((row) => row.scope === "个人经验库" || row.scope === "个人经验" || row.isAiDraft);
}
function team(list) {
  return list.filter((row) => row.scope === "团队共享知识库" || row.scope === "团队经验");
}

async function save() {
  const body = form.value;
  if (!body) return;
  if (!String(body.title || "").trim()) {
    error.value = "主题必填。";
    return;
  }
  const ok = await askConfirm("确认保存？", { title: body.kind === "discussion" ? "新建讨论" : "新建经验", confirmText: "确认保存" });
  if (!ok) return;
  error.value = "";
  try {
    if (body.kind === "discussion") await createDiscussion({ title: body.title });
    else await createExperience({ title: body.title, scope: body.scope });
    form.value = null;
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

async function submitReview(id) {
  const ok = await askConfirm("确认提交专家审核？提交前须完成脱敏。", { title: "提交审核", confirmText: "确认提交" });
  if (!ok) return;
  error.value = "";
  try {
    await submitExperienceReview(id);
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

async function sendComment() {
  if (!comment.value.id || !String(comment.value.body || "").trim()) {
    error.value = "请选择议题并填写评论。";
    return;
  }
  const ok = await askConfirm("确认发表评论？", { title: "专业讨论", confirmText: "确认发表" });
  if (!ok) return;
  error.value = "";
  try {
    await addDiscussionComment(comment.value.id, { body: comment.value.body });
    comment.value = { id: "", body: "" };
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}

async function act(id, action) {
  const labels = { adopt: "确认生成个人 AI 草稿？", discuss: "确认发起专业讨论？", ignore: "确认暂不处理该发现？" };
  const ok = await askConfirm(labels[action] || "确认执行？", { title: "AI 经验工作台", confirmText: "确认" });
  if (!ok) return;
  error.value = "";
  try {
    await actDiscovery(id, action);
    if (view.value) await view.value.reload();
  } catch (err) {
    error.value = err.message;
  }
}
</script>

<template>
  <AsyncView ref="view" :load="load">
    <template #default="{ data }">
      <p v-if="error" class="notice danger">{{ error }}</p>
      <div class="hs-stack">
        <div class="hs-page-h">
          <div>
            <h1>审计经验沉淀与团队知识共享中心</h1>
            <p class="hs-muted">与项目「专业知识与依据」分开：本入口处理案例、讨论、脱敏与共享。</p>
          </div>
          <button type="button" class="hs-btn">扫描当前项目分类差异</button>
        </div>
        <div class="hs-kpis">
          <div class="hs-kpi"><b>{{ data.discoveries.filter((row) => row.status !== '暂不处理' && row.status !== '已忽略').length }}</b><span>待处理 AI 发现</span></div>
          <div class="hs-kpi"><b>{{ data.discussions.filter((row) => row.status !== '已关闭').length }}</b><span>进行中讨论</span></div>
          <div class="hs-kpi"><b>{{ team(data.experiences).length }}</b><span>团队正式经验</span></div>
          <div class="hs-kpi"><b>{{ data.experiences.filter((row) => /待审核|审核/.test(row.status || '')).length }}</b><span>待专家审核</span></div>
        </div>
        <div class="hs-pills">
          <button v-for="item in KNOWLEDGE_TABS" :key="item.id" type="button" :class="{ on: tab === item.id }" @click="tab = item.id">{{ item.label }}</button>
        </div>
        <div class="hs-libtabs">
          <button type="button" :class="{ on: tab === 'workbench' }" @click="tab = 'workbench'"><span>AI 发现</span><b>{{ data.discoveries.length }}</b></button>
          <button type="button" :class="{ on: tab === 'personal' }" @click="tab = 'personal'"><span>个人经验</span><b>{{ personal(data.experiences).length }}</b></button>
          <button type="button" :class="{ on: tab === 'team' }" @click="tab = 'team'"><span>团队经验</span><b>{{ team(data.experiences).length }}</b></button>
          <button type="button" :class="{ on: tab === 'gaps' || tab === 'analytics' }" @click="tab = 'analytics'"><span>知识缺口</span><b>{{ data.gaps.length }}</b></button>
        </div>

        <div v-if="tab === 'workbench'" class="hs-card">
          <div class="hs-card-h"><h2>AI经验工作台</h2><span class="hs-muted">扫描当前项目分类差异</span></div>
          <div v-if="!data.discoveries.length" class="hs-empty">暂无 AI 发现。分类差异出现后会进入本工作台。</div>
          <table v-else class="hs-table">
            <thead><tr><th>发现</th><th>状态</th><th></th></tr></thead>
            <tbody>
              <tr v-for="row in data.discoveries" :key="row.id">
                <td>{{ row.title }}<div class="hs-muted">{{ row.source || row.suggestion }}</div></td>
                <td>{{ row.status }}</td>
                <td class="row-actions">
                  <button type="button" class="hs-link" @click="act(row.id, 'adopt')">生成个人 AI 草稿</button>
                  <button type="button" class="hs-link" @click="act(row.id, 'discuss')">发起讨论</button>
                  <button type="button" class="hs-link" @click="act(row.id, 'ignore')">暂不处理</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-else-if="tab === 'personal'" class="hs-card">
          <div class="hs-card-h">
            <h2>我的经验库</h2>
            <button type="button" class="hs-btn navy" @click="form = { kind: 'experience', title: '', scope: '个人经验库' }">＋ 新建个人经验</button>
          </div>
          <div v-if="!personal(data.experiences).length" class="hs-empty">
            暂无个人经验。
            <div class="hs-actions" style="justify-content: center; margin-top: 12px">
              <button type="button" class="hs-btn navy" @click="form = { kind: 'experience', title: '', scope: '个人经验库' }">＋ 新建个人经验</button>
            </div>
          </div>
          <table v-else class="hs-table">
            <thead><tr><th>主题</th><th>状态</th><th>作者</th><th></th></tr></thead>
            <tbody>
              <tr v-for="row in personal(data.experiences)" :key="row.id">
                <td>{{ row.title }}<div class="hs-muted">{{ row.summary }}</div></td>
                <td>{{ row.status }}</td>
                <td>{{ row.author }}</td>
                <td><button v-if="row.status === '草稿'" type="button" class="hs-link" @click="submitReview(row.id)">提交审核</button></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-else-if="tab === 'team'" class="hs-card">
          <div class="hs-card-h">
            <h2>团队经验库</h2>
            <button type="button" class="hs-btn navy" @click="form = { kind: 'experience', title: '', scope: '团队共享知识库' }">＋ 新建团队经验</button>
          </div>
          <div v-if="!team(data.experiences).length" class="hs-empty">
            暂无团队经验。共享前须脱敏审核。
            <div class="hs-actions" style="justify-content: center; margin-top: 12px">
              <button type="button" class="hs-btn navy" @click="form = { kind: 'experience', title: '', scope: '团队共享知识库' }">＋ 新建团队经验</button>
            </div>
          </div>
          <table v-else class="hs-table">
            <thead><tr><th>主题</th><th>状态</th><th>作者</th><th></th></tr></thead>
            <tbody>
              <tr v-for="row in team(data.experiences)" :key="row.id">
                <td>{{ row.title }}<div class="hs-muted">{{ row.summary }}</div></td>
                <td>{{ row.status }}</td>
                <td>{{ row.author }}</td>
                <td><button v-if="row.status === '草稿'" type="button" class="hs-link" @click="submitReview(row.id)">提交审核</button></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-else-if="tab === 'discussions'" class="hs-card">
          <div class="hs-card-h">
            <h2>专业讨论区</h2>
            <button type="button" class="hs-btn navy" @click="form = { kind: 'discussion', title: '' }">＋ 新建议题</button>
          </div>
          <div v-if="!data.discussions.length" class="hs-empty">
            暂无专业讨论。
            <div class="hs-actions" style="justify-content: center; margin-top: 12px">
              <button type="button" class="hs-btn navy" @click="form = { kind: 'discussion', title: '' }">＋ 新建议题</button>
            </div>
          </div>
          <table v-else class="hs-table">
            <thead><tr><th>议题</th><th>状态</th><th>发起人</th><th></th></tr></thead>
            <tbody>
              <tr v-for="row in data.discussions" :key="row.id">
                <td>{{ row.title }}</td>
                <td>{{ row.status }}</td>
                <td>{{ row.author }}</td>
                <td><button type="button" class="hs-link" @click="comment = { id: row.id, body: '' }">评论</button></td>
              </tr>
            </tbody>
          </table>
          <div v-if="comment.id" class="form-grid" style="margin-top:12px">
            <div class="field full"><label>评论</label><textarea v-model="comment.body" rows="3"></textarea></div>
            <div class="hs-actions">
              <button type="button" class="hs-btn" @click="comment = { id: '', body: '' }">取消</button>
              <button type="button" class="hs-btn navy" @click="sendComment">确认发表</button>
            </div>
          </div>
        </div>

        <div v-else-if="tab === 'framework'" class="hs-stack">
          <div class="hs-pills">
            <button v-for="item in FIVE_TIER_FRAMEWORK" :key="item.code" type="button" :class="{ on: tier === item.code }" @click="tier = item.code">{{ item.code }}</button>
          </div>
          <div class="hs-card">
            <div class="hs-card-h"><h2>{{ currentTier.code }} 判断指引</h2><span class="hs-muted">{{ currentTier.regulation }}</span></div>
            <div class="hs-card-b">
              <p><b>核心定义</b> {{ currentTier.coreCriterion }}</p>
              <p><b>实务高频判断边界</b> {{ currentTier.keyBoundary }}</p>
              <p><b>审计必检核心证据</b> {{ currentTier.mustVerify }}</p>
            </div>
          </div>
        </div>

        <div v-else class="hs-card">
          <div class="hs-card-h"><h2>经验分析与贡献</h2></div>
          <div v-if="!data.gaps.length" class="hs-empty">暂无知识缺口记录。</div>
          <table v-else class="hs-table">
            <thead><tr><th>领域</th><th>缺口</th><th>现有 / 目标</th><th>状态</th></tr></thead>
            <tbody>
              <tr v-for="row in data.gaps" :key="row.id">
                <td>{{ row.domain || row.name }}</td>
                <td>{{ row.title || row.name }}</td>
                <td>{{ row.currentCaseCount != null ? row.currentCaseCount + ' / ' + row.targetCaseCount : '—' }}</td>
                <td>{{ row.status }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <Drawer :open="!!form" :title="form && form.kind === 'discussion' ? '新建议题' : '新建经验'" @close="form = null">
        <div v-if="form" class="form-grid">
          <div class="field full"><label>主题 *</label><input v-model="form.title"></div>
        </div>
        <template #footer>
          <button type="button" class="hs-btn" @click="form = null">取消</button>
          <button type="button" class="hs-btn navy" @click="save">确认保存</button>
        </template>
      </Drawer>
    </template>
  </AsyncView>
</template>
