<!-- 【文件职责】SignInView 表单校验、会话提交与安全回跳。 -->
<script setup lang="ts">
import { useLoginRedirect } from '../composables/useLoginRedirect'
import { LOGIN_DESTINATION } from '~~/config/site'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { ApiError, failureMessageKey } from '~/lib/http/error'
import { pushSafely } from '~/utils/navigate-safely'

const route = useRoute()
const router = useRouter()
const { redirectQuery, resolveTarget } = useLoginRedirect()
const { t } = useI18n()
const { localePath } = useLocalePath()
const { login } = useAuth()

const form = reactive({
  username: typeof route.query.username === 'string' ? route.query.username : '',
  password: ''
})
// SSR 渲染后到 Vue 绑定输入事件前，避免用户输入被初始表单值覆盖。
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
})
const loading = ref(false)
const session = useAuthSession()
let disposed = false
onScopeDispose(() => {
  disposed = true
})

const handleSubmit = async () => {
  if (loading.value) return
  loading.value = true

  try {
    const pending = login(form)
    const { signal } = session.generation.value
    await pending
    if (disposed || !session.isCurrent(signal)) return
    message.success(t('auth.login.success'))
    // 登录已经成功了：跳转失败不该被 catch 成「登录失败」提示，那是误导
    await pushSafely(router, resolveTarget() ?? LOGIN_DESTINATION)
  } catch (error) {
    if (disposed || (error instanceof DOMException && error.name === 'AbortError')) return
    const key = failureMessageKey(error)
    if (error instanceof ApiError && [400, 401, 409, 422].includes(error.statusCode)) {
      message.error(t('auth.errors.loginFailed'))
    } else {
      message.error(t(key))
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="auth-page">
    <AppContainer>
      <a-card class="auth-card" :bordered="false">
        <h1 class="auth-card__title">{{ $t('auth.login.title') }}</h1>

        <a-form :model="form" :disabled="!mounted" layout="vertical" @finish="handleSubmit">
          <a-form-item
            name="username"
            :label="$t('auth.form.username')"
            :rules="[{ required: true, message: $t('auth.validation.usernameRequired') }]"
          >
            <a-input v-model:value="form.username" autocomplete="username" size="large" />
          </a-form-item>

          <a-form-item
            name="password"
            :label="$t('auth.form.password')"
            :rules="[{ required: true, message: $t('auth.validation.passwordRequired') }]"
          >
            <a-input-password
              v-model:value="form.password"
              autocomplete="current-password"
              size="large"
            />
          </a-form-item>

          <a-button
            type="primary"
            html-type="submit"
            block
            :loading="loading"
            class="page-cta-btn page-cta-btn--block"
          >
            {{ $t('auth.login.submit') }}
          </a-button>
        </a-form>

        <p class="auth-card__footer">
          {{ $t('auth.login.noAccount') }}
          <NuxtLink :to="{ path: localePath('/sign-up'), query: redirectQuery }">{{
            $t('auth.register.title')
          }}</NuxtLink>
        </p>
      </a-card>
    </AppContainer>
  </div>
</template>
