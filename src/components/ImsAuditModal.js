'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Save,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Users,
  FileText,
  ShieldCheck,
  CheckSquare,
  Clock,
  Sparkles,
  Info,
  Plus,
  Trash2,
  Lock,
} from 'lucide-react';
import {
  IMS_AUDIT_TOPICS,
  IMS_STANDARDS,
  IMS_RESULT_TYPES,
  IMS_AUDIT_STATUSES,
} from '@/lib/constants';
import { subscribeYearlyAuditors, subscribeImsAuditTopics } from '@/lib/imsService';
import { getAvailableFiscalYears, formatLocalDate } from '@/lib/dateUtils';

export default function ImsAuditModal({
  isOpen,
  onClose,
  onSave,
  auditData = null,
  personnelList = [],
  currentYear = '2569',
  yearlyConfig = null,
  isLeadAuditor = false,
  isAdmin = false,
}) {
  const [topicsList, setTopicsList] = useState(IMS_AUDIT_TOPICS || []);
  const [formData, setFormData] = useState({
    auditYear: currentYear,
    isoStandard: 'IMS 9001/27001',
    auditDate: new Date().toISOString().split('T')[0],
    auditors: [{ id: '', name: '', email: '', department: '' }],
    auditees: [{ id: '', name: '', department: '', email: '' }],
    topic: IMS_AUDIT_TOPICS[0] || '',
    auditItems: [{ id: 'item-1', item: '', clauses: '', expectedEvidence: '', findings: '', foundEvidences: [''], recommendation: '', result: 'C' }],
    item: '',
    clauses: '',
    expectedEvidence: '',
    findings: '',
    recommendation: '',
    result: 'C',
    status: 'PENDING_LEAD_APPROVAL',
  });

  const [activeYearConfig, setActiveYearConfig] = useState(yearlyConfig || null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Subscribe to dynamic topics list
  useEffect(() => {
    if (isOpen) {
      const unsubTopics = subscribeImsAuditTopics((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setTopicsList(data);
        }
      });
      return () => unsubTopics && unsubTopics();
    }
  }, [isOpen]);

  // Subscribe to yearly assigned auditors config whenever auditYear changes
  useEffect(() => {
    if (isOpen) {
      const targetYr = formData.auditYear || currentYear;
      const unsub = subscribeYearlyAuditors(targetYr, (cfg) => {
        if (cfg) setActiveYearConfig(cfg);
      });
      return () => unsub && unsub();
    }
  }, [formData.auditYear, currentYear, isOpen]);

  // Predefined list of committee auditors for this fiscal year
  const committeeList = useMemo(() => {
    const list = [];
    const cfg = activeYearConfig || yearlyConfig;

    // 1. Lead Internal Auditor
    if (cfg?.leadAuditorName) {
      list.push({
        id: cfg.leadAuditorId || `lead_${cfg.leadAuditorName}`,
        name: cfg.leadAuditorName,
        email: cfg.leadAuditorEmail || '',
        department: '',
        role: 'Lead Internal Auditor',
      });
    }

    // 2. DCC (ผู้ควบคุมเอกสาร)
    if (cfg?.dccName) {
      if (!list.some((x) => x.name === cfg.dccName || (cfg.dccId && x.id === cfg.dccId))) {
        list.push({
          id: cfg.dccId || `dcc_${cfg.dccName}`,
          name: cfg.dccName,
          email: cfg.dccEmail || '',
          department: '',
          role: 'DCC (ผู้ควบคุมเอกสาร)',
        });
      }
    }

    // 3. Appointed Committee Auditors
    if (Array.isArray(cfg?.auditors)) {
      cfg.auditors.forEach((aud) => {
        if (aud.name && !list.some((x) => x.name === aud.name || (aud.id && x.id === aud.id))) {
          list.push({
            id: aud.id || aud.name,
            name: aud.name,
            email: aud.email || '',
            department: aud.department || '',
            role: 'ผู้ตรวจติดตาม',
          });
        }
      });
    }

    return list;
  }, [activeYearConfig, yearlyConfig]);

  useEffect(() => {
    if (auditData) {
      // 1. Parse Auditees
      const existingAuditees = (
        Array.isArray(auditData.auditees) && auditData.auditees.length > 0
          ? auditData.auditees
          : auditData.auditee1Name
          ? [
              {
                id: auditData.auditee1Id || '',
                name: auditData.auditee1Name || '',
                department: auditData.auditeeDepartment || '',
                email: auditData.auditee1Email || '',
              },
            ]
          : [{ id: '', name: '', department: '', email: '' }]
      ).map((a) => {
        let email = a.email || '';
        if (!email && personnelList && personnelList.length > 0) {
          const match = personnelList.find(
            (p) => (a.id && p.id === a.id) || (a.name && p.name && p.name.trim() === a.name.trim())
          );
          if (match?.email) email = match.email;
        }
        return {
          id: a.id || '',
          name: a.name || '',
          department: a.department || '',
          email,
        };
      });

      // 2. Parse Auditors (supports both new array and legacy auditor1 / auditor2 fields)
      let existingAuditors = [];
      if (Array.isArray(auditData.auditors) && auditData.auditors.length > 0) {
        existingAuditors = auditData.auditors.map((a) => ({
          id: a.id || '',
          name: a.name || '',
          email: a.email || '',
          department: a.department || '',
        }));
      } else {
        existingAuditors = [];
        if (auditData.auditor1Name || auditData.auditor1Id) {
          existingAuditors.push({
            id: auditData.auditor1Id || '',
            name: auditData.auditor1Name || '',
            email: auditData.auditor1Email || '',
            department: auditData.auditor1Department || '',
          });
        }
        if (auditData.hasSecondAuditor && (auditData.auditor2Name || auditData.auditor2Id)) {
          existingAuditors.push({
            id: auditData.auditor2Id || '',
            name: auditData.auditor2Name || '',
            email: auditData.auditor2Email || '',
            department: auditData.auditor2Department || '',
          });
        }
        if (existingAuditors.length === 0) {
          existingAuditors = [{ id: '', name: '', email: '', department: '' }];
        }
      }

      // 3. Parse Audit Items (supports both new auditItems array and legacy single item/clauses/expectedEvidence/findings/foundEvidences/recommendation/result)
      const existingAuditItems =
        Array.isArray(auditData.auditItems) && auditData.auditItems.length > 0
          ? auditData.auditItems.map((it, idx) => ({
              id: it.id || `item-${idx + 1}`,
              item: it.item || '',
              clauses: it.clauses || '',
              expectedEvidence: it.expectedEvidence || '',
              findings: it.findings !== undefined ? it.findings : (idx === 0 ? (auditData.findings || '') : ''),
              foundEvidences:
                Array.isArray(it.foundEvidences) && it.foundEvidences.length > 0
                  ? it.foundEvidences
                  : [''],
              recommendation: it.recommendation !== undefined ? it.recommendation : (idx === 0 ? (auditData.recommendation || '') : ''),
              result: it.result || auditData.result || 'C',
            }))
          : [
              {
                id: 'item-1',
                item: auditData.item || '',
                clauses: auditData.clauses || '',
                expectedEvidence: auditData.expectedEvidence || '',
                findings: auditData.findings || '',
                foundEvidences:
                  Array.isArray(auditData.foundEvidences) && auditData.foundEvidences.length > 0
                    ? auditData.foundEvidences
                    : [''],
                recommendation: auditData.recommendation || '',
                result: auditData.result || 'C',
              },
            ];

      setFormData({
        auditYear: auditData.auditYear || currentYear,
        isoStandard: auditData.isoStandard || 'IMS 9001/27001',
        auditDate: auditData.auditDate || new Date().toISOString().split('T')[0],
        auditors: existingAuditors,
        auditees: existingAuditees,
        topic: auditData.topic || IMS_AUDIT_TOPICS[0],
        auditItems: existingAuditItems,
        item: auditData.item || '',
        clauses: auditData.clauses || '',
        expectedEvidence: auditData.expectedEvidence || '',
        findings: auditData.findings || '',
        recommendation: auditData.recommendation || '',
        result: auditData.result || 'C',
        status: auditData.status || 'PENDING_LEAD_APPROVAL',
      });
    } else {
      // Default new audit
      setFormData({
        auditYear: currentYear,
        isoStandard: 'IMS 9001/27001',
        auditDate: formatLocalDate(new Date()),
        auditors: [{ id: '', name: '', email: '', department: '' }],
        auditees: [{ id: '', name: '', department: '' }],
        topic: IMS_AUDIT_TOPICS[0] || '',
        auditItems: [{ id: `item-${Date.now()}`, item: '', clauses: '', expectedEvidence: '', findings: '', foundEvidences: [''], recommendation: '', result: 'C' }],
        item: '',
        clauses: '',
        expectedEvidence: '',
        findings: '',
        recommendation: '',
        result: 'C',
        status: 'PENDING_LEAD_APPROVAL',
      });
    }
    setErrorMsg('');
  }, [auditData, currentYear, isOpen]);

  if (!isOpen) return null;

  // Auditor handlers
  const handleAddAuditor = () => {
    setFormData((prev) => ({
      ...prev,
      auditors: [...(prev.auditors || []), { id: '', name: '', email: '', department: '' }],
    }));
  };

  const handleRemoveAuditor = (idx) => {
    setFormData((prev) => {
      const next = (prev.auditors || []).filter((_, i) => i !== idx);
      return {
        ...prev,
        auditors: next.length > 0 ? next : [{ id: '', name: '', email: '', department: '' }],
      };
    });
  };

  const handleAuditorSelect = (idx, selectedKey) => {
    if (!selectedKey) {
      setFormData((prev) => {
        const next = [...(prev.auditors || [])];
        next[idx] = { id: '', name: '', email: '', department: '' };
        return { ...prev, auditors: next };
      });
      return;
    }

    const pool = committeeList.length > 0 ? committeeList : personnelList;
    const person = pool.find((p) => p.id === selectedKey || p.name === selectedKey);

    setFormData((prev) => {
      const next = [...(prev.auditors || [])];
      next[idx] = {
        id: person?.id || '',
        name: person?.name || selectedKey,
        email: person?.email || '',
        department: person?.department || '',
      };
      return { ...prev, auditors: next };
    });
  };

  // Auditee handlers
  const handleAddAuditee = () => {
    setFormData((prev) => ({
      ...prev,
      auditees: [...prev.auditees, { id: '', name: '', department: '', email: '' }],
    }));
  };

  const handleRemoveAuditee = (idx) => {
    setFormData((prev) => {
      const next = prev.auditees.filter((_, i) => i !== idx);
      return {
        ...prev,
        auditees: next.length > 0 ? next : [{ id: '', name: '', department: '', email: '' }],
      };
    });
  };

  const handleAuditeeSelectPersonnel = (idx, personId) => {
    const person = personnelList.find((p) => p.id === personId);
    setFormData((prev) => {
      const next = [...prev.auditees];
      next[idx] = {
        ...next[idx],
        id: personId,
        name: person ? person.name : '',
        department: person ? (person.department || next[idx].department) : next[idx].department,
        email: person ? (person.email || next[idx].email || '') : next[idx].email || '',
      };
      return { ...prev, auditees: next };
    });
  };

  const handleAuditeeFieldChange = (idx, field, value) => {
    setFormData((prev) => {
      const next = [...prev.auditees];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, auditees: next };
    });
  };

  // Audit Items handlers (Section 4: รายละเอียดการตรวจติดตาม - supports > 1 items)
  const handleAddAuditItem = () => {
    setFormData((prev) => ({
      ...prev,
      auditItems: [
        ...(prev.auditItems || []),
        { id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, item: '', clauses: '', expectedEvidence: '', findings: '', foundEvidences: [''], recommendation: '', result: 'C' },
      ],
    }));
  };

  const handleRemoveAuditItem = (idx) => {
    setFormData((prev) => {
      const next = (prev.auditItems || []).filter((_, i) => i !== idx);
      return {
        ...prev,
        auditItems:
          next.length > 0
            ? next
            : [{ id: `item-${Date.now()}`, item: '', clauses: '', expectedEvidence: '', findings: '', foundEvidences: [''], recommendation: '', result: 'C' }],
      };
    });
  };

  const handleAuditItemChange = (idx, field, value) => {
    setFormData((prev) => {
      const next = [...(prev.auditItems || [])];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, auditItems: next };
    });
  };

  const handleAddFoundEvidence = (itemIdx) => {
    setFormData((prev) => {
      const next = [...(prev.auditItems || [])];
      const currentList = Array.isArray(next[itemIdx]?.foundEvidences) ? next[itemIdx].foundEvidences : [''];
      next[itemIdx] = { ...next[itemIdx], foundEvidences: [...currentList, ''] };
      return { ...prev, auditItems: next };
    });
  };

  const handleRemoveFoundEvidence = (itemIdx, evIdx) => {
    setFormData((prev) => {
      const next = [...(prev.auditItems || [])];
      const currentList = Array.isArray(next[itemIdx]?.foundEvidences) ? next[itemIdx].foundEvidences : [''];
      const filtered = currentList.filter((_, i) => i !== evIdx);
      next[itemIdx] = { ...next[itemIdx], foundEvidences: filtered.length > 0 ? filtered : [''] };
      return { ...prev, auditItems: next };
    });
  };

  const handleFoundEvidenceChange = (itemIdx, evIdx, value) => {
    setFormData((prev) => {
      const next = [...(prev.auditItems || [])];
      const currentList = Array.isArray(next[itemIdx]?.foundEvidences) ? [...next[itemIdx].foundEvidences] : [''];
      currentList[evIdx] = value;
      next[itemIdx] = { ...next[itemIdx], foundEvidences: currentList };
      return { ...prev, auditItems: next };
    });
  };

  const isApproved =
    auditData?.approvedByLeadIA ||
    auditData?.status === 'READY_FOR_AUDIT' ||
    auditData?.status === 'COMPLETED';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!formData.auditYear) {
      setErrorMsg('กรุณาระบุปีที่ตรวจ');
      return;
    }
    if (!formData.auditDate) {
      setErrorMsg('กรุณาระบุวันที่ทำการตรวจติดตาม');
      return;
    }

    const validAuditors = (formData.auditors || []).filter((a) => a.name && a.name.trim());
    if (validAuditors.length === 0) {
      setErrorMsg('กรุณาเลือกผู้ตรวจติดตามภายในอย่างน้อย 1 ท่าน จากคณะผู้ตรวจฯ');
      return;
    }

    const validAuditees = (formData.auditees || []).filter((a) => a.name && a.name.trim());
    if (validAuditees.length === 0) {
      setErrorMsg('กรุณาระบุผู้รับการตรวจอย่างน้อย 1 ท่าน');
      return;
    }

    if (!formData.topic) {
      setErrorMsg('กรุณาเลือกหัวข้อที่รับการตรวจ');
      return;
    }

    const rawAuditItems = Array.isArray(formData.auditItems) ? formData.auditItems : [];
    const validAuditItems = rawAuditItems
      .map((it, idx) => ({
        id: it.id || `item-${idx + 1}`,
        item: (it.item || '').trim(),
        clauses: (it.clauses || '').trim(),
        expectedEvidence: (it.expectedEvidence || '').trim(),
        findings: isApproved ? (it.findings || '').trim() : '',
        foundEvidences: isApproved
          ? (Array.isArray(it.foundEvidences) ? it.foundEvidences.map((ev) => (ev || '').trim()).filter(Boolean) : [])
          : [],
        recommendation: isApproved ? (it.recommendation || '').trim() : '',
        result: isApproved ? (it.result || 'C') : '',
      }))
      .filter((it) => it.item || it.clauses || it.expectedEvidence);

    if (validAuditItems.length === 0) {
      setErrorMsg('กรุณาระบุรายละเอียดข้อตรวจ (Item) อย่างน้อย 1 รายการ');
      return;
    }
    const missingItemIndex = validAuditItems.findIndex((it) => !it.item);
    if (missingItemIndex !== -1) {
      setErrorMsg(`กรุณาระบุรายละเอียดข้อตรวจ (Item) ในรายการที่ ${missingItemIndex + 1}`);
      return;
    }
    const missingClausesIndex = validAuditItems.findIndex((it) => !it.clauses);
    if (missingClausesIndex !== -1) {
      setErrorMsg(`กรุณาระบุข้อกำหนด (Clauses) ในรายการที่ ${missingClausesIndex + 1}`);
      return;
    }

    // Compute overall result from per-item results (severity: NC > OFI > C) for backward compatibility
    const overallResult = !isApproved
      ? ''
      : validAuditItems.some((it) => it.result === 'NC')
        ? 'NC'
        : validAuditItems.some((it) => it.result === 'OFI')
          ? 'OFI'
          : 'C';

    // Build backward-compatible summary strings for legacy views, search, CAR/OFI import, and emails
    const combinedItemText =
      validAuditItems.length === 1
        ? validAuditItems[0].item
        : validAuditItems.map((it, i) => `${i + 1}. ${it.item}`).join('\n');

    const uniqueClauses = [];
    validAuditItems.forEach((it) => {
      if (it.clauses && !uniqueClauses.includes(it.clauses)) {
        uniqueClauses.push(it.clauses);
      }
    });
    const combinedClausesText = uniqueClauses.join(', ');

    const combinedExpectedEvidenceText =
      validAuditItems.length === 1
        ? validAuditItems[0].expectedEvidence
        : validAuditItems
            .map((it, i) => (it.expectedEvidence ? `${i + 1}. ${it.expectedEvidence}` : ''))
            .filter(Boolean)
            .join('\n\n');

    const combinedFindingsText = !isApproved
      ? ''
      : validAuditItems.length === 1
        ? validAuditItems[0].findings
        : validAuditItems
            .map((it, i) => (it.findings ? `${i + 1}. ${it.findings}` : ''))
            .filter(Boolean)
            .join('\n\n');

    const combinedRecommendationText = !isApproved
      ? ''
      : validAuditItems.length === 1
        ? validAuditItems[0].recommendation
        : validAuditItems
            .map((it, i) => (it.recommendation ? `${i + 1}. ${it.recommendation}` : ''))
            .filter(Boolean)
            .join('\n\n');

    const isResubmitting = formData.status === 'RETURNED_FOR_REVISION';
    let newStatus = isResubmitting ? 'PENDING_LEAD_APPROVAL' : formData.status;

    // If report was approved and auditor entered findings/evidences/recommendation on any item, transition to COMPLETED
    if (
      isApproved &&
      validAuditItems.some(
        (it) => it.findings || (it.foundEvidences && it.foundEvidences.length > 0) || it.recommendation
      )
    ) {
      newStatus = 'COMPLETED';
    }

    setIsSubmitting(true);
    try {
      await onSave({
        ...(auditData || {}),
        ...formData,
        auditItems: validAuditItems,
        item: combinedItemText,
        clauses: combinedClausesText,
        expectedEvidence: combinedExpectedEvidenceText,
        auditors: validAuditors,
        auditor1Id: validAuditors[0]?.id || '',
        auditor1Name: validAuditors[0]?.name || '',
        auditor1Email: validAuditors[0]?.email || '',
        auditor1Department: validAuditors[0]?.department || '',
        hasSecondAuditor: validAuditors.length > 1,
        auditor2Id: validAuditors[1]?.id || '',
        auditor2Name: validAuditors[1]?.name || '',
        auditor2Email: validAuditors[1]?.email || '',
        auditor2Department: validAuditors[1]?.department || '',
        auditees: validAuditees,
        auditee1Id: validAuditees[0]?.id || '',
        auditee1Name: validAuditees[0]?.name || '',
        auditee1Email: validAuditees[0]?.email || '',
        auditeeDepartment: validAuditees[0]?.department || '',
        // If not yet approved by Lead IA, prevent entering findings into the record
        findings: combinedFindingsText,
        foundEvidences: isApproved && validAuditItems.length === 1 ? validAuditItems[0].foundEvidences : [],
        recommendation: combinedRecommendationText,
        result: overallResult,
        status: newStatus,
        leadRevisionComment: isResubmitting ? '' : (auditData?.leadRevisionComment || ''),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(4px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        animation: 'fadeIn 0.2s ease-out',
      }}
    >
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: '1.25rem',
          width: '100%',
          maxWidth: '780px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          border: '1px solid #E2E8F0',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.75rem',
            background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 100%)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FileText size={22} color="#FFFFFF" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0, lineHeight: 1.2 }}>
                {auditData ? 'แก้ไขรายงานการตรวจติดตาม' : 'สร้างรายงานการตรวจติดตามภายใน'}
              </h2>
              <p style={{ fontSize: '0.85rem', color: '#CCFBF1', margin: '2px 0 0 0' }}>
                ระบบตรวจติดตามคุณภาพและความมั่นคงปลอดภัยสารสนเทศ (IMS ISO 9001 / 27001)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.15)',
              border: 'none',
              color: '#FFFFFF',
              borderRadius: '8px',
              padding: '6px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 0.2s',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '1.5rem 1.75rem' }}>
          {/* Revision Banner if returned for revision */}
          {auditData?.status === 'RETURNED_FOR_REVISION' && auditData?.leadRevisionComment && (
            <div
              style={{
                marginBottom: '1.25rem',
                padding: '1rem 1.25rem',
                borderRadius: '10px',
                background: '#FEF2F2',
                border: '1.5px solid #FECACA',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: '#DC2626',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  marginBottom: '4px',
                }}
              >
                <AlertCircle size={18} />
                <span>ข้อคิดเห็นจาก Lead IA ที่ต้องปรับปรุงแก้ไข:</span>
              </div>
              <p style={{ margin: 0, fontSize: '0.875rem', color: '#991B1B', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
                {auditData.leadRevisionComment}
              </p>
              <div style={{ fontSize: '0.775rem', color: '#B91C1C', marginTop: '6px' }}>
                * เมื่อบันทึกและส่งรายงานนี้ ระบบจะส่งอีเมลแจ้งเตือนไปยัง Lead IA เพื่อพิจารณาอนุมัติใหม่อีกครั้ง
              </div>
            </div>
          )}
          {errorMsg && (
            <div
              style={{
                marginBottom: '1.25rem',
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#DC2626',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.875rem',
              }}
            >
              <AlertCircle size={18} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Section 1: ข้อมูลทั่วไป (General Info) */}
          <div
            style={{
              background: '#F8FAFC',
              borderRadius: '0.875rem',
              padding: '1.25rem',
              marginBottom: '1.25rem',
              border: '1px solid #E2E8F0',
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '1rem',
              }}
            >
              {/* ปีที่ตรวจ */}
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: '#334155',
                    marginBottom: '0.35rem',
                  }}
                >
                  ปีงบประมาณ <span style={{ color: '#EF4444' }}>*</span>
                </label>
                <select
                  value={formData.auditYear}
                  onChange={(e) => setFormData({ ...formData, auditYear: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.925rem',
                    background: '#FFFFFF',
                  }}
                  required
                >
                  {getAvailableFiscalYears(2568, 1, true).map((y) => (
                    <option key={y} value={y}>
                      ปีงบประมาณ {y}
                    </option>
                  ))}
                </select>
              </div>

              {/* มาตรฐาน ISO */}
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: '#334155',
                    marginBottom: '0.35rem',
                  }}
                >
                  ISO <span style={{ color: '#EF4444' }}>*</span>
                </label>
                <select
                  value={formData.isoStandard}
                  onChange={(e) => setFormData({ ...formData, isoStandard: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.925rem',
                    background: '#FFFFFF',
                  }}
                  required
                >
                  {IMS_STANDARDS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              {/* วันที่ทำการตรวจติดตาม */}
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: '#334155',
                    marginBottom: '0.35rem',
                  }}
                >
                  วันที่ทำการตรวจติดตาม <span style={{ color: '#EF4444' }}>*</span>
                </label>
                <input
                  type="date"
                  value={formData.auditDate}
                  onChange={(e) => setFormData({ ...formData, auditDate: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.925rem',
                    background: '#FFFFFF',
                  }}
                  required
                />
              </div>
            </div>
          </div>

          {/* Section 2: รายชื่อผู้ตรวจติดตาม (Internal Auditors - เพิ่มได้เหมือน Auditees) */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '0.875rem',
              padding: '1.25rem',
              marginBottom: '1.25rem',
              border: '1px solid #E2E8F0',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '1rem',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <div>
                <h3
                  style={{
                    fontSize: '1rem',
                    fontWeight: 700,
                    color: '#0284C7',
                    margin: 0,
                    textDecoration: 'underline',
                    textUnderlineOffset: '4px',
                  }}
                >
                  รายชื่อผู้ตรวจติดตาม
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.78rem', color: '#64748B' }}>
                  {committeeList.length > 0
                    ? `เลือกได้เฉพาะรายชื่อจากคณะผู้ตรวจติดตามประจำปีงบประมาณ ${formData.auditYear} (${committeeList.length} ท่าน)`
                    : `คณะผู้ตรวจติดตามประจำปีงบประมาณ ${formData.auditYear}`}
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddAuditor}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  background: '#F0F9FF',
                  border: '1px solid #BAE6FD',
                  color: '#0284C7',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <Plus size={14} />
                <span>เพิ่มผู้ตรวจติดตาม</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {(formData.auditors || []).map((auditor, idx) => {
                // Ensure previously saved auditor is selectable even if not in current config
                const pool = committeeList.length > 0 ? committeeList : personnelList;
                const options = [...pool];
                if (auditor.name && !options.some((o) => o.name === auditor.name)) {
                  options.unshift({
                    id: auditor.id || auditor.name,
                    name: auditor.name,
                    email: auditor.email || '',
                    department: auditor.department || '',
                    role: 'ที่บันทึกไว้เดิม',
                  });
                }

                return (
                  <div
                    key={idx}
                    style={{
                      padding: '0.85rem',
                      background: '#F8FAFC',
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      position: 'relative',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: '0.5rem',
                      }}
                    >
                      <span style={{ fontSize: '0.825rem', fontWeight: 700, color: '#334155' }}>
                        ผู้ตรวจติดตามภายในคนที่ {idx + 1} {idx === 0 && <span style={{ color: '#EF4444' }}>*</span>}
                      </span>
                      {formData.auditors.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveAuditor(idx)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            border: 'none',
                            background: '#FEE2E2',
                            color: '#DC2626',
                            padding: '3px 8px',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <Trash2 size={12} />
                          <span>ลบ</span>
                        </button>
                      )}
                    </div>

                    <div>
                      <select
                        value={auditor.id || auditor.name}
                        onChange={(e) => handleAuditorSelect(idx, e.target.value)}
                        style={{
                          width: '100%',
                          padding: '0.55rem 0.75rem',
                          borderRadius: '8px',
                          border: '1px solid #CBD5E1',
                          fontSize: '0.925rem',
                          background: '#FFFFFF',
                          color: auditor.name ? '#0F172A' : '#64748B',
                          fontWeight: auditor.name ? 600 : 400,
                        }}
                        required={idx === 0}
                      >
                        <option value="">-- เลือกผู้ตรวจติดตาม --</option>
                        {options.map((opt) => (
                          <option key={opt.id || opt.name} value={opt.id || opt.name}>
                            🔴 {opt.role ? `[${opt.role}] ` : ''}{opt.name} {opt.department ? `(${opt.department})` : ''}
                          </option>
                        ))}
                      </select>

                      {auditor.name && (
                        <div
                          style={{
                            marginTop: '6px',
                            fontSize: '0.75rem',
                            color: '#0369A1',
                            display: 'flex',
                            gap: '12px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <span>👤 <strong>{auditor.name}</strong></span>
                          {auditor.department && <span>🏢 สังกัด: {auditor.department}</span>}
                          {auditor.email && <span>✉️ {auditor.email}</span>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: รายชื่อผู้รับการตรวจ (Auditees - มีได้มากกว่า 1 คน) */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '0.875rem',
              padding: '1.25rem',
              marginBottom: '1.25rem',
              border: '1px solid #E2E8F0',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '1rem',
              }}
            >
              <h3
                style={{
                  fontSize: '1rem',
                  fontWeight: 700,
                  color: '#0284C7',
                  margin: 0,
                  textDecoration: 'underline',
                  textUnderlineOffset: '4px',
                }}
              >
                รายชื่อผู้รับการตรวจ (Auditees)
              </h3>
              <button
                type="button"
                onClick={handleAddAuditee}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  background: '#F0F9FF',
                  border: '1px solid #BAE6FD',
                  color: '#0284C7',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <Plus size={14} />
                <span>เพิ่มผู้รับการตรวจ</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {(formData.auditees || []).map((auditee, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '0.85rem',
                    background: '#F8FAFC',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '0.5rem',
                    }}
                  >
                    <span style={{ fontSize: '0.825rem', fontWeight: 700, color: '#334155' }}>
                      ผู้รับการตรวจคนที่ {idx + 1} {idx === 0 && <span style={{ color: '#EF4444' }}>*</span>}
                    </span>
                    {formData.auditees.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAuditee(idx)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          border: 'none',
                          background: '#FEE2E2',
                          color: '#DC2626',
                          borderRadius: '4px',
                          padding: '3px 7px',
                          fontSize: '0.725rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <Trash2 size={12} />
                        <span>ลบ</span>
                      </button>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '0.75rem',
                    }}
                  >
                    <div>
                      <label
                        style={{
                          display: 'block',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          color: '#64748B',
                          marginBottom: '0.25rem',
                        }}
                      >
                        เลือกจากรายชื่อบุคลากร
                      </label>
                      <select
                        value={auditee.id || ''}
                        onChange={(e) => handleAuditeeSelectPersonnel(idx, e.target.value)}
                        style={{
                          width: '100%',
                          padding: '0.55rem 0.75rem',
                          borderRadius: '6px',
                          border: '1px solid #CBD5E1',
                          fontSize: '0.875rem',
                          background: '#FFFFFF',
                        }}
                      >
                        <option value="">-- เลือกจากบุคลากร หรือพิมพ์ชื่อด้านล่าง --</option>
                        {personnelList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.department || 'ไม่ระบุฝ่าย'})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="หรือพิมพ์ชื่อ-นามสกุล..."
                        value={auditee.name || ''}
                        onChange={(e) => handleAuditeeFieldChange(idx, 'name', e.target.value)}
                        style={{
                          width: '100%',
                          marginTop: '6px',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '6px',
                          border: '1px solid #CBD5E1',
                          fontSize: '0.85rem',
                          background: '#FFFFFF',
                        }}
                      />
                    </div>

                    <div>
                      <label
                        style={{
                          display: 'block',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          color: '#64748B',
                          marginBottom: '0.25rem',
                        }}
                      >
                        ฝ่าย / หน่วยงานที่สังกัด
                      </label>
                      <input
                        type="text"
                        placeholder="เช่น ฝ่ายวิศวกรรมระบบเครือข่าย"
                        value={auditee.department || ''}
                        onChange={(e) => handleAuditeeFieldChange(idx, 'department', e.target.value)}
                        style={{
                          width: '100%',
                          padding: '0.55rem 0.75rem',
                          borderRadius: '6px',
                          border: '1px solid #CBD5E1',
                          fontSize: '0.875rem',
                          background: '#FFFFFF',
                        }}
                      />
                    </div>

                    <div>
                      <label
                        style={{
                          display: 'block',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          color: '#64748B',
                          marginBottom: '0.25rem',
                        }}
                      >
                        อีเมลผู้รับการตรวจ (สำหรับรับแจ้งผลการตรวจ)
                      </label>
                      <input
                        type="email"
                        placeholder="เช่น somchai.p@cit.kmutnb.ac.th"
                        value={auditee.email || ''}
                        onChange={(e) => handleAuditeeFieldChange(idx, 'email', e.target.value)}
                        style={{
                          width: '100%',
                          padding: '0.55rem 0.75rem',
                          borderRadius: '6px',
                          border: '1px solid #CBD5E1',
                          fontSize: '0.875rem',
                          background: '#FFFFFF',
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 4: รายละเอียดการตรวจติดตาม (Audit Scope & Details) */}
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '0.875rem',
              padding: '1.25rem',
              marginBottom: '1.25rem',
              border: '1px solid #E2E8F0',
            }}
          >
            <h3
              style={{
                fontSize: '1rem',
                fontWeight: 700,
                color: '#0284C7',
                margin: '0 0 1rem 0',
                textDecoration: 'underline',
                textUnderlineOffset: '4px',
              }}
            >
              รายละเอียดการตรวจติดตาม
            </h3>

            {/* หัวข้อที่รับการตรวจ (Dropdown with the 23 items) */}
            <div style={{ marginBottom: '1rem' }}>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: '#334155',
                  marginBottom: '0.35rem',
                }}
              >
                หัวข้อที่รับการตรวจ <span style={{ color: '#EF4444' }}>*</span>
              </label>
              <select
                value={formData.topic}
                onChange={(e) => setFormData({ ...formData, topic: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.65rem 0.75rem',
                  borderRadius: '8px',
                  border: '1.5px solid #0284C7',
                  fontSize: '0.925rem',
                  background: '#F0F9FF',
                  fontWeight: 600,
                  color: '#0369A1',
                }}
                required
              >
                {topicsList.map((topic, idx) => (
                  <option key={idx} value={topic}>
                    {idx + 1}. {topic}
                  </option>
                ))}
              </select>
            </div>

            {/* Audit Items List (supports > 1 items) */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#334155' }}>
                  รายการตรวจติดตาม (Audit Items)
                </span>
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: '#E0F2FE',
                    color: '#0369A1',
                  }}
                >
                  {(formData.auditItems || []).length} รายการ
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddAuditItem}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #0284C7',
                  background: '#F0F9FF',
                  color: '#0369A1',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
                title="เพิ่มรายการตรวจติดตาม (Item) เพิ่มเติม"
              >
                <Plus size={15} />
                <span>เพิ่ม Item</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {(formData.auditItems || []).map((auditItem, idx) => {
                const itemResult = auditItem.result || 'C';
                return (
                <div
                  key={auditItem.id || idx}
                  style={{
                    background: '#F8FAFC',
                    borderRadius: '12px',
                    padding: '1rem',
                    border: '1.5px solid #CBD5E1',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.8rem',
                        fontWeight: 800,
                        color: '#0284C7',
                        background: '#E0F2FE',
                        padding: '2px 10px',
                        borderRadius: '6px',
                      }}
                    >
                      รายการที่ {idx + 1}
                    </span>

                    {(formData.auditItems || []).length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAuditItem(idx)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          background: '#FEE2E2',
                          color: '#DC2626',
                          border: '1px solid #FECACA',
                          padding: '3px 9px',
                          borderRadius: '6px',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                        title={`ลบรายการที่ ${idx + 1}`}
                      >
                        <Trash2 size={13} />
                        <span>ลบรายการ</span>
                      </button>
                    )}
                  </div>

                  {/* Item * */}
                  <div style={{ marginBottom: '0.75rem' }}>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.85rem',
                        fontWeight: 600,
                        color: '#334155',
                        marginBottom: '0.3rem',
                      }}
                    >
                      Item (หัวข้อย่อย / รายละเอียดการตรวจ) <span style={{ color: '#EF4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="เช่น ตรวจสอบพื้นที่การทำงานของฝ่ายวิศวกรรมฯ - สอบถามการเข้าใช้งานเครื่องคอมพิวเตอร์ กรณีอยู่นอกสถานที่"
                      value={auditItem.item || ''}
                      onChange={(e) => handleAuditItemChange(idx, 'item', e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        fontSize: '0.9rem',
                        background: '#FFFFFF',
                      }}
                      required
                    />
                  </div>

                  {/* Clauses * */}
                  <div style={{ marginBottom: '0.75rem' }}>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.85rem',
                        fontWeight: 600,
                        color: '#334155',
                        marginBottom: '0.3rem',
                      }}
                    >
                      Clauses (ข้อกำหนดมาตรฐาน ISO) <span style={{ color: '#EF4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="เช่น IS: A6.7, A7.9 หรือ ISO 9001: 7.5"
                      value={auditItem.clauses || ''}
                      onChange={(e) => handleAuditItemChange(idx, 'clauses', e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        fontSize: '0.9rem',
                        background: '#FFFFFF',
                      }}
                      required
                    />
                  </div>

                  {/* Expected Evidence */}
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.85rem',
                        fontWeight: 600,
                        color: '#334155',
                        marginBottom: '0.3rem',
                      }}
                    >
                      Expected Evidence (หลักฐานที่คาดหวัง)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="- โปรแกรมที่เข้าใช้งานมีความน่าเชื่อถือ&#10;- เจ้าของเครื่องควรเข้าถึงจากภายนอกได้เพียงผู้เดียว"
                      value={auditItem.expectedEvidence || ''}
                      onChange={(e) => handleAuditItemChange(idx, 'expectedEvidence', e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        fontSize: '0.9rem',
                        background: '#FFFFFF',
                        fontFamily: 'inherit',
                      }}
                    />
                  </div>

                  {/* บันทึกผลการตรวจติดตาม ของรายการนี้ (อยู่ต่อจาก Audit Item ที่เกี่ยวข้อง) */}
                  <div
                    style={{
                      marginTop: '1rem',
                      padding: '0.95rem 1rem',
                      borderRadius: '10px',
                      background: isApproved ? '#F0FDF4' : '#FFFBEB',
                      border: `1.5px solid ${isApproved ? '#86EFAC' : '#FDE68A'}`,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: isApproved ? '0.75rem' : '0.4rem',
                        flexWrap: 'wrap',
                        gap: '6px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.875rem',
                          fontWeight: 700,
                          color: isApproved ? '#15803D' : '#92400E',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <CheckSquare size={16} />
                        <span>บันทึกผลการตรวจติดตาม — รายการที่ {idx + 1}</span>
                      </span>
                      {isApproved ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            background: '#DCFCE7',
                            color: '#15803D',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                          }}
                        >
                          <CheckCircle2 size={12} /> Approved by Lead IA
                        </span>
                      ) : (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            background: '#FEF3C7',
                            color: '#92400E',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                          }}
                        >
                          <Lock size={12} /> รอ Lead IA อนุมัติแผนตรวจ
                        </span>
                      )}
                    </div>

                    {!isApproved ? (
                      <p style={{ margin: 0, fontSize: '0.8rem', color: '#B45309', lineHeight: 1.45 }}>
                        ส่วนบันทึก Findings, Recommendation และ Result Output (C / NC / OFI) จะเปิดให้กรอกหลังจาก Lead Internal Auditor อนุมัติแผนการตรวจแล้ว
                      </p>
                    ) : (
                      <>
                        {/* Findings per Item */}
                        <div style={{ marginBottom: '0.75rem' }}>
                          <label
                            style={{
                              display: 'block',
                              fontSize: '0.825rem',
                              fontWeight: 600,
                              color: '#334155',
                              marginBottom: '0.3rem',
                            }}
                          >
                            Findings (สิ่งที่ตรวจพบ)
                          </label>
                          <textarea
                            rows={3}
                            placeholder={`ระบุข้อเท็จจริง สิ่งที่พบในการตรวจติดตามสำหรับรายการที่ ${idx + 1}...`}
                            value={auditItem.findings || ''}
                            onChange={(e) => handleAuditItemChange(idx, 'findings', e.target.value)}
                            style={{
                              width: '100%',
                              padding: '0.6rem 0.75rem',
                              borderRadius: '8px',
                              border: '1px solid #CBD5E1',
                              fontSize: '0.875rem',
                              background: '#FFFFFF',
                              fontFamily: 'inherit',
                            }}
                          />
                        </div>

                        {/* รายการหลักฐานที่ตรวจพบ (สอบทานเอกสาร/การสัมภาษณ์/การสังเกตการณ์) — Bullet List */}
                        <div style={{ marginBottom: '0.75rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem', flexWrap: 'wrap', gap: '6px' }}>
                            <label
                              style={{
                                fontSize: '0.825rem',
                                fontWeight: 600,
                                color: '#334155',
                                margin: 0,
                              }}
                            >
                              รายการหลักฐานที่ตรวจพบ (สอบทานเอกสาร/การสัมภาษณ์/การสังเกตการณ์)
                            </label>
                            <button
                              type="button"
                              onClick={() => handleAddFoundEvidence(idx)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px 9px',
                                borderRadius: '6px',
                                border: '1px solid #16A34A',
                                background: '#FFFFFF',
                                color: '#15803D',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              <Plus size={13} />
                              <span>เพิ่มรายการ</span>
                            </button>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                            {(Array.isArray(auditItem.foundEvidences) && auditItem.foundEvidences.length > 0
                              ? auditItem.foundEvidences
                              : ['']
                            ).map((evText, evIdx, evArr) => (
                              <div key={evIdx} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ color: '#15803D', fontWeight: 900, fontSize: '1.1rem', lineHeight: 1, flexShrink: 0 }}>
                                  •
                                </span>
                                <input
                                  type="text"
                                  value={evText}
                                  onChange={(e) => handleFoundEvidenceChange(idx, evIdx, e.target.value)}
                                  placeholder={`ระบุหลักฐานที่ ${evIdx + 1} (เช่น สอบทานเอกสาร..., สัมภาษณ์..., สังเกตการณ์...)`}
                                  style={{
                                    flex: 1,
                                    padding: '0.5rem 0.7rem',
                                    borderRadius: '8px',
                                    border: '1px solid #CBD5E1',
                                    fontSize: '0.85rem',
                                    background: '#FFFFFF',
                                  }}
                                />
                                {evArr.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveFoundEvidence(idx, evIdx)}
                                    title="ลบรายการหลักฐานนี้"
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      padding: '6px',
                                      borderRadius: '6px',
                                      border: '1px solid #FECACA',
                                      background: '#FEF2F2',
                                      color: '#DC2626',
                                      cursor: 'pointer',
                                      flexShrink: 0,
                                    }}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Recommendation per Item */}
                        <div style={{ marginBottom: '0.75rem' }}>
                          <label
                            style={{
                              display: 'block',
                              fontSize: '0.825rem',
                              fontWeight: 600,
                              color: '#334155',
                              marginBottom: '0.3rem',
                            }}
                          >
                            Recommendation (ข้อเสนอแนะ)
                          </label>
                          <textarea
                            rows={2}
                            placeholder={`ระบุข้อเสนอแนะเพื่อการปรับปรุงสำหรับรายการที่ ${idx + 1}...`}
                            value={auditItem.recommendation || ''}
                            onChange={(e) => handleAuditItemChange(idx, 'recommendation', e.target.value)}
                            style={{
                              width: '100%',
                              padding: '0.6rem 0.75rem',
                              borderRadius: '8px',
                              border: '1px solid #CBD5E1',
                              fontSize: '0.875rem',
                              background: '#FFFFFF',
                              fontFamily: 'inherit',
                            }}
                          />
                        </div>

                        {/* Result Output per Item */}
                        <div>
                          <label
                            style={{
                              display: 'block',
                              fontSize: '0.825rem',
                              fontWeight: 700,
                              color: '#334155',
                              marginBottom: '0.35rem',
                            }}
                          >
                            ประเภทความไม่สอดคล้องที่พบ (Result Output) <span style={{ color: '#EF4444' }}>*</span>
                          </label>
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(3, 1fr)',
                              gap: '0.55rem',
                            }}
                          >
                            {Object.values(IMS_RESULT_TYPES).map((res) => {
                              const isSelected = itemResult === res.code;
                              return (
                                <button
                                  key={res.code}
                                  type="button"
                                  onClick={() => handleAuditItemChange(idx, 'result', res.code)}
                                  style={{
                                    padding: '0.55rem 0.45rem',
                                    borderRadius: '8px',
                                    border: `2px solid ${isSelected ? res.color : '#CBD5E1'}`,
                                    background: isSelected ? res.bg : '#FFFFFF',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '2px',
                                    transition: 'all 0.15s ease',
                                  }}
                                >
                                  <span
                                    style={{
                                      fontSize: '1rem',
                                      fontWeight: 800,
                                      color: res.color,
                                    }}
                                  >
                                    {res.code}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '0.7rem',
                                      fontWeight: 600,
                                      color: isSelected ? res.color : '#64748B',
                                      textAlign: 'center',
                                    }}
                                  >
                                    {res.code === 'C' ? 'Conformity' : res.code === 'NC' ? 'Non-Conformity' : 'OFI (Improvement)'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </div>

          {/* Footer Actions */}
          <div
            style={{
              marginTop: '1.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '0.75rem',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.65rem 1.25rem',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                background: '#FFFFFF',
                color: '#475569',
                fontSize: '0.925rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                padding: '0.65rem 1.75rem',
                borderRadius: '8px',
                border: 'none',
                background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 100%)',
                color: '#FFFFFF',
                fontSize: '0.925rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                boxShadow: '0 2px 4px rgba(13, 148, 136, 0.3)',
              }}
            >
              <Save size={17} />
              <span>{isSubmitting ? 'กำลังบันทึก...' : 'บันทึกรายงาน'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
