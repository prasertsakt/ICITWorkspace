'use client';

import React, { useState, useEffect } from 'react';
import { X, Lock, Unlock, CheckCircle2, XCircle, Clock, Send, AlertCircle } from 'lucide-react';
import { formatDateDDMMYYYYBE } from '@/lib/dateUtils';

export default function EditUnlockModal({
  isOpen,
  onClose,
  mode = 'request', // 'request' | 'review'
  itemTitle = '',
  itemSubtitle = '',
  existingRequest = null,
  onSubmitRequest,
  onApprove,
  onReject,
}) {
  const [reason, setReason] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setReviewNote('');
      setErrorMsg('');
      setIsSubmitting(false);
    }
  }, [isOpen, mode, itemTitle]);

  if (!isOpen) return null;

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErrorMsg('กรุณาระบุเหตุผลในการขอเปิดการแก้ไข');
      return;
    }
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      await onSubmitRequest(reason.trim());
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการส่งคำขอ');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReviewAction = async (approved) => {
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      if (approved) {
        await onApprove(reviewNote.trim());
      } else {
        await onReject(reviewNote.trim());
      }
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการดำเนินการ');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isReview = mode === 'review';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(4px)',
        zIndex: 10500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: '1rem',
          width: '100%',
          maxWidth: '540px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid #E2E8F0',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.1rem 1.5rem',
            background: isReview
              ? 'linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%)'
              : 'linear-gradient(135deg, #B45309 0%, #D97706 100%)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'rgba(255,255,255,0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isReview ? <Unlock size={18} /> : <Lock size={18} />}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#FFFFFF' }}>
                {isReview ? 'พิจารณาคำขอเปิดการแก้ไขรายการ' : 'ร้องขอเปิดการแก้ไขรายการ'}
              </h3>
              <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.88)' }}>
                {isReview
                  ? 'สำหรับ Admin และ DCC พิจารณาอนุมัติ/ปฏิเสธ'
                  : 'ระบบปิดการแก้ไขประจำปีงบประมาณ กรุณาระบุเหตุผลเพื่อขอเปิด'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.18)',
              border: 'none',
              color: '#FFFFFF',
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '1.25rem 1.5rem' }}>
          {/* Target Item Summary */}
          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '10px',
              padding: '0.75rem 1rem',
              marginBottom: '1rem',
            }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', marginBottom: '2px' }}>
              รายการที่เกี่ยวข้อง
            </div>
            <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A', lineHeight: 1.4 }}>
              {itemTitle || '-'}
            </div>
            {itemSubtitle && (
              <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '3px' }}>
                {itemSubtitle}
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              style={{
                background: '#FEE2E2',
                border: '1px solid #FCA5A5',
                color: '#B91C1C',
                padding: '0.6rem 0.85rem',
                borderRadius: '8px',
                fontSize: '0.825rem',
                fontWeight: 600,
                marginBottom: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <AlertCircle size={15} />
              <span>{errorMsg}</span>
            </div>
          )}

          {isReview ? (
            <div>
              <div
                style={{
                  background: '#EFF6FF',
                  border: '1px solid #BFDBFE',
                  borderRadius: '10px',
                  padding: '0.85rem 1rem',
                  marginBottom: '1rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', flexWrap: 'wrap', gap: '4px' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1E40AF' }}>
                    ผู้ร้องขอ: {existingRequest?.requestedBy?.name || '-'}
                  </span>
                  {existingRequest?.requestedAt && (
                    <span style={{ fontSize: '0.75rem', color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Clock size={12} />
                      {formatDateDDMMYYYYBE(existingRequest.requestedAt)}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '3px' }}>
                  เหตุผลที่ระบุ:
                </div>
                <div
                  style={{
                    fontSize: '0.875rem',
                    color: '#0F172A',
                    background: '#FFFFFF',
                    padding: '0.6rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #DBEAFE',
                    whiteSpace: 'pre-line',
                    lineHeight: 1.5,
                  }}
                >
                  {existingRequest?.reason || '-'}
                </div>
              </div>

              <div style={{ marginBottom: '1.15rem' }}>
                <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  หมายเหตุการพิจารณา (ไม่บังคับ)
                </label>
                <textarea
                  rows={2}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="ระบุหมายเหตุถึงผู้ร้องขอ (ถ้ามี)..."
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.875rem',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  style={{
                    padding: '0.55rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    background: '#FFFFFF',
                    color: '#475569',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  ปิด
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewAction(false)}
                  disabled={isSubmitting}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '0.55rem 1.1rem',
                    borderRadius: '8px',
                    border: '1px solid #FCA5A5',
                    background: '#FEE2E2',
                    color: '#DC2626',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
                  }}
                >
                  <XCircle size={15} />
                  <span>ปฏิเสธคำขอ</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewAction(true)}
                  disabled={isSubmitting}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '0.55rem 1.25rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #059669 0%, #10B981 100%)',
                    color: '#FFFFFF',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
                    boxShadow: '0 2px 6px rgba(5, 150, 105, 0.3)',
                  }}
                >
                  <CheckCircle2 size={15} />
                  <span>{isSubmitting ? 'กำลังดำเนินการ...' : 'อนุมัติเปิดการแก้ไข'}</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRequestSubmit}>
              {existingRequest?.status === 'REJECTED' && (
                <div
                  style={{
                    background: '#FEF2F2',
                    border: '1px solid #FECACA',
                    borderRadius: '8px',
                    padding: '0.65rem 0.85rem',
                    marginBottom: '0.9rem',
                    fontSize: '0.8rem',
                    color: '#991B1B',
                  }}
                >
                  <strong>คำขอก่อนหน้าถูกปฏิเสธ:</strong>{' '}
                  {existingRequest.reviewNote || 'ไม่ได้ระบุหมายเหตุ'} (โดย {existingRequest.reviewedBy?.name || 'Admin/DCC'})
                </div>
              )}

              <div style={{ marginBottom: '1.15rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                  เหตุผลในการขอเปิดการแก้ไข <span style={{ color: '#EF4444' }}>*</span>
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="กรุณาระบุเหตุผลและความจำเป็นในการแก้ไขรายการนี้..."
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.75rem',
                    borderRadius: '8px',
                    border: '1.5px solid #CBD5E1',
                    fontSize: '0.9rem',
                    fontFamily: 'inherit',
                  }}
                  required
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  style={{
                    padding: '0.55rem 1.1rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    background: '#FFFFFF',
                    color: '#475569',
                    fontSize: '0.85rem',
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
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '0.55rem 1.25rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #D97706 0%, #F59E0B 100%)',
                    color: '#FFFFFF',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
                    boxShadow: '0 2px 6px rgba(217, 119, 6, 0.3)',
                  }}
                >
                  <Send size={15} />
                  <span>{isSubmitting ? 'กำลังส่งคำขอ...' : 'ส่งคำขอเปิดการแก้ไข'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
