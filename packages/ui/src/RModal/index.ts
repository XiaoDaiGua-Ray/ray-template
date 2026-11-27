import type { ExtractPublicPropTypes } from 'vue'
import type { UseModalReturn } from './src/hooks/useModal'
import RModal from './src/Modal'
import modalProps from './src/props'
import type * as RModalType from './src/types'

export type ModalProps = ExtractPublicPropTypes<typeof modalProps>
export type { RModalType, UseModalReturn }

export { RModal, modalProps }
export {
  /**
   *
   * @deprecated 改用 Naive UI 的 useModal 或声明式 RModal。
   */
  default as useModal,
} from './src/hooks/useModal'
