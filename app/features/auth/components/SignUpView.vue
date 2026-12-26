<!-- 【文件职责】SignUpView 表单校验、会话提交与安全回跳。 -->
<script setup lang="ts">
import { useLoginRedirect } from '../composables/useLoginRedirect'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { ApiError, failureMessageKey } from '~/lib/http/error'
import { pushSafely } from '~/utils/navigate-safely'
import {
  REGISTER_PASSWORD_MIN_LENGTH,
  REGISTER_USERNAME_MAX_LENGTH,
  REGISTER_USERNAME_MIN_LENGTH
} from '~~/config/auth'

const router = useRouter()
const { redirectQuery } = useLoginRedirect()
const session = useAuthSession()
let disposed = false
onScopeDispose(() => {
  disposed = true
})
const { t } = useI18n()
const { localePath } = useLocalePath()
const { register } = useAuth()

const form = reactive({
  username: '',
  password: '',
  confirmPassword: ''
})
// SSR 渲染后到 Vue 绑定输入事件前，避免用户输入被初始表单值覆盖。
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
})
const loading = ref(false)

// 长度取自 config/auth.ts，与后端 registerSchema 同源：
// 客户端规则一旦比服务端松，用户就只能等一次 400 才知道自己填得不对。
const usernameRules = computed(() => [
  { required: true, message: t('auth.validation.usernameRequired') },
  {
    min: REGISTER_USERNAME_MIN_LENGTH,
    max: REGISTER_USERNAME_MAX_LENGTH,
    message: t('auth.validation.usernameLength', {
      min: REGISTER_USERNAME_MIN_LENGTH,
      max: REGISTER_USERNAME_MAX_LENGTH
    })
  }
])

const passwordRules = computed(() => [
  { required: true, message: t('auth.validation.passwordRequired') },
  {
    min: REGISTER_PASSWORD_MIN_LENGTH,
    message: t('auth.validation.passwordMin', { min: REGISTER_PASSWORD_MIN_LENGTH })
  }
])

const validatePasswordConfirm = async (_rule: unknown, value: string) => {
  if (!value) {
    return Promise.reject(t('auth.validation.confirmPasswordRequired'))
  }

  if (value !== form.password) {
    return Promise.reject(t('auth.validation.passwordMismatch'))
  }

  return Promise.resolve()
}

const handleSubmit = async () => {
  if (loading.value || disposed) return
  const { signal } = session.generation.value
  const current = () => !disposed && session.isCurrent(signal)
  const username = form.username
  loading.value = true

  try {
    // register 不自动登录；成功后跳转 sign-in 并预填 username
    await register({
      username,
      password: form.password
    })
    if (!current()) return
    message.success(t('auth.register.success'))
    // 注册已经成功了：跳转失败不该被 catch 成「注册失败」提示，那是误导
    await pushSafely(router, {
      path: localePath('/sign-in'),
      query: { ...redirectQuery.value, username }
    })
  } catch (error) {
    if (!current()) return
    const key = failureMessageKey(error)
    if (error instanceof ApiError && [400, 401, 409, 422].includes(error.statusCode)) {
      message.error(t('auth.errors.registerFailed'))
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
        <h1 class="auth-card__title">{{ $t('auth.register.title') }}</h1>

        <a-form :model="form" :disabled="!mounted" layout="vertical" @finish="handleSubmit">
          <a-form-item name="username" :label="$t('auth.form.username')" :rules="usernameRules">
            <a-input v-model:value="form.username" autocomplete="username" size="large" />
          </a-form-item>

          <a-form-item name="password" :label="$t('auth.form.password')" :rules="passwordRules">
            <a-input-password
              v-model:value="form.password"
              autocomplete="new-password"
              size="large"
            />
          </a-form-item>

          <a-form-item
            name="confirmPassword"
            :label="$t('auth.form.confirmPassword')"
            :rules="[{ validator: validatePasswordConfirm }]"
          >
            <a-input-password
              v-model:value="form.confirmPassword"
              autocomplete="new-password"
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
            {{ $t('auth.register.submit') }}
          </a-button>
        </a-form>

        <p class="auth-card__footer">
          {{ $t('auth.register.hasAccount') }}
          <NuxtLink :to="{ path: localePath('/sign-in'), query: redirectQuery }">{{
            $t('auth.login.title')
          }}</NuxtLink>
        </p>
      </a-card>
    </AppContainer>
  </div>
</template>
