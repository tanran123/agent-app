<script setup>
import { useRoute } from "vue-router";
import { fetchKnowledgeRollup } from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";

const route = useRoute();
const load = () => fetchKnowledgeRollup(route.params.projectId);
</script>

<template>
  <AsyncView :load="load">
    <template #default="{ data }">
      <div class="panel">
        <div class="panel-head">
          <h2>项目知识与成果</h2>
          <span>项目资料、团队经验和平台通用资料。</span>
        </div>
        <div class="panel-body tight">
          <table class="tbl">
            <thead><tr><th>名称</th><th>分类</th><th>来源</th><th>摘要</th></tr></thead>
            <tbody>
              <tr v-if="!(data.docs && data.docs.length)"><td colspan="4" class="hs-muted">暂无项目知识文档。</td></tr>
              <tr v-for="row in data.docs" :key="row.id">
                <td>{{ row.name }}</td>
                <td>{{ row.category }}</td>
                <td>{{ row.source }}</td>
                <td>{{ row.summary }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </AsyncView>
</template>
