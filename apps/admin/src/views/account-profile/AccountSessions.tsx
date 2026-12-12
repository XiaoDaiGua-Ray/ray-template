import { getAccountSessions, revokeOtherSessions } from '@/api/admin'
import { AdminApiError, apiMockEnabled } from '@/api/admin/client'
import type { AccountSessions } from '@/api/admin/contracts'
import { useI18n } from '@/hooks'
import { useSettingGetters } from '@/store'
import { RIcon } from '@ray-template/ui/icon'
import { NAlert, NButton, NModal, NSpin } from 'naive-ui'

type SessionSnapshot = Awaited<ReturnType<typeof getAccountSessions>>

export default defineComponent({
  name: 'AccountSessions',
  setup() {
    const { t } = useI18n('account')
    const { getLocaleLanguage } = useSettingGetters()
    const formatter = computed(
      () =>
        new Intl.DateTimeFormat(getLocaleLanguage.value, {
          dateStyle: 'medium',
          timeStyle: 'medium',
        }),
    )
    const snapshot = shallowRef<SessionSnapshot>()
    const loading = ref(false)
    const confirmation = shallowRef<SessionSnapshot>()
    const saving = ref(false)
    const result = ref<number | 'sessionsChanged' | 'revokeFailed'>()
    const request = new AbortController()
    const heading = ref<HTMLHeadingElement>()

    const load = async () => {
      if (loading.value || request.signal.aborted) return

      loading.value = true

      try {
        snapshot.value = await getAccountSessions(request.signal)
      } catch {
        snapshot.value = void 0
      } finally {
        loading.value = false
      }
    }
    const revoke = async () => {
      const sessions = confirmation.value

      if (!sessions?.others.length || saving.value || loading.value)
        return false

      saving.value = true

      try {
        const { affected } = await revokeOtherSessions(sessions.revision)

        result.value = affected
      } catch (error) {
        result.value =
          error instanceof AdminApiError && error.code === 412
            ? 'sessionsChanged'
            : 'revokeFailed'
      } finally {
        await load()
        saving.value = false
      }
    }

    const renderTimes = (entry: AccountSessions['current']) => (
      <dl class="r-account-profile__facts r-account-profile__session-times">
        {(['createdAt', 'expiresAt'] as const).map((field) => (
          <div key={field}>
            <dt>{t(field === 'createdAt' ? 'signedInAt' : 'expiresAt')}</dt>
            <dd>
              <time datetime={entry[field]}>
                {formatter.value.format(new Date(entry[field]))}
              </time>
            </dd>
          </div>
        ))}
      </dl>
    )

    onMounted(load)
    onBeforeUnmount(() => request.abort())

    return () => {
      const sessions = snapshot.value
      const count = sessions?.others.length ?? 0
      const outcome = result.value

      return (
        <div
          class="r-account-profile__sessions"
          aria-busy={loading.value || saving.value}
        >
          <header class="r-account-profile__panel-heading">
            <div class="r-account-profile__session-header">
              <h2 ref={heading} tabindex={-1}>
                {t('sessions')}
              </h2>
              <NButton
                loading={loading.value && !!sessions}
                disabled={loading.value || saving.value || !!confirmation.value}
                onClick={() => {
                  result.value = void 0
                  void load()
                }}
              >
                {{
                  icon: () => <RIcon name="action/reload" />,
                  default: () =>
                    t(sessions || loading.value ? 'refreshSessions' : 'retry'),
                }}
              </NButton>
            </div>
            <p>{t(apiMockEnabled ? 'demoSessionsHint' : 'sessionsHint')}</p>
          </header>
          {typeof outcome === 'number' ? (
            <p role="status">{t('sessionsRevoked', { count: outcome })}</p>
          ) : (
            outcome && <NAlert type="warning">{t(outcome)}</NAlert>
          )}
          {sessions ? (
            <>
              <section>
                <h3>{t('currentSession')}</h3>
                {renderTimes(sessions.current)}
              </section>
              <section>
                <div class="r-account-profile__session-header">
                  <h3>{t('otherSessions', { count })}</h3>
                  {count > 0 && (
                    <NButton
                      type="error"
                      secondary
                      disabled={loading.value || saving.value}
                      onClick={() => (confirmation.value = sessions)}
                    >
                      {t('revokeOthers')}
                    </NButton>
                  )}
                </div>
                {count > 0 ? (
                  <ol class="r-account-profile__session-list">
                    {sessions.others.map((entry, index) => (
                      <li key={index}>{renderTimes(entry)}</li>
                    ))}
                  </ol>
                ) : (
                  <p>{t('noOtherSessions')}</p>
                )}
              </section>
            </>
          ) : loading.value ? (
            <div class="r-account-profile__loading">
              <NSpin show />
            </div>
          ) : (
            <NAlert type="error">{t('sessionsLoadFailed')}</NAlert>
          )}
          <NModal
            show={!!confirmation.value}
            preset="dialog"
            type="warning"
            title={t('revokeOthers')}
            aria-label={t('revokeOthers')}
            content={t('revokeConfirm', {
              count: confirmation.value?.others.length ?? count,
            })}
            positiveText={t('confirmRevoke')}
            negativeText={t('cancel')}
            positiveButtonProps={{ type: 'error' }}
            negativeButtonProps={{ disabled: saving.value }}
            maskClosable={false}
            closable={false}
            closeOnEsc={!saving.value}
            loading={saving.value}
            onPositiveClick={revoke}
            onUpdateShow={(show) => {
              if (!show && !saving.value) confirmation.value = void 0
            }}
            onAfterLeave={() => {
              if (!count) heading.value?.focus()
            }}
          />
        </div>
      )
    }
  },
})
