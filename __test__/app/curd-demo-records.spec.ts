import { useMemoryCache } from '@/utils/cache-backend'
import {
  createProjectDraft,
  useProjects,
  useTags,
} from '@/views/demo/curd/records'
import { beforeEach, describe, expect, it } from 'vitest'

describe('CURD demo records', () => {
  beforeEach(useMemoryCache)

  it('loads saved project milestones on a new page and removes them with the project', () => {
    const projects = useProjects()
    const draft = {
      ...createProjectDraft(),
      name: 'Release review',
      owner: 'Demo owner',
      milestones: [
        { id: 'review', name: 'Check the release', outcome: 'Sign off' },
      ],
    }

    expect(projects.create(draft)).toBeUndefined()
    const saved = useProjects()
    const id = saved.rows.value.find(({ name }) => name === draft.name)!.id

    expect(saved.find(id)).toMatchObject(draft)
    expect(saved.update(id, { ...draft, name: 'Atlas portal' })).toBe(
      'duplicate',
    )
    expect(useProjects().find(id)).toMatchObject(draft)
    expect(saved.remove(id)).toBeUndefined()
    expect(useProjects().find(id)).toBeUndefined()
    expect(useProjects().update(id, draft)).toBe('missingRecord')
  })

  it('keeps an explicitly emptied tag list on reopen', () => {
    const tags = useTags()

    for (const { id } of tags.rows.value)
      expect(tags.remove(id)).toBeUndefined()

    expect(useTags().rows.value).toEqual([])
  })
})
