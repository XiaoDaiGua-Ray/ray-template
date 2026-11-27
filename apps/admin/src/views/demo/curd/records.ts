import { getStorageInstance } from '@/utils/cache-backend'
import { uuid } from '@ray-template/utils/core'
import * as v from 'valibot'
import type { WriteResult } from './interactions'

const useRecords = <Row extends { id: string; name: string }>(
  resource: string,
  initial: Row[],
  schema: v.GenericSchema<unknown, Row[]>,
) => {
  const key = `ray-curd-demo:v1:${resource}`
  const load = () => {
    try {
      const saved: unknown = JSON.parse(
        getStorageInstance().getItem(key) ?? 'null',
      )
      const result = v.safeParse(schema, saved)

      return result.success ? result.output : initial
    } catch {
      return initial
    }
  }
  const rows = shallowRef(load())

  const write = (next: Row[]): WriteResult => {
    try {
      getStorageInstance().setItem(key, JSON.stringify(next))
      rows.value = next
    } catch {
      return 'saveFailed'
    }
  }

  const save = (row: Row): WriteResult => {
    const name = row.name.toLowerCase()

    if (
      rows.value.some(
        (item) => item.id !== row.id && item.name.toLowerCase() === name,
      )
    )
      return 'duplicate'

    return write([row, ...rows.value.filter((item) => item.id !== row.id)])
  }

  const remove = (id: string) =>
    write(rows.value.filter((item) => item.id !== id))

  return { rows, save, remove }
}

const tagSchema = v.object({
  id: v.string(),
  name: v.string(),
  note: v.string(),
})

export type Tag = v.InferOutput<typeof tagSchema>
export type TagDraft = Omit<Tag, 'id'>

const tagFixtures: Tag[] = [
  { id: 'design', name: 'Design', note: 'Design reviews' },
  { id: 'review', name: 'Review', note: 'Items awaiting review' },
  { id: 'docs', name: 'Docs', note: 'Documentation work' },
]

export const useTags = () => {
  const { rows, save, remove } = useRecords(
    'tags',
    tagFixtures,
    v.array(tagSchema),
  )
  const writeTag = (id: string, { name, note }: TagDraft) =>
    save({ id, name: name.trim(), note: note.trim() })

  return {
    rows,
    remove,
    create: (draft: TagDraft) => writeTag(uuid(), draft),
    update: writeTag,
  }
}

export const projectStatuses = ['planned', 'active', 'completed'] as const

const projectSchema = v.object({
  id: v.string(),
  name: v.string(),
  owner: v.string(),
  status: v.picklist(projectStatuses),
  summary: v.string(),
  milestones: v.array(
    v.object({
      id: v.string(),
      name: v.string(),
      outcome: v.string(),
    }),
  ),
})

export type Project = v.InferOutput<typeof projectSchema>
export type ProjectDraft = Omit<Project, 'id'>
export type ProjectStatus = Project['status']

export const createProjectDraft = (): ProjectDraft => ({
  name: '',
  owner: '',
  status: 'planned',
  summary: '',
  milestones: [],
})

const projectFixtures: Project[] = [
  {
    id: 'atlas',
    name: 'Atlas portal',
    owner: 'Morgan Lee',
    status: 'active',
    summary: 'Bring internal support requests into one workspace.',
    milestones: [
      {
        id: 'identity',
        name: 'Set up account access',
        outcome: 'Staff can sign in',
      },
      {
        id: 'pilot',
        name: 'Run the pilot',
        outcome: 'Review feedback from two teams',
      },
    ],
  },
  {
    id: 'ridge',
    name: 'Ridge rollout',
    owner: 'Jamie Chen',
    status: 'planned',
    summary: 'Prepare the rollout for partner teams.',
    milestones: [],
  },
  {
    id: 'canvas',
    name: 'Canvas refresh',
    owner: 'Taylor Lin',
    status: 'active',
    summary: '',
    milestones: [],
  },
  {
    id: 'orbit',
    name: 'Orbit reports',
    owner: 'Alex Kim',
    status: 'planned',
    summary: '',
    milestones: [],
  },
  {
    id: 'lantern',
    name: 'Lantern handbook',
    owner: 'Robin Li',
    status: 'completed',
    summary: '',
    milestones: [],
  },
  {
    id: 'waypoint',
    name: 'Waypoint inventory',
    owner: 'Casey Wu',
    status: 'active',
    summary: '',
    milestones: [],
  },
  {
    id: 'harbor',
    name: 'Harbor onboarding',
    owner: 'Morgan Lee',
    status: 'active',
    summary: '',
    milestones: [],
  },
]

export const useProjects = () => {
  const { rows, save, remove } = useRecords(
    'projects',
    projectFixtures,
    v.array(projectSchema),
  )
  const find = (id: string) => rows.value.find((row) => row.id === id)
  const writeProject = (id: string, draft: ProjectDraft) =>
    save({
      id,
      name: draft.name.trim(),
      owner: draft.owner.trim(),
      status: draft.status,
      summary: draft.summary.trim(),
      milestones: draft.milestones.map((milestone) => ({
        ...milestone,
        name: milestone.name.trim(),
        outcome: milestone.outcome.trim(),
      })),
    })

  return {
    rows,
    find,
    remove,
    create: (draft: ProjectDraft) => writeProject(uuid(), draft),
    update: (id: string, draft: ProjectDraft) =>
      find(id) ? writeProject(id, draft) : 'missingRecord',
  }
}
