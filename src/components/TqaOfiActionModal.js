'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Save,
  CheckCircle2,
  Clock,
  AlertCircle,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Link as LinkIcon,
  Link2,
  ExternalLink,
  Globe,
  Heading1,
  Heading2,
  Quote,
  RotateCcw,
  Sparkles,
  User,
  Tag,
  Check,
  Calendar,
  Layers,
  Copy,
  Search,
  Eye,
  FileText,
} from 'lucide-react';
import { saveTqaOfiItem, canEditTqaOfiProgress, normalizeTqaRounds, computeOverallStatus } from '@/lib/tqaOfiService';
import { useModal } from '@/context/ModalContext';
import { TQA_STATUS_CONFIG } from '@/lib/tqaSeedData';
import { formatDateDDMMYYYYBE } from '@/lib/dateUtils';
import TqaBulletList, { parseBulletItems } from '@/components/TqaBulletList';

const ROUND_TABS = [
  { key: 'round1', num: 1, label: 'รอบที่ 1', shortLabel: 'รอบ 1 (ครั้งที่ 1)', isSummary: false },
  { key: 'round2', num: 2, label: 'รอบที่ 2', shortLabel: 'รอบ 2 (ครั้งที่ 2)', isSummary: false },
  { key: 'round3', num: 3, label: 'รอบที่ 3', shortLabel: 'รอบ 3 (ครั้งที่ 3)', isSummary: false },
  {
    key: 'summary',
    num: 'สรุป',
    label: 'สรุป กระบวนการ/สิ่ง ที่ได้ทำการปรับปรุง',
    shortLabel: 'สรุป กระบวนการ/สิ่ง ที่ได้ทำการปรับปรุง',
    isSummary: true,
  },
];

