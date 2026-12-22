<script setup>
import { ref } from "vue";
import { fetchBusinessLogs } from "@/api/credit";
import { GOVERNANCE_NODES, GOVERNANCE_ROLES } from "@/utils/nav";
import AsyncView from "@/components/AsyncView.vue";

const tab = ref("roles");
const keyword = ref("");
const load = () => fetchBusinessLogs();

function filtered(list) {
  const q = keyword.value.trim();
  if (!q) return list;
  return list.filter((row) => [row.actor, row.title, row.detail].join(" ").includes(q));
}
</script>

<template>
  <AsyncView :load="load">
    <template #default="{ data }">
      <div class="hs-stack">
        <div class="hs-page-h">
          <div>
            <h1>角色权限体系与全链路操作留痕治理</h1>
            <p class="hs-muted">覆盖 9 类作业角色权限隔离、8 类关键审批控制节点及操作/修改前后留痕日志。</p>
          </div>
          <div class="hs-actions">
            <router-link class="hs-btn" to="/system/users">用户管理</router-link>
            <router-link class="hs-btn" to="/system/roles">角色管理</router-link>
            <router-link class="hs-btn" to="/system/logs">操作日志</router-link>
            <router-link class="hs-btn" to="/system/llm">大模型配置</router-link>
          </div>
        </div>
        <div class="hs-pills">
          <button type="button" :class="{ on: tab === 'roles' }" @click="tab = 'roles'">9类角色与控制节点</button>
          <button type="button" :class="{ on: tab === 'logs' }" @click="tab = 'logs'">操作与修改留痕</button>
        </div>
        <template v-if="tab === 'roles'">
          <div class="hs-card">
            <table class="hs-table">
              <thead><tr><th>角色名称</th><th>数据范围</th><th>核心职责与授权</th><th>合规约束边界</th></tr></thead>
              <tbody>
                <tr v-for="row in GOVERNANCE_ROLES" :key="row.role">
                  <td>{{ row.role }}</td>
                  <td>{{ row.scope }}</td>
                  <td>{{ row.corePermissions }}</td>
                  <td>{{ row.restrictions }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="hs-card">
            <div class="hs-card-h"><h2>关键审批控制节点</h2></div>
            <div class="hs-card-b">
              <p v-for="item in GOVERNANCE_NODES" :key="item">{{ item }}</p>
            </div>
          </div>
        </template>
        <div v-else class="hs-card">
          <div class="table-toolbar">
            <input v-model="keyword" class="hs-input" placeholder="搜索操作人、事项或内容" />
          </div>
          <table class="hs-table">
            <thead><tr><th>时间</th><th>操作人</th><th>事项</th><th>说明</th></tr></thead>
            <tbody>
              <tr v-if="!filtered(data).length"><td colspan="4" class="hs-muted">暂无业务日志。</td></tr>
              <tr v-for="row in filtered(data)" :key="row.id">
                <td>{{ row.at }}</td>
                <td>{{ row.actor }}</td>
                <td>{{ row.title }}</td>
                <td>{{ row.detail }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </AsyncView>
</template>
