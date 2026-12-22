<script setup>
import { fetchDicts } from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";

const load = () => fetchDicts();
</script>

<template>
  <AsyncView :load="load">
    <template #default="{ data }">
      <div class="panel">
        <div class="panel-head">
          <h2>字典管理</h2>
          <span>数据字典类型和字典项。</span>
        </div>
        <div class="panel-body tight">
          <table class="tbl">
            <thead>
              <tr><th>类型</th><th>编码</th><th>名称</th><th>状态</th></tr>
            </thead>
            <tbody>
              <tr v-if="!(data.items && data.items.length)"><td colspan="4" class="dim">暂无字典项。可在项目配置库维护共享字典。</td></tr>
              <tr v-for="row in data.items" :key="row.id">
                <td>{{ row.typeCode }}</td>
                <td>{{ row.code }}</td>
                <td>{{ row.label }}</td>
                <td>{{ row.status }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </AsyncView>
</template>
