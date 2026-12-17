'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import {
  subscribePersonnelList,
  subscribeDepartmentList,
  subscribeExecutiveList,
  saveExecutiveOrder,
} from '@/lib/storageService';
import { PREDEFINED_DEPARTMENTS, MAIN_6_DEPTS, PERSONNEL_STATUS, USER_ROLES } from '@/lib/constants';
import { INITIAL_DEPARTMENTS } from '@/lib/initialData';
import { formatThaiDisplayDate } from '@/lib/dateUtils';
import {
  Users,
  Building2,
  Award,
  Search,
  CheckCircle2,
  ShieldCheck,
  UserCheck,
  ChevronRight,
  ChevronLeft,
  Filter,
  Sparkles,
  ArrowUpRight,
  Mail,
  Calendar,
  Briefcase,
  Layers,
  ArrowLeft,
  ArrowUpDown,
  GripVertical,
  X,
  RotateCcw,
} from 'lucide-react';

const DEPT_ICONS = {
  'คณะผู้บริหาร': '🏛️',
  'สำนักงานผู้อำนวยการ': '🏢',
  'ฝ่ายวิศวกรรมระบบเครือข่าย': '🌐',
  'ฝ่ายบริการวิชาการและส่งเสริมการวิจัย': '🔬',
  'ฝ่ายพัฒนาระบบสารสนเทศ': '💻',
  'ฝ่ายเทคโนโลยีสารสนเทศ วิทยาเขตปราจีนบุรี': '🌲',
  'ฝ่ายเทคโนโลยีสารสนเทศ วิทยาเขตระยอง': '🌊',
};

