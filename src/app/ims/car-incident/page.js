'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useModal } from '@/context/ModalContext';
import {
  subscribeCarIncidents,
  deleteCarIncident,
  CAR_INCIDENT_STATUS,
  CAR_INCIDENT_STATUS_INFO,
  CAR_SEVERITY_LEVELS,
  CAR_SEVERITY_INFO,
  canUserEditPart1And4,
  canUserEditPart2And3,
  canUserManageCarIncidentStatus,
  canUserDeleteCarIncident,
  isDccUser,
  isDeputyDirectorUser,
  isPart3AllStepsCompleted,
} from '@/lib/carIncidentService';
import {
  subscribeImsAudits,
  subscribeYearlyAuditors,
  isLeadAuditorUser,
} from '@/lib/imsService';
import { subscribePersonnelList } from '@/lib/storageService';
import {
  IMS_STANDARDS,
  IMS_AUDIT_TOPICS,
} from '@/lib/constants';
import { getAvailableFiscalYears, formatDateDDMMYYYYBE } from '@/lib/dateUtils';

import CarIncidentModal from '@/components/CarIncidentModal';
import CarIncidentDetailModal from '@/components/CarIncidentDetailModal';
import CarIncidentStatusModal from '@/components/CarIncidentStatusModal';
import CarIncidentReminderModal from '@/components/CarIncidentReminderModal';

import {
  ShieldCheck,
  AlertOctagon,
  FileText,
  Users,
  Search,
  Filter,
  Plus,
  Edit,
  Trash2,
  CheckCircle2,
  Clock,
  ArrowLeft,
  Calendar,
  Layers,
  Eye,
  Mail,
  AlertTriangle,
  FileCheck,
  Check,
  Ban,
  Download,
  ExternalLink,
} from 'lucide-react';

