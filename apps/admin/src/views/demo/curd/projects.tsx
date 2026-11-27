import { useI18n } from '@/hooks/template/useI18n'
import { RTablePro, useTablePro } from '@ray-template/ui/table-pro'
import type {
  TableProRequest,
  TableProSearchOptions,
  TableProSearchValues,
} from '@ray-template/ui/table-pro'
import { NButton, NFlex, NTag } from 'naive-ui'
import type { DataTableColumns, DataTableSortState } from 'naive-ui'
import DemoPage from '../components/DemoPage'
import {
  projectCreate,
  projectDetail,
  projectEdit,
  ProjectLink,
} from './project-navigation'
import { projectStatuses, useProjects } from './records'
import type { Project } from './records'

const listContext = {
  filters: {} as TableProSearchValues,
  order: false as DataTableSortState['order'],
  page: 1,
  opener: '',
}
const createButtonId = 'curd-project-create'
const detailButtonId = (id: string) => `curd-project-detail-${id}`
const editButtonId = (id: string) => `curd-project-edit-${id}`

export default defineComponent({
  name: 'CurdProjects',
  setup() {
    const { t } = useI18n('curd')
    const projects = useProjects()
    const [registerTable, { isReady, setSearchValues, submitSearch }] =
      useTablePro()
    const order = ref(listContext.order)
    const params = computed(() => ({ order: order.value }))
    const initialFilters = listContext.filters
    const firstPage = listContext.page
    const hasFilters = ref(Object.values(initialFilters).some(Boolean))

    const request: TableProRequest = (query, signal) => {
      signal.throwIfAborted()
      const name =
        typeof query.name === 'string' ? query.name.toLowerCase() : ''
      const rows = projects.rows.value.filter(
        (row) =>
          row.name.toLowerCase().includes(name) &&
          (!query.status || row.status === query.status),
      )

      if (query.order) {
        const direction = query.order === 'ascend' ? 1 : -1

        rows.sort(
          (left, right) => direction * left.name.localeCompare(right.name),
        )
      }

      const page = Number(query.page)
      const pageSize = Number(query.pageSize)
      const start = (page - 1) * pageSize

      return Promise.resolve({
        data: rows.slice(start, start + pageSize),
        total: rows.length,
      })
    }
    const setOrder = (
      sorter: DataTableSortState | DataTableSortState[] | null,
    ) => {
      const sort = Array.isArray(sorter) ? sorter[0] : sorter

      listContext.order = sort?.order ?? false
      order.value = listContext.order
    }
    const clearFilters = () => {
      if (!isReady.value) return

      setSearchValues({ name: '', status: null })
      void submitSearch()
    }
    const search = computed<TableProSearchOptions>(() => ({
      initialValues: initialFilters,
      fields: [
        { type: 'text', key: 'name', label: t('projectName') },
        {
          type: 'select',
          key: 'status',
          label: t('status'),
          options: projectStatuses.map((status) => ({
            value: status,
            label: t(status),
          })),
        },
      ],
      renderActions: () => (
        <NFlex>
          <NButton attrType="submit" type="primary">
            {t('search')}
          </NButton>
          <NButton onClick={clearFilters}>{t('clearFilters')}</NButton>
        </NFlex>
      ),
    }))

    const rememberOpener = (event: MouseEvent, id: string) => {
      if (
        event.button === 0 &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey
      )
        listContext.opener = id
    }

    let restoreFrame = 0

    onMounted(() => {
      const id = listContext.opener

      listContext.opener = ''

      if (!id) return

      restoreFrame = requestAnimationFrame(() => {
        const target =
          document.getElementById(id) ?? document.getElementById(createButtonId)

        target?.focus()
      })
    })
    onScopeDispose(() => cancelAnimationFrame(restoreFrame))

    const columns = computed<DataTableColumns<Project>>(() => [
      {
        title: t('projectName'),
        key: 'name',
        minWidth: 180,
        sorter: true,
        sortOrder: order.value,
        render: ({ id, name }) => (
          <ProjectLink
            id={detailButtonId(id)}
            to={projectDetail(id)}
            text
            primary
            onFollow={(event) => rememberOpener(event, detailButtonId(id))}
          >
            {name}
          </ProjectLink>
        ),
      },
      { title: t('owner'), key: 'owner', minWidth: 134 },
      {
        title: t('status'),
        key: 'status',
        width: 110,
        render: ({ status }) => (
          <NTag
            size="small"
            bordered={false}
            type={status === 'active' ? 'info' : 'default'}
          >
            {t(status)}
          </NTag>
        ),
      },
      {
        title: t('milestones'),
        key: 'milestones',
        width: 110,
        render: ({ milestones }) => milestones.length,
      },
      {
        title: t('actions'),
        key: 'actions',
        width: 90,
        render: ({ id }) => (
          <ProjectLink
            id={editButtonId(id)}
            to={projectEdit(id)}
            text
            onFollow={(event) => rememberOpener(event, editButtonId(id))}
          >
            {t('edit')}
          </ProjectLink>
        ),
      },
    ])

    return () => (
      <DemoPage title={t('projectsTitle')} description={t('projectsIntro')}>
        <RTablePro
          onRegister={registerTable}
          request={request}
          params={params.value}
          columns={columns.value}
          search={search.value}
          pagination={{
            defaultPage: firstPage,
            pageSize: 5,
            showSizePicker: false,
          }}
          onUpdateSorter={setOrder}
          onUpdatePage={(page) => {
            listContext.page = page
          }}
          onSearch={({ values }) => {
            listContext.filters = values
            hasFilters.value = Object.values(values).some(Boolean)
          }}
          tool={false}
          scrollX={640}
        >
          {{
            toolbar: () => (
              <ProjectLink
                id={createButtonId}
                to={projectCreate}
                primary
                onFollow={(event) => rememberOpener(event, createButtonId)}
              >
                {t('createProject')}
              </ProjectLink>
            ),
            empty: () => (
              <NFlex vertical align="center" size={8}>
                {t(hasFilters.value ? 'noMatches' : 'noProjects')}
                {hasFilters.value && (
                  <NButton text onClick={clearFilters}>
                    {t('clearFilters')}
                  </NButton>
                )}
              </NFlex>
            ),
          }}
        </RTablePro>
      </DemoPage>
    )
  },
})
