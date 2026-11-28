export const mcpPermissions = {
  'profile:read': 'Read your profile',
  'profile:write': 'Change your display name',
  'meetings:read': 'Read your meetings and links',
  'meeting-members:read': 'Read invitee and co-host names',
  'calendar:read': 'Export your meeting calendar files',
  'directory:read': 'Search the member directory',
  'meetings:create': 'Create meetings',
  'meetings:edit': 'Edit meetings you own',
  'meetings:cancel': 'Cancel meetings you own',
  'meetings:rotate': 'Rotate links for meetings you own',
  'invitations:manage': 'Manage invitations for meetings you own',
  'cohosts:manage': 'Manage co-hosts for meetings you own',
  'admin:accounts:read': 'Read workspace accounts',
  'admin:accounts:manage': 'Enable or disable workspace accounts',
  'admin:permissions:write': 'Change who can create meetings',
  'admin:policy:read': 'Read workspace guest policy',
  'admin:policy:write': 'Change workspace guest policy',
  'admin:audit:read': 'Read workspace audit activity',
  'admin:health:read': 'Read workspace service status',
} as const

export type McpScope = keyof typeof mcpPermissions
export const mcpScopes = Object.keys(mcpPermissions) as McpScope[]
export function eligibleMcpScopes(role: 'admin' | 'member', canCreate: boolean) {
  return mcpScopes.filter(scope => (role === 'admin' || !scope.startsWith('admin:')) &&
    (canCreate || scope !== 'meetings:create'))
}

export type McpConnection = {
  id: string
  name: string
  scopes: McpScope[]
  createdAt: string
  expiresAt: string
}
