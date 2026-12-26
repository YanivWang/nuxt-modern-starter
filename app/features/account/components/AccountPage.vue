<!--
  【文件职责】
    账户设置页 UI：仅展示账号、头像和可编辑昵称，提供退出按钮。
    handleLogout 经 useSignOut 先本地退出并回到首页。

  【架构位置】
    登录产品区 — app/features/account，account layout + /account 薄页挂载。

  【主要导出 / 路由】
    AccountPage

  【依赖关系】
    - 依赖：~/api/auth fetchProfileApi、useAuth、useUserAvatar、~/utils/navigate-safely
    - 被引用：app/pages/account.vue、UserAccountMenu 入口

  【渲染 / 数据】
    CSR；GET adapter /me/profile（retryOnUnauthorized）。

  【边界与注意】
    退出时由 useSignOut 统一处理远端失败提示和安全跳转。
-->
<script setup lang="ts">
import { failureMessageKey } from '~/lib/http/error'
import { fetchProfileApi, updateProfileApi } from '~/api/auth'
import type { UserProfile } from '~/types/user-profile'
import { useAuthSession } from '~/utils/auth-session'

const { authStore } = useAuth()
const handleLogout = useSignOut()
// 令牌读自会话模块；authStore 只提供 user 展示数据
const session = useAuthSession()
const owner = useSessionTask()
const { signal } = owner
// 页面长期保持打开时，访问凭据可能已经到期，不会再经过路由中间件。
async function currentAccess() {
  owner.check()
  if (!session.accessToken.value) await authStore.refresh()
  owner.check()
  const token = session.accessToken.value
  if (!token) throw new Error('Session unavailable')
  return token
}
let revision = 0
let confirmed: UserProfile | null = null
const { avatarUrl, initials } = useUserAvatar()

const {
  data: profile,
  pending,
  error,
  refresh
} = await useAsyncData('auth-profile', async () => {
  if (!session.isCurrent(signal) || (!session.accessToken.value && !session.refreshToken.value)) {
    return null
  }

  const readRevision = revision
  const token = await currentAccess()
  owner.check()
  const response = await fetchProfileApi(token)
  owner.check()
  if (readRevision !== revision) return confirmed
  confirmed = response.data.profile
  if (confirmed && authStore.user) authStore.user.nickname = confirmed.nickname
  return confirmed
})

const nickname = computed(() => (profile.value ? profile.value.nickname : authStore.user?.nickname))
const editing = ref(false)
const saving = ref(false)
const failed = ref<unknown>()
const draft = ref('')
const tooLong = computed(() => draft.value.trim().length > 100)
const editor = ref<{ focus: () => void }>()
const trigger = ref<{ focus: () => void }>()

function toggleEdit(open: boolean) {
  draft.value = nickname.value ?? ''
  failed.value = false
  editing.value = open
  nextTick(() => (open ? editor : trigger).value?.focus?.())
}

async function save() {
  if (!owner.current() || !editing.value || saving.value || tooLong.value) return
  saving.value = true
  failed.value = false
  try {
    const token = await currentAccess()
    owner.check()
    const { data } = await updateProfileApi(token, { nickname: draft.value.trim() || null })
    owner.check()
    if (!data.profile || !authStore.user) throw new Error('Missing profile')
    revision++
    confirmed = data.profile
    profile.value = confirmed
    authStore.user.nickname = confirmed.nickname
    toggleEdit(false)
  } catch (error) {
    if (owner.current()) failed.value = error
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="account-settings">
    <a-card class="account-settings__card app-data-panel" :bordered="false" :loading="pending">
      <h1 class="account-settings__title app-data-panel__title">{{ $t('accountNav.settings') }}</h1>

      <a-alert
        v-if="error"
        type="error"
        show-icon
        :message="$t(failureMessageKey(error))"
        class="account-settings__alert app-data-panel__alert"
      >
        <template #action>
          <a-button size="small" @click="() => refresh()">{{ $t('common.retry') }}</a-button>
        </template>
      </a-alert>

      <div class="account-settings__rows app-data-panel__rows">
        <div class="account-settings__row app-data-row">
          <div class="account-settings__label app-data-row__label">
            {{ $t('auth.account.avatar') }}
          </div>
          <div class="account-settings__value app-data-row__value">
            <span
              v-if="avatarUrl"
              class="account-settings__avatar app-avatar-fallback app-avatar-fallback--md app-avatar-fallback--image"
            >
              <img :src="avatarUrl" alt="" />
            </span>
            <span
              v-else
              class="account-settings__avatar app-avatar-fallback app-avatar-fallback--md"
              >{{ initials }}</span
            >
          </div>
          <div class="account-settings__action app-data-row__action" aria-hidden="true" />
        </div>

        <div class="account-settings__row app-data-row">
          <div class="account-settings__label app-data-row__label">
            {{ $t('auth.account.nickname') }}
          </div>
          <div
            class="account-settings__value app-data-row__value"
            :class="{ 'app-data-row__value--empty': !nickname && !editing }"
          >
            <template v-if="editing">
              <a-input
                ref="editor"
                v-model:value="draft"
                :aria-label="$t('auth.account.nickname')"
                :disabled="saving"
                @press-enter="save"
                @keydown.esc="toggleEdit(false)"
              />
              <a-alert
                v-if="tooLong || failed"
                role="alert"
                type="error"
                :message="tooLong ? $t('auth.account.tooLong') : $t(failureMessageKey(failed))"
              />
            </template>
            <template v-else>{{ nickname || '-' }}</template>
          </div>
          <div class="account-settings__action app-data-row__action">
            <a-space v-if="editing" wrap>
              <a-button
                type="primary"
                data-testid="save"
                :loading="saving"
                :disabled="tooLong"
                @click="save"
                >{{ $t('auth.account.save') }}</a-button
              >
              <a-button data-testid="cancel" :disabled="saving" @click="toggleEdit(false)">{{
                $t('auth.account.cancel')
              }}</a-button>
            </a-space>
            <a-button
              v-else
              ref="trigger"
              data-testid="edit"
              :disabled="!!error"
              @click="toggleEdit(true)"
              >{{ $t('auth.account.edit') }}</a-button
            >
          </div>
        </div>

        <div class="account-settings__row app-data-row">
          <div class="account-settings__label app-data-row__label">
            {{ $t('auth.form.username') }}
          </div>
          <div class="account-settings__value app-data-row__value app-data-row__value--strong">
            {{ authStore.user?.username }}
          </div>
          <div class="account-settings__action app-data-row__action" aria-hidden="true" />
        </div>

        <div
          class="account-settings__row account-settings__row--last app-data-row app-data-row--last"
        >
          <div class="account-settings__label app-data-row__label">
            {{ $t('auth.account.sessionTitle') }}
          </div>
          <div class="account-settings__value app-data-row__value app-data-row__value--muted">
            {{ authStore.user?.username }}
          </div>
          <div class="account-settings__action app-data-row__action">
            <button
              type="button"
              class="account-settings__logout app-btn-danger-outline"
              @click="handleLogout"
            >
              {{ $t('auth.logout.submit') }}
            </button>
          </div>
        </div>
      </div>
    </a-card>
  </section>
</template>