export default function CarIncidentHubPage() {
  const { currentUser, currentPersonnel, isAdmin, handleGoogleSignIn } = useAuth();
  const { showAlert, showConfirm } = useModal();

  // Data States
  const [carIncidents, setCarIncidents] = useState([]);
  const [iaAudits, setIaAudits] = useState([]);
  const [personnelList, setPersonnelList] = useState([]);
  const [yearlyConfig, setYearlyConfig] = useState({});
  const [isLoading, setIsLoading] = useState(true);

  // Year Selection
  const [selectedYear, setSelectedYear] = useState('2569');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL'); // ALL, CAR, INCIDENT
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [standardFilter, setStandardFilter] = useState('ALL');
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [severityFilter, setSeverityFilter] = useState('ALL');

  // Modals
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);

  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [selectedRecordForDetail, setSelectedRecordForDetail] = useState(null);

  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [selectedRecordForStatus, setSelectedRecordForStatus] = useState(null);

  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [selectedRecordForReminder, setSelectedRecordForReminder] = useState(null);

  // Feedback Toast
  const [feedbackMessage, setFeedbackMessage] = useState(null);

  const showFeedback = (msg, type = 'success') => {
    setFeedbackMessage({ msg, type });
    setTimeout(() => setFeedbackMessage(null), 4500);
  };

  // 1. Subscribe to Personnel List
  useEffect(() => {
    const unsub = subscribePersonnelList((list) => {
      setPersonnelList(list || []);
    });
    return () => unsub();
  }, []);

  // 2. Subscribe to CAR & Incident Records
  useEffect(() => {
    const unsub = subscribeCarIncidents((data) => {
      setCarIncidents(data || []);
      setIsLoading(false);
    });
    return () => unsub();
  }, []);

  // 3. Subscribe to IA Audits (for NC import)
  useEffect(() => {
    const unsub = subscribeImsAudits((data) => {
      setIaAudits(data || []);
    });
    return () => unsub();
  }, []);

  // 4. Subscribe to Yearly Config for the selected year
  useEffect(() => {
    const unsub = subscribeYearlyAuditors(selectedYear, (config) => {
      setYearlyConfig(config || {});
    });
    return () => unsub();
  }, [selectedYear]);

  // Compute available years
  const availableYears = useMemo(() => {
    const yearsSet = new Set(getAvailableFiscalYears(2568, 1, true));
    carIncidents.forEach((c) => {
      if (c.fiscalYear) yearsSet.add(String(c.fiscalYear));
    });
    iaAudits.forEach((a) => {
      if (a.auditYear) yearsSet.add(String(a.auditYear));
    });
    return Array.from(yearsSet).sort((a, b) => Number(b) - Number(a));
  }, [carIncidents, iaAudits]);

  // Role Checks
  const isDCC = useMemo(() => {
    return isDccUser(currentUser, currentPersonnel, yearlyConfig);
  }, [currentUser, currentPersonnel, yearlyConfig]);

  const isDeputy = useMemo(() => {
    return isDeputyDirectorUser(currentUser, currentPersonnel, isAdmin);
  }, [currentUser, currentPersonnel, isAdmin]);

  // NC Audits available for import across all fiscal years (with duplicate CAR check and role support)
  const availableNcAudits = useMemo(() => {
    const userEmail = (currentUser?.email || currentPersonnel?.email || '').toLowerCase().trim();
    const personId = currentPersonnel?.id;
    const currentName = (currentPersonnel?.name || currentUser?.displayName || '').trim();

    return iaAudits
      .filter((a) => {
        // 1. Result must be NC (Non-Conformity) - checks per-item results first if present
        const hasAuditItemsWithResult =
          Array.isArray(a.auditItems) &&
          a.auditItems.length > 0 &&
          a.auditItems.some((it) => !!it.result);

        const isNC = hasAuditItemsWithResult
          ? a.auditItems.some((it) => String(it.result || '').toUpperCase().trim() === 'NC')
          : (() => {
              const res = String(a.result || a.resultType || a.overallResult || '').toUpperCase().trim();
              return (
                res === 'NC' ||
                (typeof a.findings === 'string' && /\bNC\b/i.test(a.findings)) ||
                (typeof a.resultDetails === 'string' && /\bNC\b/i.test(a.resultDetails))
              );
            })();
        if (!isNC) return false;

        // 2. Permission check: Admin, DCC, Lead Auditor can see and import all NCs
        const isPrivileged =
          isAdmin ||
          isDCC ||
          isLeadAuditorUser(currentUser, currentPersonnel, yearlyConfig);
        if (isPrivileged) return true;

        // 3. Other users: must be an auditor or creator of this report
        const isUserAuditor =
          (Array.isArray(a.auditors) &&
            a.auditors.some(
              (aud) =>
                (userEmail && aud.email && aud.email.toLowerCase().trim() === userEmail) ||
                (personId && aud.id && aud.id === personId) ||
                (currentName && aud.name && aud.name.trim() === currentName)
            )) ||
          (userEmail && a.auditor1Email && a.auditor1Email.toLowerCase().trim() === userEmail) ||
          (userEmail && a.auditor2Email && a.auditor2Email.toLowerCase().trim() === userEmail) ||
          (personId && (a.auditor1Id === personId || a.auditor2Id === personId)) ||
          (currentName && (a.auditor1Name?.trim() === currentName || a.auditor2Name?.trim() === currentName)) ||
          (userEmail && a.createdByEmail && a.createdByEmail.toLowerCase().trim() === userEmail);

        return Boolean(isUserAuditor);
      })
      .flatMap((audit) => {
        const auditYr = String(audit.auditYear || audit.fiscalYear || audit.year || '2568');

        // Expand multi-item audit reports into individual NC item entries when per-item results exist
        if (Array.isArray(audit.auditItems) && audit.auditItems.length > 0) {
          const hasAnyItemResult = audit.auditItems.some((it) => !!it.result);
          const ncItems = hasAnyItemResult
            ? audit.auditItems
              .map((it, idx) => ({ ...it, _itemIdx: idx + 1 }))
              .filter((it) => String(it.result || '').toUpperCase().trim() === 'NC')
            : [];

          if (ncItems.length > 0) {
            return ncItems.map((it) => {
              const itemId = it.id || `item-${it._itemIdx}`;
              const existingCar = (carIncidents || []).find((c) => {
                if (c.sourceAuditId !== audit.id) return false;
                if (c.sourceAuditItemId) return c.sourceAuditItemId === itemId;
                return ncItems.length === 1 || (it.clauses && c.clauses === it.clauses);
              });

              return {
                ...audit,
                auditYear: auditYr,
                sourceAuditId: audit.id,
                sourceAuditItemId: itemId,
                itemIndex: it._itemIdx,
                totalAuditItems: audit.auditItems.length,
                item: it.item || audit.item || '',
                clauses: it.clauses || audit.clauses || '',
                expectedEvidence: it.expectedEvidence || audit.expectedEvidence || '',
                findings: it.findings || audit.findings || '',
                foundEvidences: Array.isArray(it.foundEvidences) && it.foundEvidences.length > 0
                  ? it.foundEvidences
                  : (Array.isArray(audit.foundEvidences) ? audit.foundEvidences : []),
                recommendation: it.recommendation || audit.recommendation || '',
                isAlreadyImported: Boolean(existingCar),
                existingCarDocNumber: existingCar?.docNumber || null,
                existingCarId: existingCar?.id || null,
              };
            });
          }
        }

        // Legacy single-item audit report
        const existingCar = (carIncidents || []).find(
          (c) =>
            c.sourceAuditId === audit.id ||
            (c.sourceAuditCode &&
              (c.sourceAuditCode === audit.auditCode ||
                c.sourceAuditCode === audit.docNumber ||
                c.sourceAuditCode === audit.id))
        );

        return [
          {
            ...audit,
            auditYear: auditYr,
            sourceAuditId: audit.id,
            sourceAuditItemId: null,
            isAlreadyImported: Boolean(existingCar),
            existingCarDocNumber: existingCar?.docNumber || null,
            existingCarId: existingCar?.id || null,
          },
        ];
      });
  }, [iaAudits, currentUser, currentPersonnel, isAdmin, isDCC, yearlyConfig, carIncidents]);

  // Filtered List
  const filteredList = useMemo(() => {
    return carIncidents.filter((item) => {
      // Fiscal Year Filter
      if (item.fiscalYear && String(item.fiscalYear) !== String(selectedYear)) {
        return false;
      }

      // Type Filter
      if (typeFilter !== 'ALL' && item.docType !== typeFilter) {
        return false;
      }

      // Status Filter
      if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }

      // Severity Filter
      if (severityFilter !== 'ALL') {
        if (severityFilter === 'NONE') {
          if (item.severityLevel) return false;
        } else if (String(item.severityLevel) !== String(severityFilter)) {
          return false;
        }
      }

      // Standard Filter
      if (standardFilter !== 'ALL' && item.standard !== standardFilter) {
        return false;
      }

      // Topic Filter (supports both single topic string and topics array)
      if (topicFilter !== 'ALL') {
        const hasTopicMatch = Array.isArray(item.topics)
          ? item.topics.includes(topicFilter)
          : item.topic === topicFilter;
        if (!hasTopicMatch && item.topic !== topicFilter) {
          return false;
        }
      }

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const docNo = (item.docNumber || '').toLowerCase();
        const top = `${item.topic || ''} ${Array.isArray(item.topics) ? item.topics.join(' ') : ''}`.toLowerCase();
        const desc = (item.description || '').toLowerCase();
        const evText = (Array.isArray(item.foundEvidences) ? item.foundEvidences.join(' ') : '').toLowerCase();
        const reqNames = (item.requesters || []).map((r) => (r.name || '').toLowerCase()).join(' ');
        const recNames = (item.requestees || []).map((r) => (r.name || '').toLowerCase()).join(' ');
        const sevObj = item.severityLevel && CAR_SEVERITY_INFO[item.severityLevel];
        const sevText = sevObj ? `${sevObj.label} ${sevObj.title} ${sevObj.sla}`.toLowerCase() : '';

        if (
          !docNo.includes(q) &&
          !top.includes(q) &&
          !desc.includes(q) &&
          !evText.includes(q) &&
          !reqNames.includes(q) &&
          !recNames.includes(q) &&
          !sevText.includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [carIncidents, selectedYear, typeFilter, statusFilter, severityFilter, standardFilter, topicFilter, searchQuery]);

  // Counters for selected year
  const stats = useMemo(() => {
    const yearItems = carIncidents.filter((c) => String(c.fiscalYear) === String(selectedYear));
    return {
      total: yearItems.length,
      notYetApproved: yearItems.filter((c) => c.status === CAR_INCIDENT_STATUS.NOT_YET_APPROVED).length,
      onProgress: yearItems.filter((c) => c.status === CAR_INCIDENT_STATUS.ON_PROGRESS).length,
      closed: yearItems.filter((c) => c.status === CAR_INCIDENT_STATUS.CLOSED).length,
      cancelled: yearItems.filter((c) => c.status === CAR_INCIDENT_STATUS.CANCELLED).length,
      critical: yearItems.filter((c) => String(c.severityLevel) === '4').length,
      high: yearItems.filter((c) => String(c.severityLevel) === '3').length,
      medium: yearItems.filter((c) => String(c.severityLevel) === '2').length,
      low: yearItems.filter((c) => String(c.severityLevel) === '1').length,
      unassigned: yearItems.filter((c) => !c.severityLevel).length,
    };
  }, [carIncidents, selectedYear]);

  // Delete Action Handler
  const handleDelete = async (record) => {
    if (!record) return;
    if (record.status === CAR_INCIDENT_STATUS.CLOSED) {
      await showAlert({
        type: 'warning',
        title: 'ไม่สามารถลบเอกสารได้',
        message: 'ไม่สามารถลบเอกสารที่ปิดสมบูรณ์แล้ว (Closed) ได้',
      });
      return;
    }

    const confirmed = await showConfirm({
      type: 'danger',
      title: 'ยืนยันการลบเอกสาร',
      message: `ยืนยันการลบเอกสาร ${record.docNumber} (${record.docType}) หรือไม่?\nการกระทำนี้ไม่สามารถย้อนกลับได้`,
      confirmText: 'ลบเอกสาร',
    });
    if (!confirmed) return;

    try {
      const actor = {
        name: currentPersonnel?.name || currentUser?.displayName || 'DCC',
        email: currentUser?.email || currentPersonnel?.email || '',
      };
      await deleteCarIncident(record.id, actor, yearlyConfig, isAdmin);
      showFeedback(`ลบเอกสาร ${record.docNumber} เรียบร้อยแล้ว`, 'success');
      if (isDetailModalOpen) setIsDetailModalOpen(false);
    } catch (err) {
      console.error('Delete error:', err);
      showFeedback(err.message || 'ไม่สามารถลบเอกสารได้', 'error');
    }
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#F8FAFC', paddingBottom: '4rem' }}>
      {/* Top Banner / Hero */}
      <div
        style={{
          background: 'linear-gradient(135deg, #1E293B 0%, #334155 100%)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
          boxShadow: '0 10px 30px -5px rgba(15, 23, 42, 0.3)',
          color: '#FFFFFF',
          padding: '2.5rem 1.5rem 3.5rem',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div style={{ maxWidth: '1200px', margin: '0 auto', position: 'relative', zIndex: 1 }}>
          {/* Breadcrumb Navigation */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.85rem',
              color: '#FED7AA',
              marginBottom: '1.25rem',
            }}
          >
            <Link
              href="/ims"
              style={{
                color: '#FFFFFF',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontWeight: 600,
              }}
            >
              <ArrowLeft size={16} />
              <span>ระบบบริหารงาน IMS</span>
            </Link>
            <span>/</span>
            <span style={{ color: '#FB923C', fontWeight: 700 }}>CAR & Incident Hub</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1.5rem',
            }}
          >
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 12px',
                  borderRadius: '999px',
                  background: 'rgba(249, 115, 22, 0.22)',
                  border: '1px solid rgba(249, 115, 22, 0.4)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: '#FED7AA',
                  marginBottom: '0.75rem',
                }}
              >
                <ShieldCheck size={15} color="#FB923C" />
                <span>ICIT-FM-COMMON-013, 19 DEC 2025 Version 5.0 (Internal Use)</span>
              </div>
              <h1
                style={{
                  fontSize: 'clamp(1.75rem, 3.5vw, 2.35rem)',
                  fontWeight: 800,
                  margin: '0 0 0.5rem 0',
                  letterSpacing: '-0.02em',
                }}
              >
                CAR &amp; Incident Hub
              </h1>
              <p
                style={{
                  fontSize: '0.95rem',
                  color: '#E2E8F0',
                  margin: 0,
                  maxWidth: '740px',
                  lineHeight: 1.5,
                }}
              >
                ศูนย์จัดการใบแจ้งการแก้ไขและป้องกัน (Corrective Action Request) และรับมืออุบัติการณ์ (Security Incident)
                เชื่อมโยงผลการตรวจติดตามภายใน (NC) พร้อมติดตามกระบวนการแก้ไขและการประเมินผลอย่างเป็นรูปธรรม
              </p>
            </div>

            {/* Year Selector & Quick Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-end' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'rgba(255, 255, 255, 0.12)',
                  backdropFilter: 'blur(8px)',
                  padding: '6px 14px',
                  borderRadius: '12px',
                  border: '1px solid rgba(255, 255, 255, 0.25)',
                }}
              >
                <Calendar size={18} color="#FB923C" />
                <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>ปีงบประมาณ:</span>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#FFFFFF',
                    fontWeight: 800,
                    fontSize: '1rem',
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y} style={{ color: '#0F172A' }}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!currentUser) {
                    if (handleGoogleSignIn) {
                      handleGoogleSignIn();
                    } else {
                      showAlert({
                        type: 'info',
                        title: 'กรุณาเข้าสู่ระบบ',
                        message: 'กรุณาเข้าสู่ระบบด้วยบัญชี Google เพื่อออกเอกสาร CAR/Incident',
                      });
                    }
                    return;
                  }
                  setEditingRecord(null);
                  setIsFormModalOpen(true);
                }}
                className="btn btn-primary"
                style={{
                  background: 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)',
                  color: '#FFFFFF',
                  border: 'none',
                  boxShadow: '0 4px 12px rgba(249, 115, 22, 0.3)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: 800,
                  fontSize: '0.9rem',
                  padding: '0.6rem 1.25rem',
                  borderRadius: '10px',
                  cursor: 'pointer',
                }}
              >
                <Plus size={18} />
                <span>+ ออกเอกสาร CAR / Incident</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div
        style={{
          maxWidth: '1200px',
          margin: '-1.75rem auto 0',
          padding: '0 1.5rem',
          position: 'relative',
          zIndex: 2,
        }}
      >
        <div
          style={{
            background: yearlyConfig?._isConfigured ? '#FFF7ED' : '#FFFBEB',
            border: `1px solid ${yearlyConfig?._isConfigured ? '#FFEDD5' : '#FDE68A'}`,
            borderRadius: '12px',
            padding: '0.85rem 1.25rem',
            marginBottom: '1.5rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            fontSize: '0.85rem',
            boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: yearlyConfig?._isConfigured ? '#9A3412' : '#92400E' }}>
            <Users size={17} />
            {yearlyConfig?._isConfigured ? (
              <span>
                <strong>ผู้รับผิดชอบระบบ IMS ปีงบประมาณ {selectedYear}:</strong>{' '}
                {yearlyConfig?.mrName && (
                  <>
                    MR (ตัวแทนฝ่ายบริหาร) คือ <strong>{yearlyConfig.mrName}</strong> &bull;{' '}
                  </>
                )}
                DCC (ผู้ควบคุมเอกสาร) คือ{' '}
                <strong>{yearlyConfig?.dccName || '-'}</strong>
                {yearlyConfig?.leadAuditorName && (
                  <> &bull; Lead IA: <strong>{yearlyConfig.leadAuditorName}</strong></>
                )}
                {yearlyConfig?.auditors && yearlyConfig.auditors.length > 0
                  ? ` • ผู้ตรวจ ${yearlyConfig.auditors.length} ท่าน`
                  : ''}
              </span>
            ) : (
              <span>
                <strong>ปีงบประมาณ {selectedYear}:</strong>{' '}
                <span style={{ color: '#B45309' }}>ยังไม่ได้กำหนดคณะผู้ตรวจติดตามภายใน — ข้อมูลจะถูกนำเข้าอัตโนมัติจาก Internal Audit Report Service เมื่อมีการกำหนด</span>
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {yearlyConfig?.appointmentOrderUrl && (
              <a
                href={yearlyConfig.appointmentOrderUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="เปิดดูคำสั่งแต่งตั้งคณะผู้ตรวจติดตาม (Google Drive)"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: '#EA580C',
                  background: '#FFEDD5',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  textDecoration: 'none',
                  border: '1px solid #FED7AA',
                  transition: 'all 0.2s ease',
                }}
              >
                <ExternalLink size={13} />
                <span>คำสั่งแต่งตั้ง</span>
              </a>
            )}
            {isDCC && (
              <span
                style={{
                  background: '#EA580C',
                  color: '#FFFFFF',
                  padding: '2px 10px',
                  borderRadius: '999px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                }}
              >
                ท่านเป็น DCC ประจำปีงบประมาณนี้
              </span>
            )}
          </div>
        </div>
        {/* Feedback Toast */}
        {feedbackMessage && (
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.85rem 1.25rem',
              borderRadius: '10px',
              backgroundColor: feedbackMessage.type === 'error' ? '#FEE2E2' : '#ECFDF5',
              border: `1px solid ${feedbackMessage.type === 'error' ? '#FECACA' : '#A7F3D0'}`,
              color: feedbackMessage.type === 'error' ? '#DC2626' : '#059669',
              fontSize: '0.875rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
            }}
          >
            {feedbackMessage.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
            <span>{feedbackMessage.msg}</span>
          </div>
        )}

        {/* Stats Metrics Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '1rem',
            marginBottom: '1.5rem',
          }}
        >
          {/* Total */}
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '1rem',
              padding: '1.25rem',
              border: '1px solid #E2E8F0',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748B', fontSize: '0.8rem', fontWeight: 700 }}>
              <span>เอกสารทั้งหมด</span>
              <FileText size={18} color="#0D9488" />
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#0F172A', marginTop: '6px' }}>
              {stats.total}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '2px' }}>
              ประจำปีงบประมาณ {selectedYear}
            </div>
          </div>

          {/* Not Yet Approved */}
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '1rem',
              padding: '1.25rem',
              border: '1px solid #E2E8F0',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748B', fontSize: '0.8rem', fontWeight: 700 }}>
              <span>รอดำเนินการ</span>
              <Clock size={18} color="#D97706" />
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#D97706', marginTop: '6px' }}>
              {stats.notYetApproved}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '2px' }}>
              รอจัดทำแผนหรือรออนุมัติ
            </div>
          </div>

          {/* On Progress */}
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '1rem',
              padding: '1.25rem',
              border: '1px solid #E2E8F0',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748B', fontSize: '0.8rem', fontWeight: 700 }}>
              <span>กำลังดำเนินการ</span>
              <AlertOctagon size={18} color="#2563EB" />
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#2563EB', marginTop: '6px' }}>
              {stats.onProgress}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '2px' }}>
              ปฏิบัติการแก้ไข / รอติดตามผล
            </div>
          </div>

          {/* Closed */}
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '1rem',
              padding: '1.25rem',
              border: '1px solid #E2E8F0',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#64748B', fontSize: '0.8rem', fontWeight: 700 }}>
              <span>ปิดสมบูรณ์</span>
              <CheckCircle2 size={18} color="#059669" />
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#059669', marginTop: '6px' }}>
              {stats.closed}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '2px' }}>
              แก้ไขสำเร็จ / ล็อกการลบ
            </div>
          </div>
        </div>

        {/* Severity Quick Indicator / Filter Pills */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '0.75rem',
            padding: '0.75rem 1.25rem',
            border: '1px solid #E2E8F0',
            boxShadow: '0 2px 4px rgba(0, 0, 0, 0.03)',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', fontWeight: 700, color: '#334155' }}>
            <span>⚡ ระดับความรุนแรง (Severity):</span>
            <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#64748B' }}>
              (คลิกเพื่อกรองข้อมูลด่วน)
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { id: '4', label: 'วิกฤติ (4)', count: stats.critical, color: '#DC2626', bg: '#FEF2F2', border: '#FCA5A5' },
              { id: '3', label: 'รุนแรง (3)', count: stats.high, color: '#EA580C', bg: '#FFF7ED', border: '#FDBA74' },
              { id: '2', label: 'ปานกลาง (2)', count: stats.medium, color: '#D97706', bg: '#FEF3C7', border: '#FCD34D' },
              { id: '1', label: 'เล็กน้อย (1)', count: stats.low, color: '#16A34A', bg: '#F0FDF4', border: '#86EFAC' },
            ].map((pill) => {
              const isActive = severityFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setSeverityFilter(isActive ? 'ALL' : pill.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '20px',
                    border: `1.5px solid ${isActive ? pill.color : pill.border}`,
                    backgroundColor: isActive ? pill.color : pill.bg,
                    color: isActive ? '#FFFFFF' : pill.color,
                    fontSize: '0.775rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: isActive ? `0 2px 6px ${pill.color}35` : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span>●</span>
                  <span>{pill.label}</span>
                  <span
                    style={{
                      padding: '1px 6px',
                      borderRadius: '10px',
                      backgroundColor: isActive ? 'rgba(255,255,255,0.25)' : '#FFFFFF',
                      fontSize: '0.725rem',
                      fontWeight: 800,
                    }}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}

            {severityFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSeverityFilter('ALL')}
                style={{
                  border: 'none',
                  background: 'none',
                  color: '#64748B',
                  fontSize: '0.75rem',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  padding: '2px 6px',
                }}
              >
                ล้างตัวกรอง ({severityFilter === 'NONE' ? 'ยังไม่ได้ระบุ' : CAR_SEVERITY_INFO[severityFilter]?.label || severityFilter})
              </button>
            )}
          </div>
        </div>

        {/* Filters & Search Bar */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '1rem',
            padding: '1.25rem',
            border: '1px solid #E2E8F0',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
            marginBottom: '1.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.75rem',
            }}
          >
            {/* Search Input */}
            <div style={{ position: 'relative', flex: 1, minWidth: '260px' }}>
              <Search
                size={16}
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#94A3B8',
                }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาเลขที่เอกสาร, หัวข้อตรวจติดตาม, ผู้ร้องขอ, หรือผู้รับบริการ..."
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 36px',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  fontSize: '0.875rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Type Filter Buttons */}
            <div style={{ display: 'flex', gap: '6px', background: '#F1F5F9', padding: '3px', borderRadius: '8px' }}>
              {['ALL', 'CAR', 'INCIDENT'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: 'none',
                    background: typeFilter === t ? '#FFFFFF' : 'transparent',
                    color: typeFilter === t ? '#0F766E' : '#64748B',
                    fontWeight: typeFilter === t ? 800 : 600,
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    boxShadow: typeFilter === t ? '0 1px 3px rgba(0, 0, 0, 0.1)' : 'none',
                  }}
                >
                  {t === 'ALL' ? 'ทั้งหมด' : t}
                </button>
              ))}
            </div>
          </div>

          {/* Secondary Dropdown Filters */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            {/* Status */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                fontSize: '0.8rem',
                color: '#334155',
                backgroundColor: '#FFFFFF',
              }}
            >
              <option value="ALL">-- สถานะทั้งหมด --</option>
              <option value={CAR_INCIDENT_STATUS.NOT_YET_APPROVED}>รอดำเนินการ (Not Yet Approved)</option>
              <option value={CAR_INCIDENT_STATUS.ON_PROGRESS}>กำลังดำเนินการ (On Progress)</option>
              <option value={CAR_INCIDENT_STATUS.CLOSED}>ปิดสมบูรณ์ (Closed)</option>
              <option value={CAR_INCIDENT_STATUS.CANCELLED}>ยกเลิก (Cancelled)</option>
            </select>

            {/* Severity Filter */}
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                fontSize: '0.8rem',
                color: '#334155',
                backgroundColor: '#FFFFFF',
              }}
            >
              <option value="ALL">-- ทุกระดับความรุนแรง --</option>
              <option value="4">🔴 วิกฤติ (4)</option>
              <option value="3">🟠 รุนแรง (3)</option>
              <option value="2">🟡 ปานกลาง (2)</option>
              <option value="1">🟢 เล็กน้อย (1)</option>
              <option value="NONE">⚪ ยังไม่ได้ระบุ</option>
            </select>

            {/* Standard */}
            <select
              value={standardFilter}
              onChange={(e) => setStandardFilter(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                fontSize: '0.8rem',
                color: '#334155',
                backgroundColor: '#FFFFFF',
              }}
            >
              <option value="ALL">-- ทุกมาตรฐาน --</option>
              {IMS_STANDARDS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            {/* Topic Filter */}
            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                fontSize: '0.8rem',
                color: '#334155',
                backgroundColor: '#FFFFFF',
                maxWidth: '320px',
              }}
            >
              <option value="ALL">-- ทุกหัวข้อตรวจติดตาม (23 รายการ) --</option>
              {IMS_AUDIT_TOPICS.map((top, idx) => (
                <option key={top} value={top}>
                  {idx + 1}. {top}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Records Data Table */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '1rem',
            border: '1px solid #E2E8F0',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
            overflow: 'hidden',
          }}
        >
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#475569' }}>
                  <th style={{ padding: '12px 16px', textAlign: 'left', minWidth: '130px' }}>เลขที่เอกสาร</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', minWidth: '90px' }}>ประเภท</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', minWidth: '130px' }}>ความรุนแรง</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', minWidth: '240px' }}>มาตรฐาน & หัวข้อ</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', minWidth: '160px' }}>ผู้ร้องขอ</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', minWidth: '170px' }}>ผู้รับการร้องขอ</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', minWidth: '120px' }}>สถานะ</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', minWidth: '120px' }}>ความคืบหน้า</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right', minWidth: '150px' }}>การจัดการ</th>
                </tr>
              </thead>
              <tbody>
                {filteredList.map((item) => {
                  const statusObj = CAR_INCIDENT_STATUS_INFO[item.status] || {
                    label: item.status,
                    shortLabel: item.status,
                    color: '#475569',
                    bg: '#F1F5F9',
                    border: '#CBD5E1',
                  };

                  // Step progress
                  const totalSteps = (item.actionPlans || []).length;
                  const completedSteps = (item.actionPlans || []).filter((s) => Boolean(s.completedDate && s.signature)).length;
                  const progressPct = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

                  const canManageThisStatus = canUserManageCarIncidentStatus(item, currentUser, currentPersonnel, yearlyConfig, isAdmin);
                  const canDeleteThis = canUserDeleteCarIncident(item, currentUser, currentPersonnel, yearlyConfig, isAdmin);

                  return (
                    <tr
                      key={item.id}
                      style={{
                        borderBottom: '1px solid #F1F5F9',
                        transition: 'background-color 0.15s ease',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#F8FAFC')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#FFFFFF')}
                    >
                      {/* Document Code */}
                      <td style={{ padding: '12px 16px' }}>
                        <div
                          onClick={() => {
                            setSelectedRecordForDetail(item);
                            setIsDetailModalOpen(true);
                          }}
                          style={{
                            fontWeight: 800,
                            color: '#0D9488',
                            cursor: 'pointer',
                          }}
                        >
                          {item.docNumber}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>
                          {formatDateDDMMYYYYBE(item.requestDate) || item.requestDate || '-'}
                        </div>
                      </td>

                      {/* Type Badge */}
                      <td style={{ padding: '12px 16px' }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            backgroundColor: item.docType === 'INCIDENT' ? '#FEF3C7' : '#EFF6FF',
                            color: item.docType === 'INCIDENT' ? '#B45309' : '#1D4ED8',
                            border: `1px solid ${item.docType === 'INCIDENT' ? '#FDE68A' : '#BFDBFE'}`,
                          }}
                        >
                          {item.docType}
                        </span>
                      </td>

                      {/* Severity Badge */}
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        {item.severityLevel && CAR_SEVERITY_INFO[item.severityLevel] ? (
                          <span
                            onClick={() => {
                              setSelectedRecordForDetail(item);
                              setIsDetailModalOpen(true);
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              fontSize: '0.75rem',
                              fontWeight: 800,
                              backgroundColor: CAR_SEVERITY_INFO[item.severityLevel].bg,
                              color: CAR_SEVERITY_INFO[item.severityLevel].color,
                              border: `1px solid ${CAR_SEVERITY_INFO[item.severityLevel].border}`,
                              whiteSpace: 'nowrap',
                              cursor: 'pointer',
                            }}
                            title={`ระดับความรุนแรง: ${CAR_SEVERITY_INFO[item.severityLevel].label} (${CAR_SEVERITY_INFO[item.severityLevel].sla})`}
                          >
                            <span>●</span>
                            <span>{CAR_SEVERITY_INFO[item.severityLevel].label}</span>
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>-</span>
                        )}
                      </td>

                      {/* Standard & Topic */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 700, color: '#1E293B', marginBottom: '2px' }}>
                          {Array.isArray(item.topics) && item.topics.length > 1 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              {item.topics.map((t, idx) => (
                                <span key={idx} style={{ fontSize: '0.825rem', lineHeight: 1.35 }}>
                                  {idx + 1}. {t}
                                </span>
                              ))}
                            </div>
                          ) : (
                            item.topic
                          )}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
                          {item.standard} {item.clauses ? `(ข้อ ${item.clauses})` : ''}
                        </div>
                      </td>

                      {/* Requesters */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontSize: '0.8rem', color: '#1E293B', fontWeight: 600 }}>
                          {(item.requesters || []).map((r) => r.name).join(', ') || '-'}
                        </div>
                        <div style={{ fontSize: '0.725rem', color: '#64748B' }}>
                          {item.requesterStatus === 'AUDITOR' ? 'ผู้ตรวจติดตามภายใน' : item.requesterStatus === 'CUSTOMER' ? 'ผู้รับบริการ' : 'อื่นๆ'}
                        </div>
                      </td>

                      {/* Requestees */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontSize: '0.8rem', color: '#1E293B', fontWeight: 600 }}>
                          {(item.requestees || []).map((r) => r.name).join(', ') || '-'}
                        </div>
                        <div style={{ fontSize: '0.725rem', color: '#64748B' }}>
                          {item.requestees && item.requestees.length > 1 ? `(${item.requestees.length} ท่าน)` : 'ผู้รับผิดชอบบริการ'}
                        </div>
                      </td>

                      {/* Status */}
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: '999px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            backgroundColor: statusObj.bg,
                            color: statusObj.color,
                            border: `1px solid ${statusObj.border}`,
                          }}
                        >
                          {statusObj.shortLabel || statusObj.label}
                        </span>
                      </td>

                      {/* Progress Bar */}
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: progressPct === 100 ? '#059669' : '#334155' }}>
                            {completedSteps}/{totalSteps} ขั้นตอน ({progressPct}%)
                          </div>
                          <div style={{ width: '80px', height: '6px', backgroundColor: '#E2E8F0', borderRadius: '999px', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${progressPct}%`,
                                height: '100%',
                                backgroundColor: progressPct === 100 ? '#10B981' : '#0D9488',
                              }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Action Buttons */}
                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px' }}>
                          {/* View Detail Modal */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRecordForDetail(item);
                              setIsDetailModalOpen(true);
                            }}
                            className="btn-icon"
                            title="เปิดดูแบบฟอร์มเต็ม (Print / View)"
                            style={{
                              padding: '5px',
                              background: 'transparent',
                              border: 'none',
                              color: '#0D9488',
                              cursor: 'pointer',
                            }}
                          >
                            <Eye size={16} />
                          </button>

                          {/* Edit Modal */}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRecord(item);
                              setIsFormModalOpen(true);
                            }}
                            className="btn-icon"
                            title="แก้ไขข้อมูลแบบฟอร์ม"
                            style={{
                              padding: '5px',
                              background: 'transparent',
                              border: 'none',
                              color: '#64748B',
                              cursor: 'pointer',
                            }}
                          >
                            <Edit size={16} />
                          </button>

                          {/* DCC Reminder Button (Envelope Icon using Mail from lucide-react) */}
                          {isDCC && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRecordForReminder(item);
                                setIsReminderModalOpen(true);
                              }}
                              className="btn-icon text-secondary"
                              title="ส่งอีเมลแจ้งเตือนติดตาม (DCC Reminder)"
                              style={{
                                padding: '5px',
                                background: 'transparent',
                                border: 'none',
                                color: '#0D9488',
                                cursor: 'pointer',
                              }}
                            >
                              <Mail size={16} />
                            </button>
                          )}

                          {/* Delete Button (Only for DCC / Admin, forbidden if Closed) */}
                          {isDCC && (
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              disabled={!canDeleteThis}
                              title={item.status === CAR_INCIDENT_STATUS.CLOSED ? 'เอกสารปิดสมบูรณ์แล้ว ไม่สามารถลบได้' : 'ลบเอกสาร'}
                              style={{
                                padding: '5px',
                                background: 'transparent',
                                border: 'none',
                                color: canDeleteThis ? '#DC2626' : '#CBD5E1',
                                cursor: canDeleteThis ? 'pointer' : 'not-allowed',
                              }}
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredList.length === 0 && (
                  <tr>
                    <td colSpan={9} style={{ padding: '3rem', textAlign: 'center', color: '#94A3B8' }}>
                      <FileText size={36} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                      <div>ไม่พบเอกสาร CAR หรือ Incident ตามเงื่อนไขที่เลือก</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modals */}
      {isFormModalOpen && (
        <CarIncidentModal
          isOpen={isFormModalOpen}
          onClose={() => setIsFormModalOpen(false)}
          record={editingRecord}
          defaultYear={selectedYear}
          currentUser={currentUser}
          currentPersonnel={currentPersonnel}
          personnelList={personnelList}
          yearlyConfig={yearlyConfig}
          availableNcAudits={availableNcAudits}
          isAdmin={isAdmin}
          onSaved={(saved) => {
            showFeedback(`บันทึกเอกสาร ${saved.docNumber} สำเร็จ`, 'success');
            setIsFormModalOpen(false);
          }}
        />
      )}

      {isDetailModalOpen && (
        <CarIncidentDetailModal
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          record={selectedRecordForDetail}
          currentUser={currentUser}
          currentPersonnel={currentPersonnel}
          yearlyConfig={yearlyConfig}
          isAdmin={isAdmin}
          onEdit={() => {
            setEditingRecord(selectedRecordForDetail);
            setIsDetailModalOpen(false);
            setIsFormModalOpen(true);
          }}
          onDelete={() => handleDelete(selectedRecordForDetail)}
          onManageStatus={() => {
            setSelectedRecordForStatus(selectedRecordForDetail);
            setIsStatusModalOpen(true);
          }}
          onSendReminder={() => {
            setSelectedRecordForReminder(selectedRecordForDetail);
            setIsReminderModalOpen(true);
          }}
        />
      )}

      {isStatusModalOpen && (
        <CarIncidentStatusModal
          isOpen={isStatusModalOpen}
          onClose={() => setIsStatusModalOpen(false)}
          record={selectedRecordForStatus}
          currentUser={currentUser}
          currentPersonnel={currentPersonnel}
          yearlyConfig={yearlyConfig}
          isAdmin={isAdmin}
          onStatusUpdated={(updated) => {
            showFeedback(`ปรับเปลี่ยนสถานะ ${updated.docNumber} เรียบร้อยแล้ว`, 'success');
            if (selectedRecordForDetail && selectedRecordForDetail.id === updated.id) {
              setSelectedRecordForDetail(updated);
            }
          }}
        />
      )}

      {isReminderModalOpen && (
        <CarIncidentReminderModal
          isOpen={isReminderModalOpen}
          onClose={() => setIsReminderModalOpen(false)}
          record={selectedRecordForReminder}
          currentUser={currentUser}
          currentPersonnel={currentPersonnel}
          onReminderSent={() => {
            showFeedback('ส่งอีเมลแจ้งเตือนติดตามความคืบหน้าเรียบร้อยแล้ว', 'success');
          }}
        />
      )}
    </div>
  );
}
