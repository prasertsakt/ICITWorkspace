// OFI Hub Service — Manages Opportunity for Improvement (OFI) tracking
// Syncs OFI items from Internal Audit Reports and tracks implementation progress
// Follows the same real-time Firestore + localStorage pattern as imsService.js

import { db, isFirebaseConfigured } from './firebase';
import { logActivity } from './activityLogService';
import { cleanForFirestore, sendEditUnlockEmail } from './imsService';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
} from 'firebase/firestore';

const LOCAL_KEY_OFI_ITEMS = 'icit_ims_ofi_items';

// OFI Implementation Status
export const OFI_IMPLEMENT_OPTIONS = {
  YES: 'YES',
  NO: 'NO',
  PENDING: '', // Not yet decided
};

export const OFI_STATUS_OPTIONS = {
  ON_PROCESS: 'ON_PROCESS',
  COMPLETED: 'COMPLETED',
};

export const OFI_STATUS_CONFIG = {
  ON_PROCESS: {
    label: 'กำลังดำเนินการ (On Process)',
    shortLabel: 'กำลังดำเนินการ',
    color: '#2563EB',
    bg: '#EFF6FF',
    border: '#BFDBFE',
  },
  COMPLETED: {
    label: 'เสร็จสิ้น (Completed)',
    shortLabel: 'เสร็จสิ้น',
    color: '#059669',
    bg: '#ECFDF5',
    border: '#A7F3D0',
  },
};

// Pub/Sub Single Shared Listener Cache
let ofiSubscribers = [];
let sharedOfiUnsubscribe = null;
let cachedOfiItems = null;

function notifyOfiSubscribers(data) {
  cachedOfiItems = data;
  ofiSubscribers.forEach((cb) => {
    try {
      cb(data);
    } catch (e) {
      console.error('OFI subscriber error:', e);
    }
  });
}

/**
 * Subscribe to all OFI items with real-time Firestore sync & local fallback
 */
export function subscribeOfiItems(callback) {
  ofiSubscribers.push(callback);

  // Send cached or local data immediately
  if (cachedOfiItems) {
    callback(cachedOfiItems);
  } else if (typeof window !== 'undefined') {
    const raw = localStorage.getItem(LOCAL_KEY_OFI_ITEMS);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        cachedOfiItems = parsed;
        callback(parsed);
      } catch (e) {
        callback([]);
      }
    } else {
      callback([]);
    }
  }

  // Multi-tab real-time storage event listener
  const handleStorageChange = (e) => {
    if (!e || e.key === LOCAL_KEY_OFI_ITEMS) {
      try {
        const raw = localStorage.getItem(LOCAL_KEY_OFI_ITEMS);
        const list = JSON.parse(raw || '[]');
        cachedOfiItems = list;
        callback(list);
      } catch (err) {}
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorageChange);
  }

  // Start shared Firestore listener if not already active
  if (isFirebaseConfigured && db && !sharedOfiUnsubscribe) {
    try {
      const ofiRef = collection(db, 'ims_ofi_hub');
      sharedOfiUnsubscribe = onSnapshot(
        ofiRef,
        (snapshot) => {
          if (!snapshot.empty) {
            const list = [];
            snapshot.forEach((docSnap) => {
              list.push({ id: docSnap.id, ...docSnap.data() });
            });
            list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
            if (typeof window !== 'undefined') {
              localStorage.setItem(LOCAL_KEY_OFI_ITEMS, JSON.stringify(list));
            }
            notifyOfiSubscribers(list);
          } else {
            if (typeof window !== 'undefined') {
              localStorage.setItem(LOCAL_KEY_OFI_ITEMS, '[]');
            }
            notifyOfiSubscribers([]);
          }
        },
        (error) => {
          console.warn('Firestore ims_ofi_hub onSnapshot error:', error);
        }
      );
    } catch (e) {
      console.warn('Failed to listen to Firestore ims_ofi_hub:', e);
    }
  }

  return () => {
    ofiSubscribers = ofiSubscribers.filter((cb2) => cb2 !== callback);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorageChange);
    }
    if (ofiSubscribers.length === 0 && sharedOfiUnsubscribe) {
      sharedOfiUnsubscribe();
      sharedOfiUnsubscribe = null;
    }
  };
}

/**
 * Import OFI items from Internal Audit Reports for a given fiscal year
 * Supports both legacy single-item audits and multi-item audits (auditItems with per-item result === 'OFI')
 * Only DCC or MR (or Admin) can trigger this action
 * Checks for duplicates against existing OFI records to prevent duplicate entries
 */
