import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

const gateKeys = ['restrictedCredentialsVerified', 'quotaVerified', 'passwordCustodyVerified', 'offsiteCopyVerified', 'scheduleApproved'];

function hash(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function rootOwnedFile(input, expectedDigest) {
  if (typeof input !== 'string' || !path.isAbsolute(input)) throw new Error('APPLY_PATH_INVALID');
  const absolute = path.resolve(input);
  let current = path.parse(absolute).root;
  try {
    for (const part of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
      current = path.join(current, part);
      if (lstatSync(current).isSymbolicLink()) throw new Error('APPLY_SYMLINK_REJECTED');
    }
    if (realpathSync(absolute) !== absolute) throw new Error('APPLY_SYMLINK_REJECTED');
    const details = statSync(absolute);
    if (!details.isFile() || details.uid !== 0 || (details.mode & 0o022) !== 0) throw new Error('APPLY_OWNER_REQUIRED');
    const bytes = readFileSync(absolute);
    if (expectedDigest && hash(bytes) !== expectedDigest) throw new Error('APPLY_DIGEST_CHANGED');
    return bytes;
  } catch (error) {
    if (error instanceof Error && /^APPLY_/.test(error.message)) throw error;
    throw new Error('APPLY_FILE_INVALID');
  }
}

export function validateApplyPacket({ packet, registry, approval, expectedPlanDigest, programSha256,
  requiredGates = ['restrictedCredentialsVerified', 'quotaVerified', 'passwordCustodyVerified'] } = {}) {
  if (!packet || Object.keys(packet).sort().join(',') !== 'approval,gates,programSha256,schemaVersion'
    || packet.schemaVersion !== 1 || packet.approval?.planDigest !== expectedPlanDigest
    || approval?.planDigest !== expectedPlanDigest || stable(packet.approval) !== stable(approval)
    || packet.programSha256 !== programSha256
    || !packet.gates || Object.keys(packet.gates).length !== gateKeys.length
    || gateKeys.some(key => typeof packet.gates[key] !== 'boolean')
    || !Array.isArray(requiredGates) || requiredGates.some(key => !gateKeys.includes(key) || packet.gates[key] !== true)) {
    throw new Error('APPLY_GATE_OR_DIGEST_INVALID');
  }
  if (!registry || Object.keys(registry).sort().join(',') !== 'destinations,schemaVersion'
    || registry.schemaVersion !== 1 || !Array.isArray(registry.destinations)) {
    throw new Error('APPLY_REGISTRY_INVALID');
  }
  return Object.freeze({ destinations: Object.freeze(registry.destinations), gates: Object.freeze(packet.gates) });
}

/** Read and validate operator-owned approval, program, and destination registry before any spawn. */
export function assertApplyAuthorization({ approval, expectedPlanDigest, authorization, requiredGates } = {}) {
  if (!authorization || typeof authorization !== 'object'
    || Object.keys(authorization).sort().join(',') !== 'approvalPacketPath,programPath,registryPath') {
    throw new Error('APPLY_OPERATOR_PACKET_REQUIRED');
  }
  if (!process.argv[1] || path.resolve(authorization.programPath) !== path.resolve(process.argv[1])) {
    throw new Error('APPLY_PROGRAM_MISMATCH');
  }
  const packetBytes = rootOwnedFile(authorization.approvalPacketPath);
  const registryBytes = rootOwnedFile(authorization.registryPath);
  const programBytes = rootOwnedFile(authorization.programPath);
  let packet;
  let registry;
  try {
    packet = JSON.parse(packetBytes.toString('utf8'));
    registry = JSON.parse(registryBytes.toString('utf8'));
  } catch {
    throw new Error('APPLY_PACKET_MALFORMED');
  }
  return validateApplyPacket({ packet, registry, approval, expectedPlanDigest, programSha256: hash(programBytes), requiredGates });
}

export function verifyOperatorFile(input, expectedDigest) {
  return rootOwnedFile(input, expectedDigest);
}

export function assertOperatorPath(input) {
  if (typeof input !== 'string' || !path.isAbsolute(input)) throw new Error('APPLY_PATH_INVALID');
  const absolute = path.resolve(input);
  let current = path.parse(absolute).root;
  try {
    for (const part of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
      current = path.join(current, part);
      if (lstatSync(current).isSymbolicLink()) throw new Error('APPLY_SYMLINK_REJECTED');
    }
    if (realpathSync(absolute) !== absolute) throw new Error('APPLY_SYMLINK_REJECTED');
    const details = statSync(absolute);
    if (!details.isFile() || details.uid !== 0 || (details.mode & 0o022) !== 0) throw new Error('APPLY_OWNER_REQUIRED');
  } catch (error) {
    if (error instanceof Error && /^APPLY_/.test(error.message)) throw error;
    throw new Error('APPLY_FILE_INVALID');
  }
}

export function sha256Json(value) {
  return hash(Buffer.from(stable(value)));
}
