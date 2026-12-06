import type {
  Component,
  InjectionKey,
  Ref,
  ShallowRef,
  Slots,
  VNode,
} from 'vue'

export type SharedFrameRenderer = () => VNode

export interface LayoutHost {
  frameRoot: Readonly<Ref<HTMLElement | null>>
  sharedFrame: ShallowRef<SharedFrameRenderer | undefined>
  slots: Slots
  draftRenderer: ShallowRef<Component | undefined>
  deferredFromId: Readonly<Ref<string | undefined>>
  openSettings: () => void
  registerSettingsTrigger: () => () => void
  addOutlet: (outlet: HTMLElement) => void
  removeOutlet: (outlet: HTMLElement) => void
}

export const layoutHostKey: InjectionKey<LayoutHost> = Symbol('LayoutHost')

export const layoutFrameKey: InjectionKey<boolean> = Symbol('LayoutFrame')
