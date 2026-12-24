<script setup>
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { loginSession } from "@/api/admin";
import { setSession } from "@/utils/auth";

const router = useRouter();
const route = useRoute();
const username = ref("");
const password = ref("");
const remember = ref(true);
const error = ref("");
const busy = ref(false);

const demo = [
  { u: "admin", p: "kit2026", n: "管理员", r: "超级管理员" }
];

function fill(item) {
  username.value = item.u;
  password.value = item.p;
  error.value = "";
}

async function submit() {
  if (busy.value) return;
  error.value = "";
  if (!username.value.trim() || !password.value) {
    error.value = "请输入用户名和密码";
    return;
  }
  busy.value = true;
  try {
    const data = await loginSession({
      username: username.value.trim(),
      password: password.value,
      device: navigator.userAgent,
      remember: remember.value
    });
    setSession(data, remember.value);
    const redirect = typeof route.query.redirect === "string" ? route.query.redirect : "/";
    router.replace(redirect === "/login" ? "/" : redirect);
  } catch (err) {
    error.value = err.message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="login-page">
    <div class="lg-card">
      <span class="dl-wordmark">Deloitte<span>.</span></span>
      <h1>CRAI</h1>
      <p>Corporate Risk &amp; Audit Intelligence</p>
      <form @submit.prevent="submit">
        <label class="lg-label" for="loginUser">用户名</label>
        <div class="lg-input"><input id="loginUser" v-model="username" type="text" autocomplete="username" placeholder="请输入用户名" /></div>
        <label class="lg-label" for="loginPass">密码</label>
        <div class="lg-input"><input id="loginPass" v-model="password" type="password" autocomplete="current-password" placeholder="请输入密码" /></div>
        <label class="lg-label"><input v-model="remember" type="checkbox" /> 记住登录状态</label>
        <p v-if="error" class="lg-error">{{ error }}</p>
        <button type="submit" class="hs-btn navy lg-submit" :disabled="busy">{{ busy ? "正在登录" : "登录" }}</button>
      </form>
      <div class="lg-demo">
        <button v-for="item in demo" :key="item.u" type="button" class="lg-demo-row" @click="fill(item)">{{ item.n }} · {{ item.u }} / {{ item.p }}</button>
      </div>
    </div>
  </div>
</template>
