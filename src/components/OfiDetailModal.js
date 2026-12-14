'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Save,
  Eye,
  Edit3,
  FileText,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Link2,
  Minus,
  RotateCcw,
  Heading2,
  Heading3,
  AlertCircle,
  CheckCircle2,
  Lock,
  Plus,
  Trash2,
  Download,
} from 'lucide-react';
import { resolveOfiFoundEvidences, getLinkedAuditFoundEvidences } from '@/lib/ofiHubService';

/**
 * OFI Detail Modal with WYSIWYG editor
 * - ผู้รับผิดชอบ (Assignees), DCC, MR can edit
 * - Other users see read-only view
 * 
 * Uses the same contentEditable + execCommand WYSIWYG pattern as AdminManualEmailModal
 */
export default function OfiDetailModal({
  isOpen,
  onClose,
  ofiItem,
  onSave,
  editPermission = 'VIEW', // 'FULL' | 'MR' | 'ASSIGNEE' | 'VIEW'
  iaAudits = [],
}) {
  const editorRef = useRef(null);
  const [contentHtml, setContentHtml] = useState('');
  const [foundEvidences, setFoundEvidences] = useState(['']);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('edit'); // 'edit' | 'preview'
  const [saved, setSaved] = useState(false);

  const canEdit = editPermission === 'FULL' || editPermission === 'MR' || editPermission === 'ASSIGNEE';
  const linkedAuditEvidences = getLinkedAuditFoundEvidences(ofiItem, iaAudits);

  useEffect(() => {
    if (isOpen && ofiItem) {
      const html = ofiItem.detailsHtml || '';
      setContentHtml(html);
      const resolvedEv = resolveOfiFoundEvidences(ofiItem, iaAudits);
      setFoundEvidences(resolvedEv.length > 0 ? resolvedEv : ['']);
      setSaved(false);
      setActiveTab(canEdit ? 'edit' : 'preview');
      // Defer setting innerHTML until after render
      setTimeout(() => {
        if (editorRef.current) {
          editorRef.current.innerHTML = html;
        }
      }, 50);
    }
  }, [isOpen, ofiItem]);

  // Keep editor synced when switching tabs
  useEffect(() => {
    if (activeTab === 'edit' && editorRef.current && canEdit) {
      if (editorRef.current.innerHTML !== contentHtml) {
        editorRef.current.innerHTML = contentHtml;
      }
    }
  }, [activeTab]);

  if (!isOpen || !ofiItem) return null;

  const executeCommand = (command, value = null) => {
    if (editorRef.current) {
      editorRef.current.focus();
      document.execCommand(command, false, value);
      setContentHtml(editorRef.current.innerHTML);
    }
  };

  const handleEditorInput = () => {
    if (editorRef.current) {
      setContentHtml(editorRef.current.innerHTML);
    }
  };

  const handleAddLink = () => {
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

    let defaultUrl = 'https://';
    if (selectedText.startsWith('http://') || selectedText.startsWith('https://')) {
      defaultUrl = selectedText;
    } else if (selectedText.includes('.') && !selectedText.includes(' ') && selectedText.length > 3) {
      defaultUrl = `https://${selectedText}`;
    }

    const inputUrl = window.prompt('ระบุ URL ลิงก์ที่ต้องการแทรก (เช่น https://...):', defaultUrl);
    if (!inputUrl || !inputUrl.trim() || inputUrl.trim() === 'https://' || inputUrl.trim() === 'http://') {
      return;
    }

    let finalUrl = inputUrl.trim();
    if (!/^https?:\/\//i.test(finalUrl)) {
      finalUrl = `https://${finalUrl}`;
    }

    if (editorRef.current) {
      editorRef.current.focus();
    }

    if (savedRange && selection) {
      selection.removeAllRanges();
      selection.addRange(savedRange);
    }

    if (savedRange && !savedRange.collapsed && selectedText.length > 0) {
      executeCommand('createLink', finalUrl);
    } else {
      const linkText = selectedText || finalUrl;
      const linkHtml = `<a href="${finalUrl}" target="_blank" rel="noopener noreferrer" style="color: #7C3AED; text-decoration: underline; font-weight: 500; word-break: break-all;">${linkText}</a>&nbsp;`;
      executeCommand('insertHTML', linkHtml);
    }

    if (editorRef.current) {
      const anchors = editorRef.current.querySelectorAll('a');
      anchors.forEach((a) => {
        let href = a.getAttribute('href') || '';
        if (href && !/^https?:\/\//i.test(href) && !href.startsWith('mailto:') && !href.startsWith('#')) {
          a.setAttribute('href', `https://${href}`);
        }
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
        a.style.color = '#7C3AED';
        a.style.textDecoration = 'underline';
        a.style.fontWeight = '500';
      });
      setContentHtml(editorRef.current.innerHTML);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const cleanedEvidences = foundEvidences.map((ev) => String(ev || '').trim()).filter(Boolean);
      await onSave({
        ...ofiItem,
        detailsHtml: contentHtml,
        sourceFoundEvidences: cleanedEvidences,
        foundEvidences: cleanedEvidences,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      console.error('Save OFI detail error:', err);
    } finally {
      setIsSaving(false);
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
          maxWidth: '820px',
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
            background: 'linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: 0 }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <FileText size={22} color="#FFFFFF" />
            </div>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                รายละเอียด OFI
              </h2>
              <p style={{ fontSize: '0.8rem', color: '#EDE9FE', margin: '2px 0 0 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {ofiItem.sourceAuditTopic || 'ไม่ระบุหัวข้อ'}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {!canEdit && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background: 'rgba(255, 255, 255, 0.15)',
                  fontSize: '0.725rem',
                  fontWeight: 600,
                }}
              >
                <Lock size={12} />
                <span>อ่านอย่างเดียว</span>
              </span>
            )}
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
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Source Info Card */}
        <div style={{ padding: '1rem 1.75rem 0' }}>
          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '10px',
              padding: '0.85rem 1rem',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '0.65rem',
              fontSize: '0.825rem',
            }}
          >
            <div>
              <span style={{ color: '#64748B', fontWeight: 600 }}>หัวข้อที่ตรวจ: </span>
              <span style={{ color: '#0F172A', fontWeight: 700 }}>{ofiItem.sourceAuditTopic || '-'}</span>
            </div>
            <div>
              <span style={{ color: '#64748B', fontWeight: 600 }}>มาตรฐาน / ข้อกำหนด: </span>
              <span style={{ color: '#0F172A' }}>
                {ofiItem.sourceStandard ? `${ofiItem.sourceStandard} ` : ''}
                {ofiItem.sourceClauses ? `(ข้อ ${ofiItem.sourceClauses})` : ''}
                {ofiItem.sourceItem || ofiItem.item ? ` • Item: ${ofiItem.sourceItem || ofiItem.item}` : ''}
              </span>
            </div>
            {(ofiItem.sourceExpectedEvidence || ofiItem.expectedEvidence) && (
              <div style={{ gridColumn: '1 / -1' }}>
                <span style={{ color: '#64748B', fontWeight: 600 }}>หลักฐานที่คาดหวัง: </span>
                <span style={{ color: '#334155' }}>
                  {ofiItem.sourceExpectedEvidence || ofiItem.expectedEvidence}
                </span>
              </div>
            )}
            <div style={{ gridColumn: '1 / -1' }}>
              <span style={{ color: '#64748B', fontWeight: 600 }}>สิ่งที่ตรวจพบ (Findings): </span>
              <span style={{ color: '#334155' }}>{ofiItem.sourceFindings || ofiItem.findings || '-'}</span>
            </div>
            {(() => {
              const nonEmptyList = foundEvidences.map((ev) => String(ev || '').trim()).filter(Boolean);
              if (!canEdit && nonEmptyList.length === 0) return null;
              return (
                <div style={{ gridColumn: '1 / -1', marginTop: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                    <span style={{ color: '#0F766E', fontWeight: 700, fontSize: '0.825rem' }}>
                      รายการหลักฐานที่ตรวจพบ (สอบทานเอกสาร/การสัมภาษณ์/การสังเกตการณ์):
                    </span>
                    {canEdit && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {linkedAuditEvidences.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setFoundEvidences((prev) => {
                                const existing = prev.map((e) => String(e || '').trim()).filter(Boolean);
                                const merged = [...existing];
                                linkedAuditEvidences.forEach((ev) => {
                                  if (!merged.includes(ev)) merged.push(ev);
                                });
                                return merged.length > 0 ? merged : [''];
                              });
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '3px 9px',
                              borderRadius: '6px',
                              border: '1px solid #99F6E4',
                              background: '#F0FDFA',
                              color: '#0F766E',
                              fontSize: '0.725rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            <Download size={12} />
                            <span>ดึงจาก Audit ({linkedAuditEvidences.length})</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setFoundEvidences((prev) => [...prev, ''])}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 9px',
                            borderRadius: '6px',
                            border: '1px solid #86EFAC',
                            background: '#F0FDF4',
                            color: '#15803D',
                            fontSize: '0.725rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          <Plus size={12} />
                          <span>เพิ่มรายการ</span>
                        </button>
                      </div>
                    )}
                  </div>
                  {canEdit ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {(Array.isArray(foundEvidences) && foundEvidences.length > 0 ? foundEvidences : ['']).map((evText, evIdx, evArr) => (
                        <div key={evIdx} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ color: '#0F766E', fontWeight: 900, fontSize: '1rem', lineHeight: 1, flexShrink: 0 }}>
                            •
                          </span>
                          <input
                            type="text"
                            value={evText}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFoundEvidences((prev) => {
                                const next = [...prev];
                                next[evIdx] = val;
                                return next;
                              });
                            }}
                            placeholder={`ระบุหลักฐานที่ ${evIdx + 1} (เช่น สอบทานเอกสาร..., สัมภาษณ์..., สังเกตการณ์...)`}
                            style={{
                              flex: 1,
                              padding: '0.4rem 0.65rem',
                              borderRadius: '6px',
                              border: '1px solid #CBD5E1',
                              fontSize: '0.8rem',
                              background: '#FFFFFF',
                              color: '#1E293B',
                            }}
                          />
                          {evArr.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setFoundEvidences((prev) => {
                                  const filtered = prev.filter((_, i) => i !== evIdx);
                                  return filtered.length > 0 ? filtered : [''];
                                });
                              }}
                              title="ลบรายการหลักฐานนี้"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '5px',
                                borderRadius: '6px',
                                border: '1px solid #FECACA',
                                background: '#FEF2F2',
                                color: '#DC2626',
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <ul style={{ margin: 0, paddingLeft: '1.25rem', listStyleType: 'disc', color: '#334155', lineHeight: 1.55 }}>
                      {nonEmptyList.map((ev, evIdx) => (
                        <li key={evIdx}>{ev}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })()}
            {(ofiItem.sourceRecommendation || ofiItem.recommendation) && (
              <div style={{ gridColumn: '1 / -1' }}>
                <span style={{ color: '#64748B', fontWeight: 600 }}>ข้อเสนอแนะ (Recommendation): </span>
                <span style={{ color: '#7C3AED', fontWeight: 500 }}>
                  {ofiItem.sourceRecommendation || ofiItem.recommendation}
                </span>
              </div>
            )}
            {ofiItem.assignees && ofiItem.assignees.length > 0 && (
              <div style={{ gridColumn: '1 / -1' }}>
                <span style={{ color: '#64748B', fontWeight: 600 }}>ผู้รับผิดชอบ: </span>
                <span style={{ color: '#334155' }}>
                  {ofiItem.assignees.map((a) => a.name).join(', ')}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Content Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.75rem 1.5rem' }}>
          {canEdit ? (
            <>
              {/* Tab Switcher */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('edit')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '0.35rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid',
                    borderColor: activeTab === 'edit' ? '#7C3AED' : '#CBD5E1',
                    background: activeTab === 'edit' ? '#F5F3FF' : '#FFFFFF',
                    color: activeTab === 'edit' ? '#7C3AED' : '#64748B',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Edit3 size={14} />
                  <span>แก้ไข</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '0.35rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid',
                    borderColor: activeTab === 'preview' ? '#7C3AED' : '#CBD5E1',
                    background: activeTab === 'preview' ? '#F5F3FF' : '#FFFFFF',
                    color: activeTab === 'preview' ? '#7C3AED' : '#64748B',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Eye size={14} />
                  <span>ดูตัวอย่าง</span>
                </button>
              </div>

              {activeTab === 'edit' ? (
                <div
                  style={{
                    border: '1px solid #CBD5E1',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    background: '#FFFFFF',
                  }}
                >
                  {/* WYSIWYG Toolbar */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      flexWrap: 'wrap',
                      padding: '0.4rem 0.6rem',
                      background: '#F8FAFC',
                      borderBottom: '1px solid #E2E8F0',
                    }}
                  >
                    {/* Heading Formats */}
                    <button type="button" onClick={() => executeCommand('formatBlock', '<h2>')} style={toolbarBtnStyle} title="หัวข้อขนาดใหญ่ (H2)">
                      <Heading2 size={15} />
                    </button>
                    <button type="button" onClick={() => executeCommand('formatBlock', '<h3>')} style={toolbarBtnStyle} title="หัวข้อขนาดย่อย (H3)">
                      <Heading3 size={15} />
                    </button>
                    <button type="button" onClick={() => executeCommand('formatBlock', '<p>')} style={{ ...toolbarBtnStyle, fontSize: '0.75rem', fontWeight: 600 }} title="ย่อหน้าปกติ">
                      Normal
                    </button>

                    <div style={separatorStyle} />

                    {/* Basic Formatting */}
                    <button type="button" onClick={() => executeCommand('bold')} style={toolbarBtnStyle} title="ตัวหนา (Bold)">
                      <Bold size={15} />
                    </button>
                    <button type="button" onClick={() => executeCommand('italic')} style={toolbarBtnStyle} title="ตัวเอียง (Italic)">
                      <Italic size={15} />
                    </button>
                    <button type="button" onClick={() => executeCommand('underline')} style={toolbarBtnStyle} title="ขีดเส้นใต้ (Underline)">
                      <Underline size={15} />
                    </button>
                    <button type="button" onClick={() => executeCommand('strikeThrough')} style={toolbarBtnStyle} title="ขีดฆ่า (Strikethrough)">
                      <Strikethrough size={15} />
                    </button>

                    <div style={separatorStyle} />

                    {/* Colors */}
                    <button type="button" onClick={() => executeCommand('foreColor', '#7C3AED')} style={{ ...toolbarBtnStyle, color: '#7C3AED', fontWeight: 700 }} title="สีม่วง (OFI Purple)">
                      A
                    </button>
                    <button type="button" onClick={() => executeCommand('foreColor', '#E11D48')} style={{ ...toolbarBtnStyle, color: '#E11D48', fontWeight: 700 }} title="สีแดง">
                      A
                    </button>
                    <button type="button" onClick={() => executeCommand('foreColor', '#059669')} style={{ ...toolbarBtnStyle, color: '#059669', fontWeight: 700 }} title="สีเขียว">
                      A
                    </button>
                    <button type="button" onClick={() => executeCommand('foreColor', '#334155')} style={{ ...toolbarBtnStyle, color: '#334155', fontWeight: 700 }} title="สีปกติ">
                      A
                    </button>

                    <div style={separatorStyle} />

                    {/* Alignment */}
                    <button type="button" onClick={() => executeCommand('justifyLeft')} style={toolbarBtnStyle} title="ชิดซ้าย">
                      <AlignLeft size={15} />
                    </button>
                    <button type="button" onClick={() => executeCommand('justifyCenter')} style={toolbarBtnStyle} title="กึ่งกลาง">
                      <AlignCenter size={15} />
                    </button>
                    <button type="button" onClick={() => executeCommand('justifyRight')} style={toolbarBtnStyle} title="ชิดขวา">
                      <AlignRight size={15} />
                    </button>

                    <div style={separatorStyle} />

                    {/* Lists */}
                    <button type="button" onClick={() => executeCommand('insertUnorderedList')} style={toolbarBtnStyle} title="Bullet List">
                      <List size={15} />
                    </button>
                    <button type="button" onClick={() => executeCommand('insertOrderedList')} style={toolbarBtnStyle} title="Numbered List">
                      <ListOrdered size={15} />
                    </button>

                    <div style={separatorStyle} />

                    {/* Utility */}
                    <button type="button" onClick={handleAddLink} style={toolbarBtnStyle} title="แทรกลิงก์ (Link)">
                      <Link2 size={15} />
                    </button>
                    <button type="button" onClick={() => executeCommand('insertHorizontalRule')} style={toolbarBtnStyle} title="เส้นคั่น">
                      <Minus size={15} />
                    </button>
                    <button type="button" onClick={() => executeCommand('removeFormat')} style={toolbarBtnStyle} title="ล้างการจัดรูปแบบ">
                      <RotateCcw size={14} />
                    </button>
                  </div>

                  {/* Content Editable Area */}
                  <div
                    ref={editorRef}
                    contentEditable
                    onInput={handleEditorInput}
                    style={{
                      minHeight: '250px',
                      maxHeight: '400px',
                      overflowY: 'auto',
                      padding: '1rem',
                      outline: 'none',
                      fontSize: '0.9rem',
                      lineHeight: 1.7,
                      color: '#334155',
                      fontFamily: 'inherit',
                    }}
                  />
                </div>
              ) : (
                // Preview Mode
                <div
                  style={{
                    border: '1px solid #E2E8F0',
                    borderRadius: '10px',
                    padding: '1.25rem',
                    minHeight: '250px',
                    fontSize: '0.9rem',
                    lineHeight: 1.7,
                    color: '#334155',
                    background: '#FAFAFA',
                  }}
                  dangerouslySetInnerHTML={{ __html: contentHtml || '<p style="color:#94A3B8;">ยังไม่มีเนื้อหา</p>' }}
                />
              )}
            </>
          ) : (
            // Read-only View
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginBottom: '0.75rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  color: '#64748B',
                }}
              >
                <Eye size={16} />
                <span>รายละเอียดเพิ่มเติม (อ่านอย่างเดียว)</span>
              </div>
              <div
                style={{
                  border: '1px solid #E2E8F0',
                  borderRadius: '10px',
                  padding: '1.25rem',
                  minHeight: '200px',
                  fontSize: '0.9rem',
                  lineHeight: 1.7,
                  color: '#334155',
                  background: '#FAFAFA',
                }}
                dangerouslySetInnerHTML={{ __html: contentHtml || '<p style="color:#94A3B8;">ยังไม่มีเนื้อหา</p>' }}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '0.85rem 1.75rem',
            borderTop: '1px solid #E2E8F0',
            background: '#F8FAFC',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '0.75rem',
          }}
        >
          {saved && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                color: '#059669',
                fontSize: '0.825rem',
                fontWeight: 600,
                marginRight: 'auto',
              }}
            >
              <CheckCircle2 size={16} />
              <span>บันทึกสำเร็จ</span>
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '0.6rem 1.25rem',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              background: '#FFFFFF',
              color: '#475569',
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            ปิด
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              style={{
                padding: '0.6rem 1.5rem',
                borderRadius: '8px',
                border: 'none',
                background: 'linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)',
                color: '#FFFFFF',
                fontSize: '0.875rem',
                fontWeight: 700,
                cursor: isSaving ? 'wait' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                boxShadow: '0 2px 4px rgba(124, 58, 237, 0.3)',
                opacity: isSaving ? 0.7 : 1,
              }}
            >
              <Save size={16} />
              <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึก'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Shared toolbar button style
const toolbarBtnStyle = {
  padding: '0.2rem 0.4rem',
  height: 'auto',
  background: 'transparent',
  border: '1px solid transparent',
  borderRadius: '4px',
  color: '#475569',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const separatorStyle = {
  width: '1px',
  height: '18px',
  background: '#E2E8F0',
  margin: '0 3px',
};