export async function importOfiFromAudits(fiscalYear, audits, actor) {
  const yearAudits = (audits || []).filter(
    (a) => String(a.auditYear) === String(fiscalYear)
  );

  // Expand each audit into individual OFI candidates (supports per-item results in auditItems)
  const ofiCandidates = [];
  for (const audit of yearAudits) {
    if (Array.isArray(audit.auditItems) && audit.auditItems.length > 0) {
      const hasAnyItemResult = audit.auditItems.some((it) => !!it.result);
      if (hasAnyItemResult) {
        audit.auditItems.forEach((it, idx) => {
          if (it.result === 'OFI') {
            ofiCandidates.push({
              audit,
              sourceAuditItemId: it.id || `item-${idx + 1}`,
              sourceItem: it.item || '',
              sourceClauses: it.clauses || '',
              sourceExpectedEvidence: it.expectedEvidence || '',
              sourceFindings: it.findings || audit.findings || '',
              sourceFoundEvidences: Array.isArray(it.foundEvidences) ? it.foundEvidences : (Array.isArray(audit.foundEvidences) ? audit.foundEvidences : []),
              sourceRecommendation: it.recommendation || audit.recommendation || '',
            });
          }
        });
      } else if (audit.result === 'OFI' || audit.overallResult === 'OFI') {
        // Legacy fallback when auditItems exist without per-item result
        ofiCandidates.push({
          audit,
          sourceAuditItemId: '',
          sourceItem: audit.item || '',
          sourceClauses: audit.clauses || '',
          sourceExpectedEvidence: audit.expectedEvidence || '',
          sourceFoundEvidences: Array.isArray(audit.foundEvidences) ? audit.foundEvidences : [],
        });
      }
    } else if (audit.result === 'OFI' || audit.overallResult === 'OFI') {
      ofiCandidates.push({
        audit,
        sourceAuditItemId: '',
        sourceItem: audit.item || '',
        sourceClauses: audit.clauses || '',
        sourceExpectedEvidence: audit.expectedEvidence || '',
        sourceFoundEvidences: Array.isArray(audit.foundEvidences) ? audit.foundEvidences : [],
      });
    }
  }

  // Get existing OFI items for this year from cache / local storage to avoid duplicates
  let allExisting = cachedOfiItems ? [...cachedOfiItems] : [];
  if (allExisting.length === 0 && typeof window !== 'undefined') {
    try {
      allExisting = JSON.parse(localStorage.getItem(LOCAL_KEY_OFI_ITEMS) || '[]');
    } catch (e) {
      allExisting = [];
    }
  }

  const existingInYear = allExisting.filter(
    (item) => String(item.fiscalYear) === String(fiscalYear)
  );

  // Set of known item IDs
  const existingItemIds = new Set(
    existingInYear.map((item) => item.id).filter(Boolean)
  );

  // Robust duplicate checker supporting per-item granularity
  const isDuplicate = (candidate) => {
    const { audit, sourceAuditItemId, sourceItem, sourceClauses } = candidate;

    // 1. Direct record ID match
    if (existingItemIds.has(audit.id)) {
      return true;
    }

    const topicNorm = (audit.topic || '').trim().toLowerCase();
    const clausesNorm = (sourceClauses || '').trim().toLowerCase();
    const itemTextNorm = (sourceItem || '').trim().toLowerCase();

    return existingInYear.some((existing) => {
      // 2. Same sourceAuditId check
      if (existing.sourceAuditId && existing.sourceAuditId === audit.id) {
        // Both have sourceAuditItemId -> compare item IDs directly
        if (sourceAuditItemId && existing.sourceAuditItemId) {
          return existing.sourceAuditItemId === sourceAuditItemId;
        }
        // Legacy existing record (no sourceAuditItemId)
        if (!sourceAuditItemId) {
          return true;
        }
        // Legacy record imported before per-item tracking: match by item text or clauses
        const exItemNorm = (existing.sourceItem || existing.item || '').trim().toLowerCase();
        if (itemTextNorm && exItemNorm && (exItemNorm === itemTextNorm || exItemNorm.includes(itemTextNorm))) {
          return true;
        }
        return false;
      }

      // 3. Normalized Topic + Item + Clauses matching (prevents cross-record duplicates)
      const exTopic = (existing.sourceAuditTopic || '').trim().toLowerCase();
      const exClauses = (existing.sourceClauses || '').trim().toLowerCase();
      const exItem = (existing.sourceItem || existing.item || '').trim().toLowerCase();

      if (topicNorm && exTopic === topicNorm) {
        if (itemTextNorm && exItem === itemTextNorm && (!clausesNorm || !exClauses || exClauses === clausesNorm)) {
          return true;
        }
      }
      return false;
    });
  };

  const newItems = [];
  let skippedCount = 0;
  const now = new Date().toISOString();

  for (const candidate of ofiCandidates) {
    const {
      audit,
      sourceAuditItemId,
      sourceItem,
      sourceClauses,
      sourceExpectedEvidence,
      sourceFindings,
      sourceFoundEvidences,
      sourceRecommendation,
    } = candidate;
    if (isDuplicate(candidate)) {
      skippedCount++;
      continue; // Skip duplicate
    }

    const ofiItem = {
      id: `ofi-${fiscalYear}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      fiscalYear: String(fiscalYear),
      sourceAuditId: audit.id,
      sourceAuditItemId: sourceAuditItemId || '',
      sourceAuditTopic: audit.topic || '',
      sourceClauses: sourceClauses || '',
      sourceItem: sourceItem || '',
      sourceExpectedEvidence: sourceExpectedEvidence || '',
      sourceFindings: sourceFindings !== undefined ? sourceFindings : (audit.findings || ''),
      sourceFoundEvidences: Array.isArray(sourceFoundEvidences) ? sourceFoundEvidences : (Array.isArray(audit.foundEvidences) ? audit.foundEvidences : []),
      sourceRecommendation: sourceRecommendation !== undefined ? sourceRecommendation : (audit.recommendation || ''),
      sourceStandard: audit.isoStandard || audit.standard || 'IMS 9001/27001',
      sourceAuditDate: audit.auditDate || '',
      sourceAuditors: audit.auditors || [],
      sourceAuditorName: audit.auditor1Name || '',
      sourceAuditees: audit.auditees || [],
      sourceAuditeeName: audit.auditee1Name || '',
      implement: '',
      status: '',
      remark: '',
      departments: [],
      assignees: [],
      detailsHtml: '',
      importedAt: now,
      importedBy: actor?.name || actor?.email || '',
      syncedAt: now,
      syncedBy: actor?.name || actor?.email || '',
      createdAt: now,
      updatedAt: now,
      updatedBy: actor?.name || actor?.email || '',
    };

    newItems.push(ofiItem);
  }

  if (newItems.length > 0) {
    // 1. Update local cache immediately
    const currentList = cachedOfiItems ? [...cachedOfiItems] : allExisting;
    const updatedList = [...newItems, ...currentList];
    cachedOfiItems = updatedList;

    if (typeof window !== 'undefined') {
      localStorage.setItem(LOCAL_KEY_OFI_ITEMS, JSON.stringify(updatedList));
    }
    notifyOfiSubscribers(updatedList);

    // 2. Batch commit to Firestore in a single network round-trip
    if (isFirebaseConfigured && db) {
      try {
        const batch = writeBatch(db);
        newItems.forEach((item) => {
          const docRef = doc(db, 'ims_ofi_hub', item.id);
          batch.set(docRef, cleanForFirestore(item));
        });
        await batch.commit();
      } catch (err) {
        console.warn('Failed to batch save OFI items to Firestore:', err);
      }
    }
  }

  // Log activity
  try {
    logActivity({
      category: 'IMS_OFI',
      action: 'IMPORT_OFI',
      details: `นำเข้า OFI จาก Internal Audit Report ปีงบประมาณ ${fiscalYear} — พบทั้งหมด ${ofiCandidates.length} รายการ, นำเข้าใหม่ ${newItems.length} รายการ, ข้ามรายการซ้ำ ${skippedCount} รายการ`,
      actorEmail: actor?.email,
      actorName: actor?.name,
      metadata: {
        fiscalYear,
        totalOfi: ofiCandidates.length,
        newItems: newItems.length,
        skipped: skippedCount,
      },
    });
  } catch (e) {}

  return { totalOfi: ofiCandidates.length, newItems: newItems.length, skippedCount };
}

// Backward compatibility alias
export const syncOfiFromAudits = importOfiFromAudits;

/**
 * Save/Update an OFI item
 */
export async function saveOfiItem(item, actor, isSync = false) {
  const now = new Date().toISOString();
  const payload = {
    ...item,
    updatedAt: now,
    updatedBy: actor?.name || actor?.email || '',
  };

  // Update local cache
  const currentList = cachedOfiItems ? [...cachedOfiItems] : [];
  const existingIndex = currentList.findIndex((i) => i.id === payload.id);
  if (existingIndex >= 0) {
    currentList[existingIndex] = payload;
  } else {
    currentList.unshift(payload);
  }

  cachedOfiItems = currentList;
  if (typeof window !== 'undefined') {
    localStorage.setItem(LOCAL_KEY_OFI_ITEMS, JSON.stringify(currentList));
  }
  notifyOfiSubscribers(currentList);

  // Save to Firestore
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(
        doc(db, 'ims_ofi_hub', payload.id),
        cleanForFirestore(payload),
        { merge: true }
      );
    } catch (err) {
      console.warn('Failed to save OFI item to Firestore:', err);
    }
  }

  // Log activity for non-sync saves
  if (!isSync) {
    try {
      logActivity({
        category: 'IMS_OFI',
        action: existingIndex >= 0 ? 'UPDATE_OFI' : 'CREATE_OFI',
        details: `${existingIndex >= 0 ? 'อัพเดต' : 'สร้าง'} OFI: ${payload.sourceAuditTopic || payload.id}`,
        actorEmail: actor?.email,
        actorName: actor?.name,
        metadata: { ofiId: payload.id, fiscalYear: payload.fiscalYear },
      });
    } catch (e) {}
  }

  return payload;
}

/**
 * Delete an OFI item
 */
export async function deleteOfiItem(id) {
  const currentList = (cachedOfiItems || []).filter((i) => i.id !== id);
  cachedOfiItems = currentList;

  if (typeof window !== 'undefined') {
    localStorage.setItem(LOCAL_KEY_OFI_ITEMS, JSON.stringify(currentList));
  }
  notifyOfiSubscribers(currentList);

  if (isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, 'ims_ofi_hub', id));
    } catch (err) {
      console.warn('Failed to delete OFI item from Firestore:', err);
    }
  }
}

/**
 * Base edit permission check (ignoring yearly edit lock)
 */
export function getBaseOfiEditPermission(user, personnel, yearConfig, ofiItem, isAdmin) {
  if (isAdmin) return 'FULL';

  const userEmail = (user?.email || personnel?.email || '').toLowerCase().trim();
  const personId = personnel?.id;

  // Check DCC
  if (yearConfig?.dccEmail && yearConfig.dccEmail.toLowerCase().trim() === userEmail) return 'FULL';
  if (yearConfig?.dccId && personId && yearConfig.dccId === personId) return 'FULL';

  // Check MR (supports mrList array and legacy mrEmail/mrId)
  if (Array.isArray(yearConfig?.mrList) && yearConfig.mrList.some(
    (m) => (m.id && personId && m.id === personId) || (m.email && userEmail && m.email.toLowerCase().trim() === userEmail)
  )) return 'MR';
  if (yearConfig?.mrEmail && yearConfig.mrEmail.toLowerCase().trim() === userEmail) return 'MR';
  if (yearConfig?.mrId && personId && yearConfig.mrId === personId) return 'MR';

  // Check Assignee (ผู้รับผิดชอบ)
  if (ofiItem?.assignees && Array.isArray(ofiItem.assignees)) {
    const isAssignee = ofiItem.assignees.some(
      (a) =>
        (a.id && a.id === personId) ||
        (a.email && a.email.toLowerCase().trim() === userEmail)
    );
    if (isAssignee) return 'ASSIGNEE';
  }

  return 'VIEW';
}

/**
 * Check if the user can edit an OFI item (respects yearly ofiEditingDisabled lock):
 * - Admin & DCC: always FULL access
 * - MR & Assignee: locked to 'VIEW' when yearConfig.ofiEditingDisabled is true UNLESS ofiItem.editUnlocked is true
 * - Others: view-only
 */
export function getOfiEditPermission(user, personnel, yearConfig, ofiItem, isAdmin) {
  const basePerm = getBaseOfiEditPermission(user, personnel, yearConfig, ofiItem, isAdmin);
  if (basePerm === 'FULL') return 'FULL'; // Admin or DCC
  if (yearConfig?.ofiEditingDisabled && !ofiItem?.editUnlocked) {
    return 'VIEW';
  }
  return basePerm;
}

/**
 * Request permission to unlock & edit a specific OFI item when yearly editing is disabled
 */
export async function requestOfiEditUnlock(ofiId, reason, actor, recipientEmails = []) {
  const trimmedReason = (reason || '').trim();
  if (!trimmedReason) {
    throw new Error('กรุณาระบุเหตุผลในการขอเปิดการแก้ไข');
  }

  const now = new Date().toISOString();
  const unlockReq = {
    status: 'PENDING',
    reason: trimmedReason,
    requestedBy: {
      id: actor?.id || '',
      name: actor?.name || actor?.displayName || actor?.email || 'ผู้ใช้งาน',
      email: actor?.email || '',
    },
    requestedAt: now,
  };

  const target = (cachedOfiItems || []).find((i) => i.id === ofiId);
  if (cachedOfiItems) {
    const nextList = cachedOfiItems.map((i) =>
      i.id === ofiId ? { ...i, editUnlockRequest: unlockReq, updatedAt: now } : i
    );
    cachedOfiItems = nextList;
    if (typeof window !== 'undefined') {
      localStorage.setItem(LOCAL_KEY_OFI_ITEMS, JSON.stringify(nextList));
    }
    notifyOfiSubscribers(nextList);
  }

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'ims_ofi_hub', ofiId), cleanForFirestore({ editUnlockRequest: unlockReq, updatedAt: now }), { merge: true });
  }

  // Send No-Reply email notification to DCC & Admin
  try {
    const allRecipients = (recipientEmails || []).filter(Boolean);
    if (allRecipients.length > 0) {
      sendEditUnlockEmail({
        type: 'REQUEST',
        module: 'OFI_HUB',
        itemTitle: target?.sourceAuditTopic || ofiId,
        itemSubtitle: target?.sourceItem || target?.sourceClauses || '',
        fiscalYear: target?.fiscalYear || '',
        reason: trimmedReason,
        requesterName: unlockReq.requestedBy.name,
        requesterEmail: unlockReq.requestedBy.email,
        recipientEmails: allRecipients,
      }).catch(() => {});
    }
  } catch (e) {}

  try {
    logActivity({
      category: 'IMS_OFI',
      action: 'REQUEST_OFI_EDIT_UNLOCK',
      details: `${unlockReq.requestedBy.name} ขอเปิดการแก้ไข OFI "${target?.sourceAuditTopic || ofiId}" เหตุผล: ${trimmedReason}`,
      actorEmail: actor?.email,
      actorName: unlockReq.requestedBy.name,
      metadata: { ofiId, reason: trimmedReason },
    });
  } catch (e) {}

  return unlockReq;
}

/**
 * Approve or Reject an edit unlock request on an OFI item (Admin or DCC only)
 */
export async function reviewOfiEditUnlock(ofiId, approved, actor, isAdmin = false, isDcc = false, reviewNote = '') {
  if (!isAdmin && !isDcc) {
    throw new Error('เฉพาะ Admin หรือ DCC เท่านั้นที่สามารถอนุมัติคำขอเปิดการแก้ไขได้');
  }

  const now = new Date().toISOString();
  const target = (cachedOfiItems || []).find((i) => i.id === ofiId);
  const existingReq = target?.editUnlockRequest || {};
  const reviewerName = actor?.name || actor?.displayName || actor?.email || 'Admin/DCC';

  const updatedReq = {
    ...existingReq,
    status: approved ? 'APPROVED' : 'REJECTED',
    reviewNote: (reviewNote || '').trim(),
    reviewedBy: {
      id: actor?.id || '',
      name: reviewerName,
      email: actor?.email || '',
    },
    reviewedAt: now,
  };

  const patch = {
    editUnlocked: Boolean(approved),
    editUnlockRequest: updatedReq,
    updatedAt: now,
  };

  if (cachedOfiItems) {
    const nextList = cachedOfiItems.map((i) => (i.id === ofiId ? { ...i, ...patch } : i));
    cachedOfiItems = nextList;
    if (typeof window !== 'undefined') {
      localStorage.setItem(LOCAL_KEY_OFI_ITEMS, JSON.stringify(nextList));
    }
    notifyOfiSubscribers(nextList);
  }

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'ims_ofi_hub', ofiId), cleanForFirestore(patch), { merge: true });
  }

  // Send No-Reply email notification back to the requester
  try {
    if (existingReq?.requestedBy?.email) {
      sendEditUnlockEmail({
        type: approved ? 'APPROVED' : 'REJECTED',
        module: 'OFI_HUB',
        itemTitle: target?.sourceAuditTopic || ofiId,
        itemSubtitle: target?.sourceItem || target?.sourceClauses || '',
        fiscalYear: target?.fiscalYear || '',
        reason: existingReq.reason || '',
        reviewNote: updatedReq.reviewNote || '',
        requesterName: existingReq.requestedBy.name || '',
        requesterEmail: existingReq.requestedBy.email,
        reviewerName,
      }).catch(() => {});
    }
  } catch (e) {}

  try {
    logActivity({
      category: 'IMS_OFI',
      action: approved ? 'APPROVE_OFI_EDIT_UNLOCK' : 'REJECT_OFI_EDIT_UNLOCK',
      details: `${reviewerName} ${approved ? 'อนุมัติเปิดการแก้ไข' : 'ปฏิเสธคำขอเปิดการแก้ไข'} OFI "${target?.sourceAuditTopic || ofiId}"`,
      actorEmail: actor?.email,
      actorName: reviewerName,
      metadata: { ofiId, approved, reviewNote },
    });
  } catch (e) {}

  return patch;
}

/**
 * Re-lock an unlocked OFI item (Admin or DCC only)
 */
export async function relockOfiEdit(ofiId, actor, isAdmin = false, isDcc = false) {
  if (!isAdmin && !isDcc) {
    throw new Error('เฉพาะ Admin หรือ DCC เท่านั้น');
  }
  const now = new Date().toISOString();
  const patch = { editUnlocked: false, editUnlockRequest: null, updatedAt: now };

  if (cachedOfiItems) {
    const nextList = cachedOfiItems.map((i) => (i.id === ofiId ? { ...i, ...patch } : i));
    cachedOfiItems = nextList;
    if (typeof window !== 'undefined') {
      localStorage.setItem(LOCAL_KEY_OFI_ITEMS, JSON.stringify(nextList));
    }
    notifyOfiSubscribers(nextList);
  }

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'ims_ofi_hub', ofiId), cleanForFirestore(patch), { merge: true });
  }
  return patch;
}

/**
 * Pull foundEvidences directly from the linked Internal Audit item (if any)
 */
export function getLinkedAuditFoundEvidences(ofiItem, iaAudits = []) {
  if (!ofiItem?.sourceAuditId || !Array.isArray(iaAudits) || iaAudits.length === 0) {
    return [];
  }
  const linkedAudit = iaAudits.find((a) => a.id === ofiItem.sourceAuditId);
  if (!linkedAudit) return [];

  let rawList = [];
  if (ofiItem.sourceAuditItemId && Array.isArray(linkedAudit.auditItems)) {
    const linkedSubItem = linkedAudit.auditItems.find((it) => it.id === ofiItem.sourceAuditItemId);
    rawList = Array.isArray(linkedSubItem?.foundEvidences) ? linkedSubItem.foundEvidences : [];
  } else if (Array.isArray(linkedAudit.auditItems) && linkedAudit.auditItems.length > 0) {
    const firstOfi =
      linkedAudit.auditItems.find((it) => String(it.result || '').toUpperCase().trim() === 'OFI') ||
      linkedAudit.auditItems[0];
    rawList = Array.isArray(firstOfi?.foundEvidences) ? firstOfi.foundEvidences : [];
  }

  if (rawList.length === 0 && Array.isArray(linkedAudit.foundEvidences)) {
    rawList = linkedAudit.foundEvidences;
  }

  return rawList.map((ev) => String(ev || '').trim()).filter(Boolean);
}

/**
 * Resolve foundEvidences for an OFI item:
 * 1) Use saved sourceFoundEvidences / foundEvidences if present
 * 2) Fallback to linked Internal Audit item's foundEvidences for legacy imported items
 */
export function resolveOfiFoundEvidences(ofiItem, iaAudits = []) {
  if (!ofiItem) return [];
  if (Array.isArray(ofiItem.sourceFoundEvidences) && ofiItem.sourceFoundEvidences.length > 0) {
    return ofiItem.sourceFoundEvidences.map((ev) => String(ev || '').trim()).filter(Boolean);
  }
  if (Array.isArray(ofiItem.foundEvidences) && ofiItem.foundEvidences.length > 0) {
    return ofiItem.foundEvidences.map((ev) => String(ev || '').trim()).filter(Boolean);
  }
  return getLinkedAuditFoundEvidences(ofiItem, iaAudits);
}
