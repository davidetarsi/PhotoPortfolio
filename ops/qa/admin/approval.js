/** Strict schema shared by export and maintenance; packet gates are validated separately. */
export function validOperationalApproval(approval) {
  const keys = ['schemaVersion', 'approvalId', 'approvedBy', 'approvedAt', 'planDigest', 'recoveryConfirmed',
    'maintenanceMode', 'maintenanceReason', 'packageNames', 'offsite', 'sourceTransfer'];
  return approval && typeof approval === 'object' && !Array.isArray(approval)
    && Object.keys(approval).length === keys.length && keys.every(key => Object.hasOwn(approval, key))
    && approval.schemaVersion === 1 && typeof approval.approvalId === 'string' && approval.approvalId.trim()
    && typeof approval.approvedBy === 'string' && approval.approvedBy.trim()
    && typeof approval.approvedAt === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(approval.approvedAt)
    && Number.isFinite(Date.parse(approval.approvedAt)) && /^[a-f0-9]{64}$/.test(approval.planDigest ?? '')
    && approval.recoveryConfirmed === true && ['defer', 'reboot', 'selected-packages-and-reboot'].includes(approval.maintenanceMode)
    && typeof approval.maintenanceReason === 'string' && approval.maintenanceReason.trim()
    && Array.isArray(approval.packageNames) && approval.packageNames.every(name => typeof name === 'string'
      && /^[a-z0-9][a-z0-9+.-]{0,63}$/.test(name))
    && new Set(approval.packageNames).size === approval.packageNames.length
    && ((approval.maintenanceMode === 'selected-packages-and-reboot') === (approval.packageNames.length > 0))
    && approval.offsite && Object.keys(approval.offsite).length === 3
    && ['s3', 'sftp'].includes(approval.offsite.backend)
    && typeof approval.offsite.registeredDestinationId === 'string'
    && /^[a-z0-9][a-z0-9-]{0,62}$/.test(approval.offsite.registeredDestinationId)
    && approval.offsite.retentionDays === 30 && ['bundle', 'github'].includes(approval.sourceTransfer);
}
