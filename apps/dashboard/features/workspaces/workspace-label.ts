import { type WorkspaceRoleLabelKey, workspaceRoleLabelKey } from "@/features/access/roles";

/**
 * What tells same-named workspaces apart in the switcher, "Admin · 3 members": the role's key in the `role`
 * messages and the member count, for the `workspaces.details` message.
 */
export function workspaceDetails({ role, memberCount }: { role: string; memberCount: number }): {
  roleKey: WorkspaceRoleLabelKey;
  count: number;
} {
  return { roleKey: workspaceRoleLabelKey(role), count: memberCount };
}
