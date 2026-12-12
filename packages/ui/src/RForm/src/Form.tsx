import { call } from '@ray-template/composables/vue'
import { NForm, NSpin } from 'naive-ui'
import {
  defineComponent,
  onBeforeUnmount,
  onMounted,
  useTemplateRef,
  watch,
} from 'vue'
import props from './props'
import type { RFormInst } from './types'

export default defineComponent({
  name: 'RForm',
  inheritAttrs: false,
  props,
  setup(props, { expose }) {
    const formRef = useTemplateRef<RFormInst>('formRef')
    let submitting = false
    let disposed = false
    let stopValidation: (() => void) | undefined

    onBeforeUnmount(() => {
      disposed = true
      stopValidation?.()
    })

    /**
     *
     * @param event 表单内冒泡的键盘事件
     *
     * @description
     * 仅提交未被输入控件消费的单行 Enter；校验失败保留表单错误，提交异常交给 Vue 错误处理。
     */
    const submitOnEnter = async (event: KeyboardEvent) => {
      if (
        !props.submitWhenEnter ||
        event.defaultPrevented ||
        event.isComposing ||
        event.key !== 'Enter' ||
        event.shiftKey ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey
      )
        return

      const target = event.target

      // 组合框的 Enter 用于选项确认，多行输入、按钮和可编辑区域保留原生行为。
      if (
        !(target instanceof HTMLInputElement) ||
        ![
          'text',
          'search',
          'email',
          'url',
          'tel',
          'password',
          'number',
        ].includes(target.type) ||
        target.closest('[role="combobox"], [contenteditable="true"]') ||
        !formRef.value
      )
        return

      event.preventDefault()

      // 重复 Enter 仍需拦截原生表单提交，避免绕过校验触发调用方的 onSubmit。
      if (props.loading || props.disabled || submitting || event.repeat) return

      submitting = true

      try {
        let validation
        let stale = false

        // 仅在异步校验期间观察草稿，避免用上一次校验结果提交已修改的内容。
        stopValidation = watch(
          [
            () => props.model,
            () => props.submitWhenEnter,
            () => props.disabled,
            () => props.loading,
          ],
          () => {
            stale = true
          },
          { deep: true, flush: 'sync', once: true },
        )

        try {
          validation = await formRef.value.validate()
        } catch {
          // Naive UI 已在字段上展示校验错误，键盘事件不再制造未处理的拒绝。
          return
        } finally {
          stopValidation()
          stopValidation = void 0
        }

        if (!disposed && !stale) await props.onFinish?.(validation)
      } finally {
        submitting = false
      }
    }

    onMounted(() => {
      // 主动调用 register 方法，满足 useForm 方法正常调用
      const { onRegister } = props

      if (onRegister && formRef.value) {
        call(onRegister, formRef.value)
      }
    })

    expose()

    return {
      formRef,
      submitOnEnter,
    }
  },
  render() {
    const { $attrs, $props, $slots } = this
    const { loading, loadingDescription, autocomplete, ...restProps } = $props

    return (
      <NSpin
        show={loading}
        description={loadingDescription}
        style={{
          height: 'auto',
        }}
      >
        <NForm
          {...$attrs}
          {...restProps}
          {...{ autocomplete, onKeydown: this.submitOnEnter }}
          ref="formRef"
        >
          {{
            ...$slots,
          }}
        </NForm>
      </NSpin>
    )
  },
})
