<script setup>
import { useRoute, useRouter } from "vue-router";
import { fetchClient } from "@/api/credit";
import AsyncView from "@/components/AsyncView.vue";

const route = useRoute();
const router = useRouter();
const load = () => fetchClient(route.params.clientId);
</script>

<template>
  <AsyncView :load="load">
    <template #default="{ data }">
      <div class="hs-stack tight">
        <div class="hs-page-h">
          <div>
            <button type="button" class="hs-link" @click="router.push('/clients')">← 返回审计客户列表</button>
            <h1>{{ data.name }}</h1>
            <p class="hs-muted">{{ data.code }} · {{ data.shortName }} · {{ data.type }}</p>
          </div>
          <button type="button" class="hs-btn navy" @click="router.push({ path: '/projects', query: { client: data.id } })">查看项目列表</button>
        </div>
        <div class="hs-card">
          <div class="hs-card-h"><h2>客户详细档案</h2></div>
          <div class="hs-card-b kv">
            <div class="k">全称</div><div>{{ data.name }}</div>
            <div class="k">简称</div><div>{{ data.shortName }}</div>
            <div class="k">编码</div><div>{{ data.code }}</div>
            <div class="k">机构类型</div><div>{{ data.type }}</div>
            <div class="k">所属集团</div><div>{{ data.groupName }}</div>
            <div class="k">联系人</div><div>{{ data.contact }} {{ data.phone }}</div>
            <div class="k">基本情况</div><div>{{ data.profile }}</div>
          </div>
        </div>
        <div class="hs-card">
          <div class="hs-card-h"><h2>该机构审计项目 · {{ data.projects.length }}</h2></div>
          <div v-if="!data.projects.length" class="hs-empty">
            该机构尚无审计项目。
            <div class="hs-actions" style="justify-content: center; margin-top: 12px">
              <button type="button" class="hs-btn navy" @click="router.push({ path: '/projects', query: { client: data.id } })">去新建审计项目</button>
            </div>
          </div>
          <div v-else class="hs-list">
            <div v-for="row in data.projects" :key="row.id" class="hs-row">
              <div>
                <div class="hs-kicker"><span class="mono">{{ row.no }}</span><span>{{ row.auditType }}</span><span class="hs-badge" :class="row.status === '执行中' ? 'ok' : ''">{{ row.status }}</span></div>
                <div class="hs-title">{{ row.name }}</div>
                <div class="hs-meta">PIC {{ row.lead }} · MIC {{ row.mic || '—' }} · {{ row.start }} 至 {{ row.end }}</div>
              </div>
              <button type="button" class="hs-btn navy" @click="router.push('/projects/' + row.id + '/overview')">进入项目工作台</button>
            </div>
          </div>
        </div>
      </div>
    </template>
  </AsyncView>
</template>
