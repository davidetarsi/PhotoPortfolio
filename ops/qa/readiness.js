const approvalKeys = [
  'schemaVersion', 'approvalId', 'approvedBy', 'approvedAt', 'planDigest', 'recoveryConfirmed',
  'maintenanceMode', 'maintenanceReason', 'packageNames', 'offsite', 'sourceTransfer',
];
const offsiteKeys = ['backend', 'registeredDestinationId', 'retentionDays'];
const evidenceKeys = ['offsiteVerifiedAt', 'archiveSha256', 'recoveryConfirmed', 'maintenanceAccepted', 'postBootVerified'];
const digestPattern = /^[a-f0-9]{64}$/;

function hasExactKeys(value, expected) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === expected.length && expected.every(key => Object.hasOwn(value, key));
}

function isIsoTimestamp(value) {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
    && Number.isFinite(Date.parse(value));
}

function add(reasons, condition, reason) {
  if (!condition && !reasons.includes(reason)) reasons.push(reason);
}

/** Pure readiness evaluator. Operator ownership is independently enforced by apply guards. */
export function evaluateReadiness({
  approval,
  evidence,
  now = new Date(),
  sourceArchiveSha256,
  registeredDestination,
  approvalSource,
} = {}) {
  const reasons = [];
  const validClock = now instanceof Date && Number.isFinite(now.getTime());
  const checkedAt = validClock ? now.toISOString() : new Date().toISOString();
  add(reasons, validClock, 'CLOCK_INVALID');

  const validApproval = hasExactKeys(approval, approvalKeys);
  add(reasons, validApproval, 'APPROVAL_MALFORMED');
  if (validApproval) {
    add(reasons, approval.schemaVersion === 1
      && typeof approval.approvalId === 'string' && approval.approvalId.trim().length > 0
      && typeof approval.approvedBy === 'string' && approval.approvedBy.trim().length > 0
      && isIsoTimestamp(approval.approvedAt) && digestPattern.test(approval.planDigest), 'APPROVAL_MALFORMED');
    add(reasons, approval.recoveryConfirmed === true, 'RECOVERY_UNCONFIRMED');
    add(reasons, ['reboot', 'selected-packages-and-reboot', 'defer'].includes(approval.maintenanceMode), 'MAINTENANCE_MODE_INVALID');
    add(reasons, typeof approval.maintenanceReason === 'string'
      && (approval.maintenanceMode !== 'defer' || approval.maintenanceReason.trim().length > 0), 'MAINTENANCE_RATIONALE_MISSING');
    add(reasons, Array.isArray(approval.packageNames)
      && approval.packageNames.every(name => typeof name === 'string' && /^[a-z0-9][a-z0-9+.-]{0,63}$/.test(name))
      && new Set(approval.packageNames).size === approval.packageNames.length
      && ((approval.maintenanceMode === 'selected-packages-and-reboot') === (approval.packageNames.length > 0)), 'PACKAGE_POLICY_INVALID');
    add(reasons, hasExactKeys(approval.offsite, offsiteKeys)
      && ['s3', 'sftp'].includes(approval.offsite.backend)
      && typeof approval.offsite.registeredDestinationId === 'string'
      && /^[a-z0-9][a-z0-9-]{0,62}$/.test(approval.offsite.registeredDestinationId)
      && approval.offsite.retentionDays === 30, 'OFFSITE_POLICY_INVALID');
    add(reasons, ['bundle', 'github'].includes(approval.sourceTransfer), 'SOURCE_TRANSFER_INVALID');
    add(reasons, approvalSource === 'operator', 'APPROVAL_NOT_OPERATOR_OWNED');
  }

  const validEvidence = hasExactKeys(evidence, evidenceKeys);
  add(reasons, validEvidence, 'EVIDENCE_MALFORMED');
  if (validEvidence) {
    add(reasons, evidence.recoveryConfirmed === true, 'RECOVERY_UNCONFIRMED');
    add(reasons, evidence.maintenanceAccepted === true, 'MAINTENANCE_NOT_ACCEPTED');
    if (approval?.maintenanceMode === 'defer') {
      add(reasons, typeof approval.maintenanceReason === 'string' && approval.maintenanceReason.trim().length > 0,
        'MAINTENANCE_RATIONALE_MISSING');
    } else {
      add(reasons, evidence.postBootVerified === true, 'POST_BOOT_UNVERIFIED');
    }
    const verifiedTime = evidence.offsiteVerifiedAt;
    const ageMs = validClock && isIsoTimestamp(verifiedTime) ? now.getTime() - Date.parse(verifiedTime) : Number.POSITIVE_INFINITY;
    add(reasons, Number.isFinite(ageMs) && ageMs >= 0, 'OFFSITE_TIMESTAMP_INVALID');
    add(reasons, ageMs <= 24 * 60 * 60 * 1000, 'OFFSITE_STALE');
    add(reasons, digestPattern.test(evidence.archiveSha256), 'ARCHIVE_HASH_INVALID');
    add(reasons, digestPattern.test(sourceArchiveSha256) && evidence.archiveSha256 === sourceArchiveSha256,
      'ARCHIVE_HASH_MISMATCH');
  }

  const matchesRegistry = approval?.offsite?.registeredDestinationId === registeredDestination?.id
    && approval?.offsite?.backend === registeredDestination?.backend;
  add(reasons, matchesRegistry, 'DESTINATION_UNREGISTERED');

  return Object.freeze({
    schemaVersion: 1,
    status: reasons.length === 0 ? 'PASS' : 'BLOCKED',
    checkedAt,
    reasons: Object.freeze(reasons),
    evidence: Object.freeze({
      offsiteVerifiedAt: isIsoTimestamp(evidence?.offsiteVerifiedAt) ? evidence.offsiteVerifiedAt : null,
      archiveSha256: digestPattern.test(evidence?.archiveSha256) ? evidence.archiveSha256 : null,
      recoveryConfirmed: evidence?.recoveryConfirmed === true,
      maintenanceAccepted: evidence?.maintenanceAccepted === true,
      postBootVerified: evidence?.postBootVerified === true,
    }),
  });
}
