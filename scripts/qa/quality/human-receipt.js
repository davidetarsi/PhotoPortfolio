import qualityCatalog from '../../../docs/qa/quality-catalog.json' with { type: 'json' };
import { isIP } from 'node:net';

const RECEIPT_KEYS = [
  'schemaVersion',
  'sha',
  'checkedAt',
  'reviewerAlias',
  'device',
  'browser',
  'assistiveTool',
  'zoom',
  'taskId',
  'outcome',
  'notes',
];
const DEVICE_KEYS = ['type', 'model', 'osVersion', 'emulated'];
const BROWSER_KEYS = ['name', 'version'];
const ASSISTIVE_TOOL_KEYS = ['name', 'version'];
const OUTCOMES = new Set(['completed', 'blocked', 'abandoned']);
const PRIVACY_PATTERNS = [
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
  /\b(?:https?:\/\/|www\.)\S+/i,
  /\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?/i,
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/,
  /\b[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){2,7}\b/i,
  /(?:\+?\d[\d\s().-]{7,}\d)/,
  /\b(?:nome|cognome|indirizzo|telefono|email|account|codice fiscale|password|cliente)\s*[:=]/i,
];
const VERSION_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .+_-]{0,63}$/u;
const LABEL_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._+-]{0,63}$/u;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasExactKeys = (value, keys) =>
  object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const cleanLabel = value =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= 64 &&
  value.trim() === value &&
  LABEL_PATTERN.test(value);
const cleanVersion = value => typeof value === 'string' && VERSION_PATTERN.test(value);
const containsSensitivePattern = value =>
  PRIVACY_PATTERNS.some(pattern => pattern.test(value)) ||
  value.split(/\s+/).some(token => isIP(token.replace(/^[([{]+|[)\]},;!?]+$/g, '')) !== 0);
const cleanNotes = value =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= 400 &&
  value.trim() === value &&
  !/[\r\n\t]/.test(value) &&
  !containsSensitivePattern(value);

function validTimestamp(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-](\d{2}):(\d{2}))$/.exec(
    value,
  );
  if (!match || !Number.isFinite(Date.parse(value))) return false;
  const [
    ,
    yearText,
    monthText,
    dayText,
    hourText,
    minuteText,
    secondText,
    ,
    offsetHourText,
    offsetMinuteText,
  ] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return (
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth[month - 1] &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59 &&
    (offsetHourText === undefined || (Number(offsetHourText) <= 23 && Number(offsetMinuteText) <= 59))
  );
}

function catalogChecksByTaskId() {
  const checks = qualityCatalog.checks.filter(
    check =>
      check.sourceSuite === 'human-receipt' &&
      check.area === 'human' &&
      check.manual === true &&
      check.engines.includes('human'),
  );
  const byTaskId = new Map();
  for (const check of checks) {
    if (
      typeof check.sourceCase !== 'string' ||
      !check.sourceCase.trim() ||
      check.sourceCase === 'gap' ||
      byTaskId.has(check.sourceCase)
    ) {
      throw new TypeError('Invalid human receipt');
    }
    byTaskId.set(check.sourceCase, check);
  }
  return byTaskId;
}

function validateReceipt(receipt, { expectedSha, approvedTasks }) {
  if (
    !hasExactKeys(receipt, RECEIPT_KEYS) ||
    receipt.schemaVersion !== 1 ||
    typeof expectedSha !== 'string' ||
    !/^[a-f0-9]{40,64}$/i.test(expectedSha) ||
    typeof receipt.sha !== 'string' ||
    !/^[a-f0-9]{40,64}$/i.test(receipt.sha) ||
    receipt.sha !== expectedSha ||
    !validTimestamp(receipt.checkedAt) ||
    typeof receipt.reviewerAlias !== 'string' ||
    !/^reviewer-[a-z0-9]{1,16}$/.test(receipt.reviewerAlias) ||
    !hasExactKeys(receipt.device, DEVICE_KEYS) ||
    !['phone', 'tablet', 'desktop'].includes(receipt.device.type) ||
    !cleanLabel(receipt.device.model) ||
    !cleanVersion(receipt.device.osVersion) ||
    receipt.device.emulated !== false ||
    !hasExactKeys(receipt.browser, BROWSER_KEYS) ||
    !cleanLabel(receipt.browser.name) ||
    !cleanVersion(receipt.browser.version) ||
    (receipt.assistiveTool !== null &&
      (!hasExactKeys(receipt.assistiveTool, ASSISTIVE_TOOL_KEYS) ||
        !cleanLabel(receipt.assistiveTool.name) ||
        !cleanVersion(receipt.assistiveTool.version))) ||
    typeof receipt.zoom !== 'number' ||
    !Number.isFinite(receipt.zoom) ||
    receipt.zoom <= 0 ||
    typeof receipt.taskId !== 'string' ||
    !approvedTasks.has(receipt.taskId) ||
    !OUTCOMES.has(receipt.outcome) ||
    !cleanNotes(receipt.notes)
  ) {
    throw new TypeError('Invalid human receipt');
  }
}

function observationFor(check, status, reason, metrics = null) {
  return { checkId: check.id, engine: 'human', status, reason, evidencePaths: [], metrics };
}

function metadataForReceipt(receipt) {
  return {
    checkedAt: receipt.checkedAt,
    reviewerAlias: receipt.reviewerAlias,
    device: { ...receipt.device },
    browser: { ...receipt.browser },
    assistiveTool: receipt.assistiveTool === null ? null : { ...receipt.assistiveTool },
    zoom: receipt.zoom,
    outcome: receipt.outcome,
    notes: receipt.notes,
  };
}

/**
 * Converts explicitly approved, self-reported human task receipts to QA observations.
 * Device and browser fields are assertions in the receipt, not authenticated evidence.
 */
export function observationsFromHumanReceipt({ receipt = null, expectedSha, approvedTaskIds } = {}) {
  const catalogByTaskId = catalogChecksByTaskId();
  if (
    !Array.isArray(approvedTaskIds) ||
    approvedTaskIds.length === 0 ||
    approvedTaskIds.some(taskId => typeof taskId !== 'string' || !catalogByTaskId.has(taskId)) ||
    new Set(approvedTaskIds).size !== approvedTaskIds.length ||
    typeof expectedSha !== 'string' ||
    !/^[a-f0-9]{40,64}$/i.test(expectedSha)
  ) {
    throw new TypeError('Invalid human receipt');
  }
  const approvedTasks = new Set(approvedTaskIds);
  if (receipt !== null) validateReceipt(receipt, { expectedSha, approvedTasks });

  return approvedTaskIds.map(taskId => {
    const check = catalogByTaskId.get(taskId);
    if (receipt === null || receipt.taskId !== taskId) {
      return observationFor(check, 'NOT_RUN', 'No receipt was supplied for this approved task');
    }
    const metrics = metadataForReceipt(receipt);
    if (receipt.outcome === 'blocked')
      return observationFor(check, 'BLOCKED', 'The participant could not complete this task', metrics);
    if (receipt.outcome === 'abandoned')
      return observationFor(check, 'CANCELLED', 'The participant abandoned this task', metrics);
    return observationFor(check, 'PASS', null, metrics);
  });
}
