import { ConflictException } from '@nestjs/common'
import { audit, db, transaction } from './db'
import { lockAdmin, type AdminActor } from './auth'

export type WorkspacePolicy = { allowGuests: boolean; version: number }

export async function getWorkspacePolicy(): Promise<WorkspacePolicy> {
  const { rows: [row] } = await db.query<WorkspacePolicy>('SELECT allow_guests AS "allowGuests",version FROM workspace_policy WHERE singleton')
  if (!row) throw new Error('Workspace policy is missing')
  return row
}

export async function updateWorkspacePolicy(actor: AdminActor, policy: WorkspacePolicy): Promise<WorkspacePolicy> {
  return transaction(async connection => {
    await lockAdmin(connection, actor)
    const { rows: [changed] } = await connection.query<WorkspacePolicy>(`
      UPDATE workspace_policy SET allow_guests=$1,version=version+1
      WHERE singleton AND version=$2 RETURNING allow_guests AS "allowGuests",version`, [policy.allowGuests, policy.version])
    if (!changed) throw new ConflictException('Workspace settings changed. Reload them before saving.')
    await audit(connection, actor.id, 'admin.workspace-policy', null)
    return changed
  })
}
