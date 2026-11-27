# CURD 交互示例

Ray Admin 的「CURD 示例」菜单包含两套业务。下方可直接运行，每个示例使用独立的演示数据。后台菜单中的修改保存在当前浏览器会话，内嵌示例刷新后会恢复初始数据。

初始路由配置包含这两个菜单项。已有路由快照可以从初始配置取出「CURD 示例」分组并合并到当前配置。

<script setup>
import AdminExample from '../examples/AdminExample.vue'
</script>

## 简单示例：标签管理 {#tags}

在工具栏新增标签，或从行操作编辑现有标签。两个动作分别提供默认值或现有记录，并把各自的保存函数交给同一个短表单。点击标签名称可在抽屉里快速查看备注，原列表保留在原处。

编辑器用 `useForm` 校验表单，通过 `show` 控制弹窗显隐。离开草稿与删除确认使用 Naive UI 的 `useDialog`。

试着输入已有的标签名，例如 `Design`。保存失败后，表单会保留输入。修改一个字段后按 Esc，可以选择继续编辑或放弃更改。删除确认会显示目标标签。

<AdminExample path="/curd/tags" title="简单 CURD：标签管理" :height="520" />

::: details 查看标签示例源码
<<< ../../admin/src/views/demo/curd/tags.tsx

<<< ../../admin/src/views/demo/curd/TagEditorModal.tsx
:::

## 复杂示例：项目与里程碑 {#projects}

项目列表有名称和状态筛选、排序及分页，使用 `useTablePro` 清除筛选并重新查询。新增、详情和编辑各有独立路由。新增和编辑复用同一个编辑器，详情页用只读内容展示基本信息和里程碑。

1. 筛选「进行中」，打开一个项目详情，再进入编辑。
2. 修改负责人或添加里程碑。取消时可保留草稿继续编辑，或放弃更改并返回详情。
3. 保存后，详情会展示新值。返回列表时，会恢复应用过的筛选、排序和页码。
4. 从列表直接编辑，则保存或取消后回到列表。删除项目时，确认弹窗会说明里程碑也将删除。

<AdminExample path="/curd/projects" title="复杂 CURD：项目与里程碑" :height="780" />

::: details 查看项目列表与动作容器源码
<<< ../../admin/src/views/demo/curd/projects.tsx

<<< ../../admin/src/views/demo/curd/project-create.tsx

<<< ../../admin/src/views/demo/curd/project-edit.tsx

<<< ../../admin/src/views/demo/curd/project-detail.tsx

<<< ../../admin/src/views/demo/curd/ProjectEditor.tsx
:::

[第一个业务页面](./first-page) · [路由、菜单与权限](./routing)