export default function TqaOfiActionModal({
  isOpen,
  onClose,
  ofiItem,
  fiscalYear,
  currentUser,
  currentPersonnel,
  isAdmin = false,
  initialRound = 'round1',
  onSaved,
}) {
  const { showAlert } = useModal();
  const [activeRound, setActiveRound] = useState(initialRound || 'round1');
  const [roundsData, setRoundsData] = useState(() => normalizeTqaRounds(ofiItem));
  const [currentRoundStatus, setCurrentRoundStatus] = useState('PENDING');
  const [htmlContent, setHtmlContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [linkModalUrl, setLinkModalUrl] = useState('');
  const [linkModalText, setLinkModalText] = useState('');
  const [linkModalError, setLinkModalError] = useState('');
  const [linkModalSuccess, setLinkModalSuccess] = useState('');
  const [insertedCount, setInsertedCount] = useState(0);
  const savedRangeRef = useRef(null);
  const editorRef = useRef(null);

  const canEdit = canEditTqaOfiProgress(ofiItem, currentUser, currentPersonnel, isAdmin);

  // Initialize or update data when modal opens or ofiItem changes
  useEffect(() => {
    if (isOpen && ofiItem) {
      const normalized = normalizeTqaRounds(ofiItem);
      setRoundsData(normalized);
      const targetRound = initialRound && normalized[initialRound] ? initialRound : 'round1';
      setActiveRound(targetRound);
      const roundObj = normalized[targetRound] || { status: 'PENDING', actionReport: '' };
      setCurrentRoundStatus(roundObj.status || 'PENDING');
      setHtmlContent(roundObj.actionReport || '');
      setErrorMsg('');
      setSuccessMsg('');

      if (editorRef.current) {
        editorRef.current.innerHTML = formatHtmlLinks(roundObj.actionReport || '');
      }
    }
  }, [isOpen, ofiItem, initialRound]);

  // Handle switching round tab
  const handleTabChange = (newRoundKey) => {
    if (newRoundKey === activeRound) return;

    // Persist current editor text to previous round state in memory
    const currentText = editorRef.current ? editorRef.current.innerHTML : htmlContent;
    const updatedRounds = {
      ...roundsData,
      [activeRound]: {
        ...roundsData[activeRound],
        status: currentRoundStatus,
        actionReport: currentText,
      },
    };
    setRoundsData(updatedRounds);

    // Switch to new round
    setActiveRound(newRoundKey);
    const newRoundObj = updatedRounds[newRoundKey] || { status: 'PENDING', actionReport: '' };
    setCurrentRoundStatus(newRoundObj.status || 'PENDING');
    setHtmlContent(newRoundObj.actionReport || '');

    if (editorRef.current) {
      editorRef.current.innerHTML = formatHtmlLinks(newRoundObj.actionReport || '');
    }
    setErrorMsg('');
    setSuccessMsg('');
  };

  if (!isOpen || !ofiItem) return null;

  const formatHtmlLinks = (html) => {
    if (!html) return '';
    if (typeof window !== 'undefined') {
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = html;
      const anchors = tempDiv.querySelectorAll('a');
      anchors.forEach((a) => {
        let href = a.getAttribute('href') || '';
        if (href && !/^https?:\/\//i.test(href) && !href.startsWith('mailto:') && !href.startsWith('#')) {
          href = `https://${href}`;
          a.setAttribute('href', href);
        }
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
        a.style.color = '#2563EB';
        a.style.textDecoration = 'underline';
        a.style.fontWeight = '500';
        a.style.wordBreak = 'break-all';
      });
      return tempDiv.innerHTML;
    }
    return html;
  };

  const handleFormat = (command, value = null) => {
    if (!canEdit) return;
    if (editorRef.current) {
      editorRef.current.focus();
    }
    document.execCommand(command, false, value);
    if (editorRef.current) {
      setHtmlContent(editorRef.current.innerHTML);
    }
  };

  const handleOpenLinkModal = () => {
    if (!canEdit) return;

    // 1. Get current selection from window
    const selection = window.getSelection();
    let savedRange = null;
    let selectedText = '';

    if (selection && selection.rangeCount > 0) {
      try {
        savedRange = selection.getRangeAt(0).cloneRange();
        selectedText = savedRange.toString().trim();
      } catch {
        savedRange = null;
      }
    }

    savedRangeRef.current = savedRange;

    // 2. Pre-fill default URL and display text
    let defaultUrl = '';
    let defaultText = selectedText;

    if (selectedText.startsWith('http://') || selectedText.startsWith('https://')) {
      defaultUrl = selectedText;
      defaultText = selectedText;
    } else if (selectedText.includes('.') && !selectedText.includes(' ') && selectedText.length > 3) {
      defaultUrl = `https://${selectedText}`;
      defaultText = selectedText;
    }

    setLinkModalUrl(defaultUrl);
    setLinkModalText(defaultText);
    setLinkModalError('');
    setLinkModalSuccess('');
    setInsertedCount(0);
    setIsLinkModalOpen(true);
  };

  const handleCloseLinkModal = () => {
    setIsLinkModalOpen(false);
    setLinkModalUrl('');
    setLinkModalText('');
    setLinkModalError('');
    setLinkModalSuccess('');
    setInsertedCount(0);
    savedRangeRef.current = null;
  };

  const handleConfirmInsertLink = (e) => {
    if (e) e.preventDefault();

    const trimmedUrl = (linkModalUrl || '').trim();
    if (!trimmedUrl || trimmedUrl === 'https://' || trimmedUrl === 'http://') {
      setLinkModalError('กรุณาระบุ URL ของลิงก์ที่ต้องการแนบ');
      setLinkModalSuccess('');
      return;
    }

    let finalUrl = trimmedUrl;
    if (!/^https?:\/\//i.test(finalUrl)) {
      finalUrl = `https://${finalUrl}`;
    }

    // 3. Restore focus & selection
    if (editorRef.current) {
      editorRef.current.focus();
    }

    const selection = window.getSelection();
    if (savedRangeRef.current && selection) {
      try {
        selection.removeAllRanges();
        selection.addRange(savedRangeRef.current);
      } catch {
        // ignore range restore error
      }
    }

    // 4. Insert link HTML
    const displayText = (linkModalText || '').trim() || finalUrl;
    const linkHtml = `<a href="${finalUrl}" target="_blank" rel="noopener noreferrer" style="color: #2563EB; text-decoration: underline; font-weight: 500; word-break: break-all;">${displayText}</a>&nbsp;`;

    try {
      document.execCommand('insertHTML', false, linkHtml);
    } catch {
      if (editorRef.current) {
        editorRef.current.innerHTML += ` ${linkHtml}`;
      }
    }

    // 5. Update savedRangeRef to cursor position after the inserted link for subsequent links
    const newSelection = window.getSelection();
    if (newSelection && newSelection.rangeCount > 0) {
      try {
        savedRangeRef.current = newSelection.getRangeAt(0).cloneRange();
      } catch {
        savedRangeRef.current = null;
      }
    }

    // 6. Ensure all <a> tags inside editor have target="_blank", rel="noopener noreferrer", and blue underline styling
    if (editorRef.current) {
      const formatted = formatHtmlLinks(editorRef.current.innerHTML);
      editorRef.current.innerHTML = formatted;
      setHtmlContent(formatted);
    }

    // 7. Keep modal OPEN, clear input fields, show success feedback
    setLinkModalUrl('');
    setLinkModalText('');
    setLinkModalError('');
    setInsertedCount((prev) => prev + 1);
    setLinkModalSuccess('แทรกลิงก์ลงในกล่องข้อความแล้ว (อย่าลืมคลิกปุ่ม "บันทึกรายงานผล" ด้านล่างเพื่อบันทึกลงฐานข้อมูล)');
  };

  const handleCopyFromPreviousRound = (sourceKey) => {
    if (!canEdit) return;
    const sourceReport = roundsData[sourceKey]?.actionReport || '';
    if (!sourceReport) {
      showAlert({
        type: 'info',
        title: 'ไม่พบข้อมูล',
        message: 'รอบก่อนหน้ายังไม่มีข้อมูลรายงานผล',
      });
      return;
    }
    if (editorRef.current) {
      editorRef.current.innerHTML = sourceReport;
      setHtmlContent(sourceReport);
    }
  };

  const handleSave = async () => {
    if (!canEdit) {
      setErrorMsg('คุณไม่มีสิทธิ์บันทึกผลการดำเนินงานสำหรับข้อเสนอแนะนี้ (ต้องเป็น Admin หรือผู้รายงานผลที่ได้รับมอบหมาย)');
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const rawContent = editorRef.current ? editorRef.current.innerHTML : htmlContent;
      const contentToSave = formatHtmlLinks(rawContent);
      const isReportFilled = !!(contentToSave && contentToSave.replace(/<[^>]*>/g, '').trim());
      const updatedByName = currentPersonnel?.name || currentUser?.displayName || currentUser?.email || 'Admin';
      const nowIso = new Date().toISOString();

      // Build updated rounds (step-based reporting + improvement summary)
      const roundIdentifier = activeRound === 'summary' ? 'summary' : (activeRound === 'round1' ? 1 : activeRound === 'round2' ? 2 : 3);
      const updatedRounds = {
        ...roundsData,
        [activeRound]: {
          ...roundsData[activeRound],
          round: roundIdentifier,
          status: isReportFilled ? 'COMPLETED' : 'PENDING',
          actionReport: contentToSave,
          reportedBy: isReportFilled ? updatedByName : '',
          reportedAt: isReportFilled ? nowIso : '',
        },
      };

      const computedStatus = computeOverallStatus(updatedRounds);

      const payload = {
        ...ofiItem,
        status: computedStatus,
        rounds: updatedRounds,
        actionReport: contentToSave, // Store current active report for backward compatibility
        improvementSummary: updatedRounds.summary?.actionReport || ofiItem.improvementSummary || '',
        lastReportedAt: nowIso,
        lastReportedBy: updatedByName,
      };

      await saveTqaOfiItem(payload, fiscalYear, updatedByName);
      setRoundsData(updatedRounds);
      const currentTab = ROUND_TABS.find((r) => r.key === activeRound);
      setSuccessMsg(`บันทึก ${currentTab?.isSummary ? 'สรุปการปรับปรุง' : `รายงานผล ${currentTab?.label}`} เรียบร้อยแล้ว`);
      if (onSaved) onSaved(payload);
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setIsSaving(false);
    }
  };

  const currentRoundMeta = roundsData[activeRound] || {};
  const activeTabObj = ROUND_TABS.find((t) => t.key === activeRound) || ROUND_TABS[0];

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.7)',
        backdropFilter: 'blur(6px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: '1.25rem',
          maxWidth: '880px',
          width: '100%',
          maxHeight: '94vh',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          border: '1px solid #E2E8F0',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            background: 'linear-gradient(135deg, #1E293B 0%, #334155 100%)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(249, 115, 22, 0.22)',
                color: '#FB923C',
                border: '1px solid rgba(249, 115, 22, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    background: 'rgba(249, 115, 22, 0.22)',
                    color: '#FED7AA',
                    border: '1px solid rgba(249, 115, 22, 0.4)',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                  }}
                >
                  {ofiItem.itemRef || 'TQA OFI'}
                </span>
                <span style={{ fontSize: '0.825rem', color: '#CBD5E1' }}>
                  {ofiItem.category}
                </span>
              </div>
              <h3 style={{ margin: '3px 0 0', fontSize: '1.1rem', fontWeight: 800, color: '#FFFFFF' }}>
                รายงานผลการดำเนินงาน 3 รอบ (Action Progress Tracking)
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-icon"
            style={{ color: '#FFFFFF' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* 3-Round Tabs Navigation Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'stretch',
            background: '#F8FAFC',
            borderBottom: '1px solid #E2E8F0',
            padding: '0.5rem 1.5rem 0',
            gap: '8px',
            overflowX: 'auto',
          }}
        >
          {ROUND_TABS.map((tab) => {
            const isActive = activeRound === tab.key;
            const rData = roundsData[tab.key] || {};
            const rStatus = rData.status || 'PENDING';
            const statusMeta = TQA_STATUS_CONFIG[rStatus] || TQA_STATUS_CONFIG.PENDING;
            const hasReport = !!(rData.actionReport && rData.actionReport.replace(/<[^>]*>/g, '').trim());

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabChange(tab.key)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 18px',
                  borderTopLeftRadius: '10px',
                  borderTopRightRadius: '10px',
                  border: isActive ? '1px solid #E2E8F0' : '1px solid transparent',
                  borderBottom: isActive ? (tab.isSummary ? '2px solid #7C3AED' : '2px solid #6D28D9') : '1px solid transparent',
                  background: isActive ? '#FFFFFF' : 'transparent',
                  color: isActive ? '#6D28D9' : '#64748B',
                  fontWeight: isActive ? 800 : 600,
                  fontSize: '0.875rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  position: 'relative',
                  marginBottom: '-1px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                <div
                  style={{
                    width: tab.isSummary ? 'auto' : '22px',
                    height: '22px',
                    padding: tab.isSummary ? '0 6px' : '0',
                    borderRadius: tab.isSummary ? '6px' : '50%',
                    background: isActive ? (tab.isSummary ? '#7C3AED' : '#6D28D9') : (tab.isSummary ? '#EDE9FE' : '#E2E8F0'),
                    color: isActive ? '#FFFFFF' : (tab.isSummary ? '#7C3AED' : '#64748B'),
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: tab.isSummary ? '0.7rem' : '0.75rem',
                    fontWeight: 800,
                    gap: '3px',
                  }}
                >
                  {tab.isSummary ? (
                    <>
                      <Sparkles size={11} />
                      <span style={{ fontSize: '0.7rem' }}>สรุป</span>
                    </>
                  ) : (
                    tab.num
                  )}
                </div>
                <span>{tab.label}</span>

                {/* Status Pill */}
                {hasReport ? (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: '999px',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      background: tab.isSummary ? '#F5F3FF' : '#ECFDF5',
                      color: tab.isSummary ? '#7C3AED' : '#059669',
                      border: tab.isSummary ? '1px solid #DDD6FE' : '1px solid #A7F3D0',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                    }}
                  >
                    <CheckCircle2 size={12} color={tab.isSummary ? '#7C3AED' : '#059669'} />
                    {tab.isSummary ? 'บันทึกแล้ว' : 'รายงานแล้ว'}
                  </span>
                ) : (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: '999px',
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      background: '#F1F5F9',
                      color: '#64748B',
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    {tab.isSummary ? 'ยังไม่บันทึก' : 'ยังไม่รายงาน'}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Modal Body Scrollable */}
        <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Compact Finding, Evidence & Impact trigger bar */}
          <div
            onClick={() => setIsDetailModalOpen(true)}
            style={{
              background: 'linear-gradient(135deg, #F8FAFC 0%, #F1F5F9 100%)',
              borderRadius: '10px',
              padding: '0.75rem 1rem',
              border: '1px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: '#EDE9FE',
                  color: '#6D28D9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <FileText size={17} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#4C1D95' }}>
                    ข้อค้นพบและหลักฐาน (Finding & Evidence)
                  </span>
                  {ofiItem.evidence && (
                    <span style={{ fontSize: '0.7rem', color: '#0369A1', background: '#E0F2FE', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                      Evidence {parseBulletItems(ofiItem.evidence).length > 1 ? `(${parseBulletItems(ofiItem.evidence).length})` : ''}
                    </span>
                  )}
                  {ofiItem.potentialImpact && (
                    <span style={{ fontSize: '0.7rem', color: '#065F46', background: '#DCFCE7', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                      Impact {parseBulletItems(ofiItem.potentialImpact).length > 1 ? `(${parseBulletItems(ofiItem.potentialImpact).length})` : ''}
                    </span>
                  )}
                </div>
                <div
                  style={{
                    fontSize: '0.85rem',
                    color: '#334155',
                    fontWeight: 600,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    marginTop: '2px',
                  }}
                  title={ofiItem.finding}
                >
                  {ofiItem.finding}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsDetailModalOpen(true);
              }}
              className="btn btn-secondary btn-sm"
              style={{
                background: '#FFFFFF',
                color: '#6D28D9',
                borderColor: '#DDD6FE',
                fontWeight: 700,
                fontSize: '0.8rem',
                gap: '6px',
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                boxShadow: '0 2px 5px rgba(109, 40, 217, 0.08)',
                flexShrink: 0,
                cursor: 'pointer',
              }}
            >
              <Eye size={15} color="#7C3AED" />
              <span>ดูรายละเอียด Finding / Evidence / Impact</span>
            </button>
          </div>

          {/* Assigned Persons & Round Status Selector */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}>
              <User size={16} color="#6D28D9" />
              <strong style={{ color: '#334155' }}>ผู้รายงานผล:</strong>
              {Array.isArray(ofiItem.assignedPersons) && ofiItem.assignedPersons.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                  {ofiItem.assignedPersons.map((p, idx) => (
                    <span
                      key={idx}
                      style={{
                        padding: '2px 8px',
                        background: '#EDE9FE',
                        color: '#6D28D9',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                      }}
                    >
                      {p.name}
                    </span>
                  ))}
                </div>
              ) : (
                <span style={{ color: '#94A3B8', fontSize: '0.8rem' }}>ยังไม่ได้ระบุผู้รับผิดชอบ (Admin เท่านั้น)</span>
              )}
            </div>

            {/* Reporting Status Indicator for Active Round */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}>
                สถานะ ({activeTabObj.label}):
              </span>
              {currentRoundMeta.actionReport && currentRoundMeta.actionReport.replace(/<[^>]*>/g, '').trim() ? (
                <span
                  style={{
                    padding: '4px 12px',
                    borderRadius: '999px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    background: '#ECFDF5',
                    color: '#059669',
                    border: '1px solid #A7F3D0',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <CheckCircle2 size={13} color="#059669" />
                  บันทึกรายงานผลแล้ว
                </span>
              ) : (
                <span
                  style={{
                    padding: '4px 12px',
                    borderRadius: '999px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    background: '#FEF3C7',
                    color: '#D97706',
                    border: '1px solid #FDE68A',
                  }}
                >
                  🟡 กำลังกรอกรายงานผล
                </span>
              )}
            </div>
          </div>

          {!canEdit && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                background: '#FEF3C7',
                color: '#92400E',
                fontSize: '0.85rem',
                fontWeight: 600,
              }}
            >
              <AlertCircle size={18} />
              <span>โหมดอ่านอย่างเดียว (สงวนสิทธิ์การรายงานผลเฉพาะ Admin และผู้รับผิดชอบที่ระบุเท่านั้น)</span>
            </div>
          )}

          {/* Action Report WYSIWYG Editor Container */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
              <label style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Layers size={16} color="#6D28D9" />
                <span>รายละเอียดรายงานผลการดำเนินงาน {activeTabObj.shortLabel}</span>
              </label>

              {/* Quick action: Copy from previous round */}
              {canEdit && activeRound !== 'round1' && (
                <button
                  type="button"
                  onClick={() => {
                    const sourceKey = activeRound === 'summary'
                      ? (roundsData.round3?.actionReport ? 'round3' : roundsData.round2?.actionReport ? 'round2' : 'round1')
                      : activeRound === 'round3'
                        ? 'round2'
                        : 'round1';
                    handleCopyFromPreviousRound(sourceKey);
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E1',
                    background: '#F1F5F9',
                    fontSize: '0.75rem',
                    color: '#475569',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                  title="คัดลอกข้อความรายงานจากรอบก่อนหน้าเพื่อนำมาปรับปรุงต่อ"
                >
                  <Copy size={12} />
                  <span>
                    คัดลอกจาก{' '}
                    {activeRound === 'summary'
                      ? (roundsData.round3?.actionReport ? 'รอบที่ 3' : roundsData.round2?.actionReport ? 'รอบที่ 2' : 'รอบที่ 1')
                      : activeRound === 'round3'
                        ? 'รอบที่ 2'
                        : 'รอบที่ 1'}
                  </span>
                </button>
              )}
            </div>

            {/* Rich Text Toolbar */}
            {canEdit && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '4px',
                  background: '#F8FAFC',
                  padding: '6px 8px',
                  borderRadius: '8px 8px 0 0',
                  border: '1px solid #CBD5E1',
                  borderBottom: 'none',
                }}
              >
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleFormat('bold')}
                  className="btn btn-ghost btn-icon"
                  style={{ padding: '4px', height: '28px', width: '28px' }}
                  title="หนา (Bold)"
                >
                  <Bold size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleFormat('italic')}
                  className="btn btn-ghost btn-icon"
                  style={{ padding: '4px', height: '28px', width: '28px' }}
                  title="เอียง (Italic)"
                >
                  <Italic size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleFormat('underline')}
                  className="btn btn-ghost btn-icon"
                  style={{ padding: '4px', height: '28px', width: '28px' }}
                  title="ขีดเส้นใต้ (Underline)"
                >
                  <Underline size={15} />
                </button>

                <div style={{ width: '1px', height: '18px', background: '#CBD5E1', margin: '0 4px' }} />

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleFormat('insertUnorderedList')}
                  className="btn btn-ghost btn-icon"
                  style={{ padding: '4px', height: '28px', width: '28px' }}
                  title="รายการหัวข้อย่อย (Bullet List)"
                >
                  <List size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleFormat('insertOrderedList')}
                  className="btn btn-ghost btn-icon"
                  style={{ padding: '4px', height: '28px', width: '28px' }}
                  title="รายการลำดับตัวเลข (Numbered List)"
                >
                  <ListOrdered size={15} />
                </button>

                <div style={{ width: '1px', height: '18px', background: '#CBD5E1', margin: '0 4px' }} />

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleFormat('formatBlock', '<h3>')}
                  className="btn btn-ghost btn-icon"
                  style={{ padding: '4px', height: '28px', width: '28px', fontWeight: 800, fontSize: '0.8rem' }}
                  title="หัวข้อขนาดใหญ่ (Heading)"
                >
                  H
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleOpenLinkModal}
                  className="btn btn-ghost btn-icon"
                  style={{ padding: '4px', height: '28px', width: '28px' }}
                  title="แนบ / แทรก URL ลิงก์ (Attach Link)"
                >
                  <LinkIcon size={15} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleFormat('removeFormat')}
                  className="btn btn-ghost btn-icon"
                  style={{ padding: '4px', height: '28px', width: '28px' }}
                  title="ล้างการจัดรูปแบบ (Clear Formatting)"
                >
                  <RotateCcw size={14} />
                </button>
              </div>
            )}

            {/* Editable Content Area */}
            <div
              ref={editorRef}
              className="tqa-rich-content"
              contentEditable={canEdit}
              suppressContentEditableWarning
              onInput={(e) => setHtmlContent(e.currentTarget.innerHTML)}
              style={{
                minHeight: '220px',
                maxHeight: '340px',
                overflowY: 'auto',
                padding: '1rem',
                border: '1px solid #CBD5E1',
                borderRadius: canEdit ? '0 0 8px 8px' : '8px',
                background: canEdit ? '#FFFFFF' : '#F8FAFC',
                fontSize: '0.9rem',
                lineHeight: 1.6,
                color: '#0F172A',
                outline: 'none',
              }}
              placeholder={
                activeTabObj.isSummary
                  ? 'สรุปภาพรวมกระบวนการ สิ่งใหม่ หรือแนวทางที่ได้ทำการปรับปรุงพัฒนา (เช่น กระบวนการทำงานที่ปรับปรุง, เครื่องมือ/ระบบที่พัฒนาขึ้น, แนวปฏิบัติที่ดี, และผลสัมฤทธิ์ที่เกิดขึ้นอย่างเป็นรูปธรรม)...'
                  : `พิมพ์รายละเอียดผลการดำเนินงานสำหรับ ${activeTabObj.label} (เช่น กิจกรรมที่ได้ดำเนินการ, ผลลัพธ์เชิงปริมาณ/คุณภาพ, หลักฐานอ้างอิง, อุปสรรคและแผนการขั้นถัดไป)...`
              }
            />

            {/* Reporting Meta / Timestamp for current round */}
            {currentRoundMeta.reportedBy && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: '#64748B', marginTop: '4px' }}>
                <Clock size={13} />
                <span>
                  บันทึกล่าสุด {activeTabObj.label} โดย <strong>{currentRoundMeta.reportedBy}</strong> เมื่อ{' '}
                  {formatDateDDMMYYYYBE(currentRoundMeta.reportedAt || currentRoundMeta.lastReportedAt)}
                </span>
              </div>
            )}
          </div>

          {/* Feedback Messages */}
          {errorMsg && (
            <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#FEE2E2', color: '#DC2626', fontSize: '0.85rem', fontWeight: 600 }}>
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div style={{ padding: '0.75rem', borderRadius: '8px', background: '#ECFDF5', color: '#059669', fontSize: '0.85rem', fontWeight: 600 }}>
              {successMsg}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '1rem 1.5rem',
            background: '#F8FAFC',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
            กำลังรายงาน: <strong style={{ color: '#6D28D9' }}>{activeTabObj.label}</strong>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary"
              disabled={isSaving}
            >
              ปิดหน้าต่าง
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={handleSave}
                className="btn btn-primary"
                disabled={isSaving}
                style={{
                  background: 'linear-gradient(135deg, #6D28D9 0%, #7C3AED 100%)',
                  borderColor: '#6D28D9',
                  gap: '6px',
                  fontWeight: 700,
                  minWidth: '170px',
                }}
              >
                {isSaving ? (
                  <>
                    <Clock size={16} className="animate-spin" />
                    <span>กำลังบันทึก...</span>
                  </>
                ) : (
                  <>
                    <Save size={16} />
                    <span>{activeTabObj.isSummary ? 'บันทึกสรุปการปรับปรุง' : `บันทึกผล ${activeTabObj.label}`}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sub-Modal: Finding, Evidence & Potential Impact Detail View */}
      {isDetailModalOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            zIndex: 10005,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => setIsDetailModalOpen(false)}
        >
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '1.25rem',
              maxWidth: '680px',
              width: '100%',
              maxHeight: '85vh',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              border: '1px solid #E2E8F0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '1.15rem 1.35rem',
                background: 'linear-gradient(135deg, #1E293B 0%, #334155 100%)',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '8px',
                    background: 'rgba(139, 92, 246, 0.25)',
                    color: '#C4B5FD',
                    border: '1px solid rgba(139, 92, 246, 0.4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <FileText size={18} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span
                      style={{
                        background: '#8B5CF6',
                        color: '#FFFFFF',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                      }}
                    >
                      {ofiItem.itemRef || 'TQA OFI'}
                    </span>
                    <span style={{ fontSize: '0.8rem', color: '#CBD5E1' }}>
                      {ofiItem.category}
                    </span>
                  </div>
                  <h4 style={{ margin: '2px 0 0', fontSize: '1rem', fontWeight: 800, color: '#FFFFFF' }}>
                    รายละเอียดข้อค้นพบ หลักฐาน และผลกระทบ
                  </h4>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="btn btn-ghost btn-icon"
                style={{ color: '#94A3B8' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div
              style={{
                padding: '1.25rem 1.35rem',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem',
                maxHeight: 'calc(85vh - 120px)',
              }}
            >
              {/* Finding Section */}
              <div
                style={{
                  background: '#F8FAFC',
                  borderRadius: '10px',
                  padding: '1rem',
                  border: '1px solid #E2E8F0',
                  borderLeft: '4px solid #8B5CF6',
                }}
              >
                <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#6D28D9', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>📌 ข้อค้นพบ (Finding)</span>
                  {ofiItem.keyTheme && (
                    <span style={{ fontSize: '0.72rem', color: '#64748B', background: '#F1F5F9', padding: '1px 6px', borderRadius: '4px', fontWeight: 600 }}>
                      {ofiItem.keyTheme}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.9rem', color: '#0F172A', fontWeight: 600, lineHeight: 1.6 }}>
                  {ofiItem.finding}
                </div>
              </div>

              {/* Evidence Section */}
              {ofiItem.evidence && (
                <div
                  style={{
                    background: '#F0F9FF',
                    borderRadius: '10px',
                    padding: '1rem',
                    border: '1px solid #BAE6FD',
                    borderLeft: '4px solid #0284C7',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.8rem',
                      fontWeight: 800,
                      color: '#0369A1',
                      marginBottom: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <Search size={14} color="#0284C7" />
                    <span>🔍 หลักฐานเชิงประจักษ์ (Evidence)</span>
                    {parseBulletItems(ofiItem.evidence).length > 1 && (
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0284C7', background: '#E0F2FE', padding: '1px 6px', borderRadius: '10px' }}>
                        {parseBulletItems(ofiItem.evidence).length} รายการ
                      </span>
                    )}
                  </div>
                  <TqaBulletList
                    text={ofiItem.evidence}
                    bulletColor="#0284C7"
                    bulletBg="#E0F2FE"
                    textColor="#1E293B"
                    fontSize="0.85rem"
                  />
                </div>
              )}

              {/* Potential Impact Section */}
              {ofiItem.potentialImpact && (
                <div
                  style={{
                    background: '#F0FDF4',
                    borderRadius: '10px',
                    padding: '1rem',
                    border: '1px solid #BBF7D0',
                    borderLeft: '4px solid #059669',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.8rem',
                      fontWeight: 800,
                      color: '#065F46',
                      marginBottom: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span>💡 ผลกระทบและคุณค่าเชิงกลยุทธ์ (Potential Impact)</span>
                    {parseBulletItems(ofiItem.potentialImpact).length > 1 && (
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#065F46', background: '#DCFCE7', padding: '1px 6px', borderRadius: '10px' }}>
                        {parseBulletItems(ofiItem.potentialImpact).length} รายการ
                      </span>
                    )}
                  </div>
                  <TqaBulletList
                    text={ofiItem.potentialImpact}
                    bulletColor="#059669"
                    bulletBg="#DCFCE7"
                    textColor="#1E293B"
                    fontSize="0.85rem"
                  />
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: '0.75rem 1.25rem',
                background: '#F8FAFC',
                borderTop: '1px solid #E2E8F0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
              }}
            >
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.85rem', padding: '0.45rem 1rem' }}
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Attach Link Modal (Suited to TQA / Enterprise Theme) */}
      {isLinkModalOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(6px)',
            zIndex: 10002,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '1.25rem',
              maxWidth: '540px',
              width: '100%',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.35)',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              border: '1px solid #E2E8F0',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '1.25rem 1.5rem',
                background: 'linear-gradient(135deg, #1E293B 0%, #334155 100%)',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: '#EDE9FE',
                    color: '#6D28D9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 6px rgba(109, 40, 217, 0.2)',
                    flexShrink: 0,
                  }}
                >
                  <Link2 size={19} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#FFFFFF' }}>
                    แนบลิงก์เอกสาร / แหล่งอ้างอิง
                  </h4>
                  <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#94A3B8' }}>
                    แทรกลิงก์เว็บไซต์ เอกสาร Google Drive หรือระบบบริการในรายงานผล
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseLinkModal}
                className="btn btn-ghost btn-icon"
                style={{ color: '#94A3B8' }}
                title="ปิดหน้าต่าง"
              >
                <X size={18} />
              </button>
            </div>

            {/* Form Body */}
            <form
              onSubmit={handleConfirmInsertLink}
              style={{ display: 'flex', flexDirection: 'column', flex: 1 }}
            >
              <div
                style={{
                  padding: '1.5rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1.25rem',
                }}
              >
                {/* Field 1: Display Text */}
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      color: '#334155',
                      marginBottom: '6px',
                    }}
                  >
                    ข้อความที่จะแสดง (Display Text)
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="เช่น รายงานผลฉบับเต็ม, สไลด์สรุป, โฟลเดอร์หลักฐาน..."
                    value={linkModalText}
                    onChange={(e) => {
                      setLinkModalText(e.target.value);
                      if (linkModalSuccess) setLinkModalSuccess('');
                    }}
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #CBD5E1',
                      fontSize: '0.875rem',
                      color: '#0F172A',
                      outline: 'none',
                    }}
                  />
                  <span style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '4px', display: 'block' }}>
                    * หากเว้นว่างไว้ ระบบจะใช้ที่อยู่ URL เป็นข้อความแสดงผลโดยอัตโนมัติ
                  </span>
                </div>

                {/* Field 2: Target URL */}
                <div>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      color: '#334155',
                      marginBottom: '6px',
                    }}
                  >
                    <span>
                      URL ลิงก์ปลายทาง (Target URL) <strong style={{ color: '#DC2626' }}>*</strong>
                    </span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="https://drive.google.com/... หรือ https://..."
                      value={linkModalUrl}
                      onChange={(e) => {
                        setLinkModalUrl(e.target.value);
                        if (linkModalError) setLinkModalError('');
                        if (linkModalSuccess) setLinkModalSuccess('');
                      }}
                      autoFocus
                      style={{
                        width: '100%',
                        padding: '0.65rem 0.85rem 0.65rem 2.4rem',
                        borderRadius: '8px',
                        border: linkModalError ? '1px solid #DC2626' : '1px solid #CBD5E1',
                        fontSize: '0.875rem',
                        color: '#0F172A',
                        outline: 'none',
                      }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        left: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: '#94A3B8',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      <ExternalLink size={16} />
                    </div>
                  </div>

                  {/* Quick Chips for convenience */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      flexWrap: 'wrap',
                      marginTop: '8px',
                    }}
                  >
                    <span style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600 }}>ตัวช่วยเติม:</span>
                    {['https://drive.google.com/', 'https://docs.google.com/', 'https://cit.kmutnb.ac.th/'].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => {
                          if (!linkModalUrl || linkModalUrl === 'https://') {
                            setLinkModalUrl(chip);
                          } else if (!linkModalUrl.startsWith('http')) {
                            setLinkModalUrl(`${chip}${linkModalUrl}`);
                          }
                          if (linkModalError) setLinkModalError('');
                          if (linkModalSuccess) setLinkModalSuccess('');
                        }}
                        style={{
                          background: '#F1F5F9',
                          border: '1px solid #E2E8F0',
                          borderRadius: '6px',
                          padding: '2px 8px',
                          fontSize: '0.72rem',
                          color: '#475569',
                          cursor: 'pointer',
                          fontWeight: 500,
                        }}
                      >
                        +{chip.replace('https://', '')}
                      </button>
                    ))}
                  </div>

                  {linkModalError && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        fontSize: '0.78rem',
                        color: '#DC2626',
                        marginTop: '6px',
                        fontWeight: 600,
                      }}
                    >
                      <AlertCircle size={14} />
                      <span>{linkModalError}</span>
                    </div>
                  )}
                </div>

                {/* Success Feedback (When link is inserted, modal stays open) */}
                {linkModalSuccess && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      background: '#ECFDF5',
                      border: '1px solid #A7F3D0',
                      color: '#059669',
                      fontSize: '0.825rem',
                      fontWeight: 600,
                    }}
                  >
                    <CheckCircle2 size={16} color="#059669" style={{ flexShrink: 0 }} />
                    <span>{linkModalSuccess}</span>
                  </div>
                )}

                {/* Live Preview */}
                {(linkModalUrl || linkModalText) && (
                  <div
                    style={{
                      background: '#F8FAFC',
                      border: '1px dashed #CBD5E1',
                      borderRadius: '8px',
                      padding: '0.75rem 1rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <span style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>
                      ตัวอย่างการแสดงผลในรายงานผล:
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}>
                      <span
                        style={{
                          color: '#2563EB',
                          textDecoration: 'underline',
                          fontWeight: 500,
                          wordBreak: 'break-all',
                        }}
                      >
                        {linkModalText.trim() || linkModalUrl.trim() || 'https://...'}
                      </span>
                      <ExternalLink size={12} color="#2563EB" style={{ flexShrink: 0 }} />
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div
                style={{
                  padding: '1rem 1.5rem',
                  background: '#F8FAFC',
                  borderTop: '1px solid #E2E8F0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '10px',
                }}
              >
                <button
                  type="button"
                  onClick={handleCloseLinkModal}
                  className="btn btn-secondary"
                  style={{ fontSize: '0.85rem', padding: '0.5rem 1rem' }}
                >
                  {insertedCount > 0 ? 'ปิดหน้าต่าง' : 'ยกเลิก / ปิด'}
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{
                    fontSize: '0.85rem',
                    padding: '0.5rem 1.25rem',
                    gap: '6px',
                    background: 'linear-gradient(135deg, #6D28D9 0%, #7C3AED 100%)',
                    borderColor: '#6D28D9',
                    boxShadow: '0 2px 6px rgba(109, 40, 217, 0.25)',
                  }}
                >
                  <Link2 size={16} />
                  <span>แทรกลิงก์</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
