import { ALLOWED_TOOLS, type AllowedToolName } from './validators.ts';

export interface PermissionCheckResult {
  allowed: boolean;
  requiresApproval: boolean;
  reason?: string;
}

export function checkToolPermission(
  userId: string,
  toolName: string,
  validatedArgs: Record<string, unknown>,
  approvedActions: Set<string>
): PermissionCheckResult {
  if (!userId) {
    return { allowed: false, requiresApproval: false, reason: 'Missing authenticated user context.' };
  }

  if (!ALLOWED_TOOLS.includes(toolName as AllowedToolName)) {
    return {
      allowed: false,
      requiresApproval: false,
      reason: `Tool "${toolName}" is blocked by safety allowlist policy.`,
    };
  }

  // Require explicit human confirmation for destructive operations
  if (toolName === 'save_notes' && validatedArgs.action === 'delete') {
    const approvalKey = `save_notes:delete:${String(validatedArgs.note_id || '')}`;
    if (!approvedActions.has(approvalKey)) {
      return {
        allowed: false,
        requiresApproval: true,
        reason: `Deleting saved note "${String(validatedArgs.note_id || 'unknown')}" is a destructive operation and requires explicit user confirmation.`,
      };
    }
  }

  return { allowed: true, requiresApproval: false };
}
