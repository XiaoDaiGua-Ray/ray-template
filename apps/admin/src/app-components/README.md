## Purpose

This directory contains components closely coupled to the template:

- app: Components bound to template data.
- provider: Components that provide template services through injection.

## Pages and providers

- `AppPageHeader` standardizes the eyebrow, main title, description, and right-side actions. Pages retain their own body layouts; do not wrap business content here.
- `AppShareLink` defaults to a compact entry point. The dashboard and the resource dialog on the sign-in page use `variant="cards"` for named links.
- `AppAvatar` reads the avatar and name from the signing store and retains Naive UI size, shape and object-fit props. `avatarSize` remains an optional legacy size override. Its button remains keyboard focusable.
- `AppGlobalSpin` binds visibility to runtime state and merges caller theme overrides over its default opacity. It forwards the remaining Spin props and slots.
- `AppAccessHeader` shares the workspace name, appearance menu and language controls between sign-in and unlock. It reads the sidebar title and falls back to the localized workspace label. It exposes no account actions.
- `AppPasswordReveal` provides a keyboard-accessible button in the password field on sign-in and lock setup. The form owns visibility and supplies the localized label and input ID. The unlock field stays masked.
- `AppLockScreen` and `UnlockScreen` share `LockForm` for temporary passwords in mock mode. Setup checks storage before locking. A failed sign-out preserves the previous lock. The real backend requires a fresh sign-in. The clock updates on minute boundaries, pauses in hidden documents and releases its timer on unmount.
- `AppNaiveGlobalProvider` supplies Naive UI context and `window.$message`, `$notification`, `$dialog`, and `$loadingBar`. Discrete notification instances initialize and dispose with the provider and track theme/locale changes. Use them only while the provider is mounted.
- `AppWatermarkProvider` provides the global watermark entry point; `useWatermark` controls visibility and content. Change the provider's mount location to limit its coverage.
- `AppRequestCancelerProvider` cancels old requests before route updates. Default layout content mounts it; custom content slots must retain the required cancellation behavior.

Keep component introductions in documents like this one rather than large blocks before declarations. Follow the [shared comment style](../../../../docs/comment-style.md) for comment placement and formatting.
