import { assertApplyAuthorization, sha256Json } from './apply-guard.js';
import { validOperationalApproval } from './approval.js';

/** Construct a reviewable plan only; this module never executes apt or reboots. */
export function prepareMaintenance({ approval, observedPackages, mode = 'dry-run', applyAuthorization } = {}) {
  if (!validOperationalApproval(approval)) throw new Error('MAINTENANCE_APPROVAL_INVALID');
  if (!['dry-run', 'apply'].includes(mode)) throw new Error('MAINTENANCE_MODE_INVALID');
  if (!Array.isArray(observedPackages) || observedPackages.some(name => typeof name !== 'string'
    || !/^[a-z0-9][a-z0-9+.-]{0,63}$/.test(name)) || new Set(observedPackages).size !== observedPackages.length) {
    throw new Error('OBSERVED_PACKAGE_LIST_INVALID');
  }
  const approved = [...approval.packageNames].sort();
  const observed = [...observedPackages].sort();
  if (JSON.stringify(approved) !== JSON.stringify(observed)) throw new Error('PACKAGE_LIST_CHANGED');

  const argvs = approval.maintenanceMode === 'selected-packages-and-reboot'
    ? [['apt-get', '--simulate', 'install', '--only-upgrade', ...approved]] : [];
  const plan = {
    schemaVersion: 1,
    maintenanceMode: approval.maintenanceMode,
    packageNames: approved,
    argvs,
    requiresReboot: approval.maintenanceMode !== 'defer',
    maintenanceReason: approval.maintenanceReason,
  };
  const planDigest = sha256Json(plan);
  if (mode === 'apply') {
    assertApplyAuthorization({ approval, expectedPlanDigest: planDigest, authorization: applyAuthorization,
      requiredGates: ['restrictedCredentialsVerified', 'quotaVerified', 'passwordCustodyVerified', 'offsiteCopyVerified'] });
    throw new Error('MAINTENANCE_APPLY_DISABLED_IN_LOCAL_QA');
  }
  return Object.freeze({ ...plan, planDigest });
}