export default function OrganizationPage() {
  const { currentUser, currentPersonnel, isAdmin } = useAuth();
  const [personnelList, setPersonnelList] = useState([]);
  const [departmentList, setDepartmentList] = useState([]);
  const [executiveList, setExecutiveList] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [selectedPersonnelDetail, setSelectedPersonnelDetail] = useState(null);

  // Executive Rearrange state (Admin only)
  const [isRearrangingExecs, setIsRearrangingExecs] = useState(false);
  const [draggedExecIndex, setDraggedExecIndex] = useState(null);
  const [dragOverExecIndex, setDragOverExecIndex] = useState(null);

  const moveExecutive = async (fromIndex, toIndex) => {
    if (toIndex < 0 || toIndex >= executiveList.length || fromIndex === toIndex) return;
    const next = [...executiveList];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setExecutiveList(next);
    await saveExecutiveOrder(next);
  };

  const handleExecDragStart = (e, index) => {
    setDraggedExecIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleExecDragOver = (e, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverExecIndex !== index) {
      setDragOverExecIndex(index);
    }
  };

  const handleExecDrop = async (e, dropIndex) => {
    e.preventDefault();
    if (draggedExecIndex === null || draggedExecIndex === dropIndex) {
      setDraggedExecIndex(null);
      setDragOverExecIndex(null);
      return;
    }
    await moveExecutive(draggedExecIndex, dropIndex);
    setDraggedExecIndex(null);
    setDragOverExecIndex(null);
  };

  const handleExecDragEnd = () => {
    setDraggedExecIndex(null);
    setDragOverExecIndex(null);
  };

  useEffect(() => {
    setLoading(true);
    const unsubPersonnel = subscribePersonnelList((list) => {
      setPersonnelList(list || []);
      setLoading(false);
    });

    const unsubDepts = subscribeDepartmentList((list) => {
      setDepartmentList(list || []);
    });

    const unsubExecs = subscribeExecutiveList((list) => {
      setExecutiveList(list || []);
    });

    return () => {
      unsubPersonnel();
      unsubDepts();
      unsubExecs();
    };
  }, []);

  // Filtered & sorted personnel (ordered by คณะผู้บริหาร -> ฝ่าย -> หัวหน้าฝ่าย -> ชื่อ)
  const activePersonnel = personnelList.filter((p) => p.status === PERSONNEL_STATUS.ACTIVE);
  const filteredPersonnel = personnelList
    .filter((p) => {
      const matchesSearch =
        searchTerm === '' ||
        p.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.position?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesDept = selectedDept === 'ALL' || p.department === selectedDept;
      return matchesSearch && matchesDept;
    })
    .sort((a, b) => {
      const getDeptRank = (deptName) => {
        const idx = PREDEFINED_DEPARTMENTS.indexOf(deptName);
        return idx === -1 ? PREDEFINED_DEPARTMENTS.length : idx;
      };

      const deptRankA = getDeptRank(a.department);
      const deptRankB = getDeptRank(b.department);
      if (deptRankA !== deptRankB) return deptRankA - deptRankB;

      // If both belong to unlisted departments, sort by department name
      if (deptRankA === PREDEFINED_DEPARTMENTS.length && (a.department || '') !== (b.department || '')) {
        return (a.department || '').localeCompare(b.department || '', 'th');
      }

      // Within คณะผู้บริหาร: follow executiveList order
      if (a.department === 'คณะผู้บริหาร') {
        const getExecRank = (person) => {
          const idx = executiveList.findIndex(
            (e) =>
              (e.personnelId && e.personnelId === person.id) ||
              (e.email && person.email && e.email.toLowerCase() === person.email.toLowerCase()) ||
              (e.name && person.name && e.name === person.name)
          );
          return idx === -1 ? executiveList.length : idx;
        };
        const execRankA = getExecRank(a);
        const execRankB = getExecRank(b);
        if (execRankA !== execRankB) return execRankA - execRankB;
      }

      // Within a department: Head of Department comes first
      const deptConfig =
        departmentList.find((d) => d.name === a.department) ||
        INITIAL_DEPARTMENTS.find((d) => d.name === a.department);
      if (deptConfig?.headPersonnelId) {
        const isHeadA =
          a.id === deptConfig.headPersonnelId ||
          (a.email && a.email === deptConfig.headPersonnelId);
        const isHeadB =
          b.id === deptConfig.headPersonnelId ||
          (b.email && b.email === deptConfig.headPersonnelId);
        if (isHeadA !== isHeadB) return isHeadA ? -1 : 1;
      }

      // Active status before inactive
      const activeA = a.status === PERSONNEL_STATUS.ACTIVE ? 0 : 1;
      const activeB = b.status === PERSONNEL_STATUS.ACTIVE ? 0 : 1;
      if (activeA !== activeB) return activeA - activeB;

      return (a.name || '').localeCompare(b.name || '', 'th');
    });

  return (
    <div className="main-container">
      {/* Back to Portal button */}
      <div style={{ marginBottom: '1rem' }}>
        <Link
          href="/"
          className="btn btn-ghost btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', paddingLeft: 0 }}
        >
          <ArrowLeft size={16} />
          <span>กลับสู่หน้าพอร์ทัลหลัก (Portal Home)</span>
        </Link>
      </div>

      {/* Hero Header */}
      <section
        className="card-glass"
        style={{
          background: 'linear-gradient(135deg, #1E293B 0%, #334155 100%)',
          borderRadius: 'var(--radius-xl)',
          padding: '2.25rem 2rem',
          marginBottom: '2rem',
          position: 'relative',
          overflow: 'hidden',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          boxShadow: '0 10px 30px -5px rgba(15, 23, 42, 0.3)',
          color: '#FFFFFF',
        }}
      >
        <div style={{ position: 'relative', zIndex: 1, maxWidth: '760px' }}>
          <div
            style={{
              marginBottom: '0.75rem',
              background: 'rgba(249, 115, 22, 0.22)',
              color: '#FED7AA',
              border: '1px solid rgba(249, 115, 22, 0.4)',
              borderRadius: '999px',
              fontSize: '0.725rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              backdropFilter: 'blur(6px)',
            }}
          >
            <Building2 size={14} style={{ color: '#FB923C' }} />
            <span>โครงสร้างองค์กรและทำเนียบบุคลากร</span>
          </div>

          <h2
            style={{
              fontSize: 'clamp(1.5rem, 3.5vw, 2.25rem)',
              fontWeight: 800,
              letterSpacing: '-0.02em',
              color: '#FFFFFF',
              lineHeight: 1.25,
              marginBottom: '0.75rem',
            }}
          >
            โครงสร้างฝ่ายงานและ
            <span
              style={{
                background: 'linear-gradient(135deg, #FB923C 0%, #F97316 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                marginLeft: '8px',
              }}
            >
              ทำเนียบบุคลากร
            </span>
          </h2>

          <p style={{ fontSize: '0.95rem', color: '#CBD5E1', lineHeight: 1.6, marginBottom: '1.25rem' }}>
            ผังโครงสร้าง 6 ฝ่ายงานหลัก คณะฝ่ายบริหาร และรายชื่อบุคลากรทั้งหมดภายในองค์กร สำนักคอมพิวเตอร์และเทคโนโลยีสารสนเทศ
          </p>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            {currentPersonnel ? (
              <Link
                href="/profile"
                className="btn btn-primary btn-sm"
                style={{
                  background: 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)',
                  boxShadow: '0 4px 12px rgba(249, 115, 22, 0.3)',
                  border: 'none',
                  color: '#FFFFFF',
                  fontWeight: 700,
                }}
              >
                <UserCheck size={16} />
                <span>ดูข้อมูลส่วนบุคคลของฉัน</span>
              </Link>
            ) : null}

            {isAdmin && (
              <Link
                href="/admin"
                className="btn btn-secondary btn-sm"
                style={{
                  background: 'rgba(255, 255, 255, 0.12)',
                  color: '#FFFFFF',
                  borderColor: 'rgba(255, 255, 255, 0.25)',
                  backdropFilter: 'blur(8px)',
                }}
              >
                <ShieldCheck size={16} style={{ color: '#FB923C' }} />
                <span>จัดการข้อมูล (Admin)</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Metrics Cards */}
      <section className="grid-4" style={{ marginBottom: '2.5rem' }}>
        <div className="card-glass" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              บุคลากรทั้งหมด
            </span>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--primary-50)',
                color: 'var(--primary-600)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Users size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {personnelList.length} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-muted)' }}>คน</span>
          </div>
        </div>

        <div className="card-glass" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              ปฏิบัติงานปกติ (Active)
            </span>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--mint-50)',
                color: 'var(--mint-500)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--mint-600)' }}>
            {activePersonnel.length} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-muted)' }}>คน</span>
          </div>
        </div>

        <div className="card-glass" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              ฝ่ายงานในองค์กร
            </span>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--sky-50)',
                color: 'var(--sky-500)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Building2 size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--sky-text)' }}>
            {PREDEFINED_DEPARTMENTS.length} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-muted)' }}>ฝ่าย</span>
          </div>
        </div>

        <div className="card-glass" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              คณะฝ่ายบริหาร
            </span>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--peach-50)',
                color: 'var(--peach-500)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Award size={18} />
            </div>
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--peach-text)' }}>
            {executiveList.length} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-muted)' }}>ท่าน</span>
          </div>
        </div>
      </section>

      {/* Executive Board Section */}
      <section style={{ marginBottom: '2.5rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1.25rem',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              🏛️ คณะผู้บริหาร (Executive Board)
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              {isRearrangingExecs
                ? '💡 ลากการ์ดเพื่อสลับตำแหน่ง หรือใช้ปุ่ม ◀ ▶ บนการ์ดแต่ละใบเพื่อจัดเรียงลำดับ'
                : 'โครงสร้างฝ่ายบริหารและผู้กำกับดูแลหน่วยงาน'}
            </p>
          </div>

          {isAdmin && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                onClick={() => setIsRearrangingExecs(!isRearrangingExecs)}
                className="btn btn-sm"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '0.8rem',
                  background: isRearrangingExecs ? 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)' : '#FFF7ED',
                  borderColor: '#FED7AA',
                  color: isRearrangingExecs ? '#FFFFFF' : '#EA580C',
                  fontWeight: 600,
                  boxShadow: isRearrangingExecs ? '0 4px 12px rgba(249, 115, 22, 0.3)' : undefined,
                }}
              >
                {isRearrangingExecs ? (
                  <>
                    <CheckCircle2 size={15} />
                    <span>เสร็จสิ้นการจัดเรียง</span>
                  </>
                ) : (
                  <>
                    <ArrowUpDown size={15} />
                    <span>จัดเรียงการ์ดผู้บริหาร</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <div className="grid-3">
          {executiveList.map((exec, index) => {
            const isDragging = draggedExecIndex === index;
            const isDragTarget = dragOverExecIndex === index && draggedExecIndex !== index;
            const linkedPerson = personnelList.find(
              (p) => (exec.personnelId && p.id === exec.personnelId) || (exec.name && p.name && p.name.trim() === exec.name.trim())
            );
            const avatarUrl = exec.avatarUrl || linkedPerson?.avatarUrl;

            return (
              <div
                key={exec.id}
                className="card-glass"
                draggable={isRearrangingExecs}
                onDragStart={(e) => handleExecDragStart(e, index)}
                onDragOver={(e) => handleExecDragOver(e, index)}
                onDrop={(e) => handleExecDrop(e, index)}
                onDragEnd={handleExecDragEnd}
                style={{
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.85rem',
                  position: 'relative',
                  cursor: isRearrangingExecs ? 'grab' : 'default',
                  opacity: isDragging ? 0.4 : 1,
                  transform: isDragging ? 'scale(0.97)' : 'scale(1)',
                  border: isDragTarget
                    ? '2px dashed var(--primary-500)'
                    : isRearrangingExecs
                    ? '1px dashed var(--peach-300)'
                    : undefined,
                  backgroundColor: isDragTarget
                    ? 'rgba(99, 102, 241, 0.05)'
                    : isRearrangingExecs
                    ? 'rgba(255, 255, 255, 0.95)'
                    : 'linear-gradient(180deg, #FFFFFF 0%, #FAFAFF 100%)',
                  boxShadow: isRearrangingExecs
                    ? '0 6px 16px -3px rgba(249, 115, 22, 0.12)'
                    : undefined,
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease',
                }}
              >
                {/* Rearrange Bar when in rearrange mode */}
                {isRearrangingExecs && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingBottom: '0.6rem',
                      borderBottom: '1px dashed var(--peach-200)',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <GripVertical size={16} style={{ color: 'var(--peach-500)' }} />
                      <span
                        className="badge"
                        style={{
                          background: 'var(--peach-50)',
                          color: 'var(--peach-600)',
                          border: '1px solid var(--peach-200)',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                        }}
                      >
                        ลำดับที่ {index + 1}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          moveExecutive(index, index - 1);
                        }}
                        disabled={index === 0}
                        className="btn btn-secondary btn-sm"
                        style={{
                          padding: '0.2rem 0.45rem',
                          fontSize: '0.72rem',
                          opacity: index === 0 ? 0.35 : 1,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '2px',
                        }}
                        title="เลื่อนไปซ้าย (ลำดับก่อนหน้า)"
                      >
                        <ChevronLeft size={13} />
                        <span>ซ้าย</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          moveExecutive(index, index + 1);
                        }}
                        disabled={index === executiveList.length - 1}
                        className="btn btn-secondary btn-sm"
                        style={{
                          padding: '0.2rem 0.45rem',
                          fontSize: '0.72rem',
                          opacity: index === executiveList.length - 1 ? 0.35 : 1,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '2px',
                        }}
                        title="เลื่อนไปขวา (ลำดับถัดไป)"
                      >
                        <span>ขวา</span>
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  </div>
                )}

                {/* Main Card Content */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={exec.name}
                      style={{
                        width: '64px',
                        height: '64px',
                        borderRadius: 'var(--radius-full)',
                        objectFit: 'cover',
                        border: '3px solid var(--peach-100)',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '64px',
                        height: '64px',
                        borderRadius: 'var(--radius-full)',
                        background: 'var(--peach-50)',
                        color: 'var(--peach-500)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '1.5rem',
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {exec.name?.charAt(0) || 'ผ'}
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span
                      className="badge"
                      style={{
                        backgroundColor: 'var(--peach-50)',
                        color: 'var(--peach-text)',
                        fontSize: '0.7rem',
                        marginBottom: '0.35rem',
                      }}
                    >
                      ผู้บริหาร
                    </span>
                    <h4
                      style={{
                        fontSize: '0.95rem',
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        marginBottom: '0.2rem',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {exec.name}
                    </h4>
                    <p style={{ fontSize: '0.8rem', color: 'var(--primary-600)', fontWeight: 500, margin: 0 }}>
                      {exec.position}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Organization Structure: 6 Predefined Departments */}
      <section style={{ marginBottom: '2.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              🏢 โครงสร้างฝ่ายงาน (Departments)
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              โครงสร้าง 6 ฝ่ายหลัก แสดงหัวหน้าฝ่ายและผู้บริหารกำกับดูแล
            </p>
          </div>
        </div>

        <div className="grid-2">
          {MAIN_6_DEPTS.map((deptName, idx) => {
            const defaultDef = INITIAL_DEPARTMENTS.find((d) => d.name === deptName) || { id: `dept-${idx + 1}`, name: deptName };
            const deptConfig = departmentList.find((d) => d.name === deptName || d.id === defaultDef.id) || defaultDef;
            const head = personnelList.find((p) => p.id === deptConfig.headPersonnelId || p.email === deptConfig.headPersonnelId);
            const supervisingExec = executiveList.find((e) => e.id === deptConfig.supervisingExecutiveId || e.personnelId === deptConfig.supervisingExecutiveId);
            const deptStaff = personnelList.filter((p) => p.department === deptName && p.status === PERSONNEL_STATUS.ACTIVE);

            return (
              <div
                key={deptName}
                className="card-glass"
                style={{
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1rem',
                  borderTop: '4px solid var(--primary-pastel)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {deptName}
                    </h4>
                    <span className="badge badge-user" style={{ flexShrink: 0 }}>
                      {deptStaff.length} คน
                    </span>
                  </div>
                  {(deptConfig.description || defaultDef.description) && (
                    <p style={{ fontSize: '0.785rem', color: 'var(--text-secondary)', marginTop: '0.35rem', lineHeight: 1.5 }}>
                      {deptConfig.description || defaultDef.description}
                    </p>
                  )}
                </div>

                {/* Supervisor & Head Info Box */}
                <div
                  style={{
                    background: '#F8FAFC',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.75rem 1rem',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                  }}
                >
                  {/* Supervising Exec */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem' }}>
                    <Award size={16} style={{ color: 'var(--peach-500)', flexShrink: 0 }} />
                    <span style={{ color: 'var(--text-muted)' }}>ผู้บริหารกำกับดูแล:</span>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {supervisingExec ? `${supervisingExec.name} (${supervisingExec.position})` : '⚠️ ยังไม่ได้กำหนด'}
                    </strong>
                  </div>

                  {/* Head of Dept */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem' }}>
                    <UserCheck size={16} style={{ color: 'var(--mint-500)', flexShrink: 0 }} />
                    <span style={{ color: 'var(--text-muted)' }}>หัวหน้าฝ่าย:</span>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {head ? `${head.name} (${head.position})` : '⚠️ ยังไม่ได้กำหนด'}
                    </strong>
                  </div>
                </div>

                {/* Quick Staff Avatars */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '-6px' }}>
                    {deptStaff.slice(0, 5).map((member, i) => (
                      <div
                        key={member.id}
                        title={`${member.name} (${member.position})`}
                        style={{
                          marginLeft: i > 0 ? '-8px' : 0,
                          border: '2px solid white',
                          borderRadius: '50%',
                          width: '28px',
                          height: '28px',
                          overflow: 'hidden',
                          background: 'var(--primary-100)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                        }}
                      >
                        {member.avatarUrl ? (
                          <img src={member.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          member.name?.charAt(0)
                        )}
                      </div>
                    ))}
                    {deptStaff.length > 5 && (
                      <div
                        style={{
                          marginLeft: '-8px',
                          border: '2px solid white',
                          borderRadius: '50%',
                          width: '28px',
                          height: '28px',
                          background: '#E2E8F0',
                          color: '#475569',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                        }}
                      >
                        +{deptStaff.length - 5}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      setSelectedDept(deptName);
                      const el = document.getElementById('personnel-directory');
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.775rem' }}
                  >
                    <span>ดูสมาชิกฝ่าย</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Personnel Directory & Search */}
      <section id="personnel-directory" style={{ marginBottom: '2.5rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.25rem' }}>
          <div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              👥 ทำเนียบบุคลากร (Personnel Directory)
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              ค้นหาบุคลากรตามชื่อ ตำแหน่ง หรือเลือกกรองตามฝ่าย
            </p>
          </div>

          {/* Search & Filter Controls */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
                <Search
                  size={18}
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  type="text"
                  className="form-input"
                  placeholder="ค้นหาชื่อ, อีเมล หรือตำแหน่งงาน..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{
                    paddingLeft: '2.4rem',
                    paddingRight: searchTerm ? '2.4rem' : '0.85rem',
                  }}
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: '#F1F5F9',
                      border: 'none',
                      borderRadius: '50%',
                      width: '22px',
                      height: '22px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      color: '#64748B',
                      padding: 0,
                    }}
                    title="ล้างข้อความค้นหา"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <select
                className="form-select"
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                style={{
                  width: 'auto',
                  minWidth: '200px',
                  fontWeight: 600,
                  color: selectedDept !== 'ALL' ? '#EA580C' : 'var(--text-primary)',
                  borderColor: selectedDept !== 'ALL' ? '#F97316' : undefined,
                  background: selectedDept !== 'ALL' ? '#FFF7ED' : undefined,
                }}
              >
                <option value="ALL">🏢 ทุกฝ่ายในองค์กร ({personnelList.length})</option>
                {PREDEFINED_DEPARTMENTS.map((dept) => {
                  const count = personnelList.filter((p) => p.department === dept).length;
                  return (
                    <option key={dept} value={dept}>
                      {DEPT_ICONS[dept] || '🏢'} {dept} ({count})
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Department Quick Filter Buttons Panel (Visually prominent, high contrast & accessible wrap) */}
            <div
              style={{
                background: '#FFFFFF',
                borderRadius: '1rem',
                border: '1.5px solid #E2E8F0',
                padding: '0.9rem 1.15rem',
                boxShadow: '0 4px 12px -2px rgba(15, 23, 42, 0.04), 0 2px 6px -1px rgba(15, 23, 42, 0.02)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '8px',
                      background: '#FFF7ED',
                      border: '1px solid #FFEDD5',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Filter size={14} style={{ color: '#EA580C' }} />
                  </div>
                  <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#1E293B' }}>
                    เลือกกรองตามฝ่ายงาน
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#64748B' }}>
                    (คลิกปุ่มเพื่อดูบุคลากรเฉพาะฝ่าย)
                  </span>
                </div>

                {selectedDept !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedDept('ALL')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      background: '#FFF7ED',
                      border: '1px solid #FFEDD5',
                      color: '#EA580C',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      padding: '3px 10px',
                      borderRadius: '999px',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                    title="แสดงบุคลากรทั้งหมดทุกฝ่าย"
                  >
                    <RotateCcw size={12} />
                    <span>แสดงทั้งหมด</span>
                  </button>
                )}
              </div>

              {/* Department Pills - Flex Wrap, No cut-offs, high-contrast borders and count badges */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                  alignItems: 'center',
                }}
              >
                {/* All Button */}
                <button
                  type="button"
                  onClick={() => setSelectedDept('ALL')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '0.45rem 0.85rem',
                    fontSize: '0.8rem',
                    borderRadius: '999px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    background:
                      selectedDept === 'ALL'
                        ? 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)'
                        : '#F8FAFC',
                    color: selectedDept === 'ALL' ? '#FFFFFF' : '#334155',
                    border:
                      selectedDept === 'ALL'
                        ? '1.5px solid #EA580C'
                        : '1.5px solid #CBD5E1',
                    fontWeight: selectedDept === 'ALL' ? 700 : 600,
                    boxShadow:
                      selectedDept === 'ALL'
                        ? '0 4px 12px rgba(249, 115, 22, 0.3)'
                        : '0 1px 2px rgba(0, 0, 0, 0.03)',
                  }}
                >
                  <span>👥 ทั้งหมด</span>
                  <span
                    style={{
                      padding: '1px 7px',
                      borderRadius: '999px',
                      fontSize: '0.725rem',
                      fontWeight: 700,
                      background:
                        selectedDept === 'ALL'
                          ? 'rgba(255, 255, 255, 0.28)'
                          : '#E2E8F0',
                      color: selectedDept === 'ALL' ? '#FFFFFF' : '#475569',
                      border:
                        selectedDept === 'ALL'
                          ? '1px solid rgba(255, 255, 255, 0.35)'
                          : '1px solid #CBD5E1',
                    }}
                  >
                    {personnelList.length}
                  </span>
                </button>

                {/* Individual Department Buttons */}
                {PREDEFINED_DEPARTMENTS.map((dept) => {
                  const count = personnelList.filter((p) => p.department === dept).length;
                  const isSelected = selectedDept === dept;
                  const icon = DEPT_ICONS[dept] || '🏢';
                  return (
                    <button
                      key={dept}
                      type="button"
                      onClick={() => setSelectedDept(dept)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '0.45rem 0.85rem',
                        fontSize: '0.8rem',
                        borderRadius: '999px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        background: isSelected
                          ? 'linear-gradient(135deg, #F97316 0%, #EA580C 100%)'
                          : '#FFFFFF',
                        color: isSelected ? '#FFFFFF' : '#334155',
                        border: isSelected
                          ? '1.5px solid #EA580C'
                          : '1.5px solid #CBD5E1',
                        fontWeight: isSelected ? 700 : 600,
                        boxShadow: isSelected
                          ? '0 4px 12px rgba(249, 115, 22, 0.3)'
                          : '0 1px 2px rgba(0, 0, 0, 0.03)',
                      }}
                    >
                      <span>
                        {icon} {dept}
                      </span>
                      <span
                        style={{
                          padding: '1px 7px',
                          borderRadius: '999px',
                          fontSize: '0.725rem',
                          fontWeight: 700,
                          background: isSelected
                            ? 'rgba(255, 255, 255, 0.28)'
                            : '#F1F5F9',
                          color: isSelected ? '#FFFFFF' : '#475569',
                          border: isSelected
                            ? '1px solid rgba(255, 255, 255, 0.35)'
                            : '1px solid #E2E8F0',
                        }}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Personnel Cards Grid */}
        <div className="grid-3">
          {filteredPersonnel.map((person) => {
            const isActive = person.status === PERSONNEL_STATUS.ACTIVE;
            return (
              <div
                key={person.id}
                className="card-glass"
                onClick={() => setSelectedPersonnelDetail(person)}
                style={{
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem',
                  cursor: 'pointer',
                  borderLeft: isActive ? '4px solid var(--mint-500)' : '4px solid var(--rose-500)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  {person.avatarUrl ? (
                    <img
                      src={person.avatarUrl}
                      alt={person.name}
                      style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: 'var(--radius-full)',
                        objectFit: 'cover',
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: 'var(--radius-full)',
                        background: 'var(--primary-100)',
                        color: 'var(--primary-600)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '1.1rem',
                        fontWeight: 700,
                      }}
                    >
                      {person.name?.charAt(0) || 'U'}
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <h4
                        style={{
                          fontSize: '0.95rem',
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {person.name}
                      </h4>
                      {person.role === USER_ROLES.ADMIN && (
                        <span className="badge badge-admin" style={{ padding: '0.1rem 0.4rem', fontSize: '0.65rem' }}>
                          Admin
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--primary-600)', fontWeight: 500, margin: 0 }}>
                      {person.position}{person.level ? ` (${person.level})` : ''}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.775rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-secondary)' }}>
                    <Building2 size={13} style={{ color: 'var(--sky-500)' }} />
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {person.department}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-secondary)' }}>
                    <Mail size={13} style={{ color: 'var(--primary-500)' }} />
                    <span>{person.email}</span>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: '0.5rem',
                    borderTop: '1px solid var(--border-subtle)',
                    fontSize: '0.725rem',
                  }}
                >
                  <span
                    className={`badge ${isActive ? 'badge-active' : 'badge-resigned'}`}
                  >
                    <span className="pulse-dot" />
                    {person.status}
                  </span>

                  <span className="badge badge-type">
                    {person.personnelType}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {filteredPersonnel.length === 0 && (
          <div
            className="card-glass"
            style={{
              padding: '3rem 1rem',
              textAlign: 'center',
              color: 'var(--text-secondary)',
            }}
          >
            <Users size={36} style={{ color: 'var(--text-muted)', marginBottom: '0.5rem' }} />
            <p style={{ fontSize: '0.9rem' }}>ไม่พบบุคลากรที่ตรงกับเงื่อนไขการค้นหา</p>
          </div>
        )}
      </section>

      {/* Personnel Quick Detail Modal */}
      {selectedPersonnelDetail && (
        <div className="modal-overlay">
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '520px' }}
          >
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>ข้อมูลบุคลากร</h3>
              <button
                onClick={() => setSelectedPersonnelDetail(null)}
                className="btn btn-ghost btn-icon"
              >
                &times;
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                {selectedPersonnelDetail.avatarUrl ? (
                  <img
                    src={selectedPersonnelDetail.avatarUrl}
                    alt=""
                    style={{
                      width: '68px',
                      height: '68px',
                      borderRadius: 'var(--radius-full)',
                      objectFit: 'cover',
                      border: '3px solid var(--primary-100)',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '68px',
                      height: '68px',
                      borderRadius: 'var(--radius-full)',
                      background: 'var(--primary-100)',
                      color: 'var(--primary-600)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.6rem',
                      fontWeight: 700,
                    }}
                  >
                    {selectedPersonnelDetail.name?.charAt(0)}
                  </div>
                )}

                <div>
                  <h4 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>
                    {selectedPersonnelDetail.name}
                  </h4>
                  <p style={{ color: 'var(--primary-600)', fontWeight: 600, fontSize: '0.875rem', margin: '0.2rem 0' }}>
                    {selectedPersonnelDetail.position}{selectedPersonnelDetail.level ? ` (${selectedPersonnelDetail.level})` : ''}
                  </p>
                  <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.35rem' }}>
                    <span
                      className={`badge ${selectedPersonnelDetail.status === PERSONNEL_STATUS.ACTIVE ? 'badge-active' : 'badge-resigned'}`}
                    >
                      {selectedPersonnelDetail.status}
                    </span>
                    <span className="badge badge-type">
                      {selectedPersonnelDetail.personnelType}
                    </span>
                  </div>
                </div>
              </div>

              <div
                style={{
                  background: '#F8FAFC',
                  borderRadius: 'var(--radius-md)',
                  padding: '1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.6rem',
                  fontSize: '0.85rem',
                }}
              >
                <div>
                  <strong>ฝ่าย:</strong> {selectedPersonnelDetail.department}
                </div>
                <div>
                  <strong>อีเมล:</strong> {selectedPersonnelDetail.email}
                </div>
                <div>
                  <strong>วันที่บรรจุ:</strong> {formatThaiDisplayDate(selectedPersonnelDetail.appointmentDate)} (พ.ศ.)
                </div>
                <div>
                  <strong>วันที่เกษียณ:</strong> {formatThaiDisplayDate(selectedPersonnelDetail.retirementDate)} (พ.ศ.)
                </div>
                {selectedPersonnelDetail.note && (
                  <div>
                    <strong>หมายเหตุ:</strong> {selectedPersonnelDetail.note}
                  </div>
                )}
              </div>
            </div>

            <div className="modal-footer">
              <button
                onClick={() => setSelectedPersonnelDetail(null)}
                className="btn btn-secondary btn-sm"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
