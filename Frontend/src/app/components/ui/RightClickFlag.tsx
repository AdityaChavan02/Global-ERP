import React, { useState } from 'react';
import { Flag, X, Send } from 'lucide-react';
import { getCurrentUser } from "../../utils/auth";

interface RightClickFlagProps {
  children: React.ReactNode;
  entityType: string;
  entityId: string;
  field?: string;
  targetDept: string; // The department responsible for the data
}

export function RightClickFlag({ children, entityType, entityId, field, targetDept }: RightClickFlagProps) {
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number } | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [remark, setRemark] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const user = getCurrentUser();
  const currentDept = user?.department_id?.toLowerCase() || 'unknown';

  const handleContextMenu = (e: React.MouseEvent) => {
    // If the user IS the target dept (they own the data), they shouldn't flag it, they should just edit it.
    // Wait, the requirement says any department can flag if it's not their data.
    if (currentDept === targetDept.toLowerCase()) return;

    e.preventDefault();
    setContextMenu({ x: e.pageX, y: e.pageY });
  };

  const closeMenu = () => setContextMenu(null);

  const handleFlagClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    closeMenu();
    setShowModal(true);
  };

  const submitFlag = async () => {
    if (!remark.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/flags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          entityType,
          entityId,
          field,
          remark,
          flaggedBy: user?.employee_id || currentDept,
          targetDept,
        })
      });
      if (res.ok) {
        alert('Data successfully flagged. A notification has been sent to ' + targetDept + '.');
        setShowModal(false);
        setRemark('');
      } else {
        alert('Failed to submit flag.');
      }
    } catch (error) {
      console.error(error);
      alert('Error submitting flag.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div onContextMenu={handleContextMenu} className="relative inline-block w-full h-full">
        {children}
      </div>

      {contextMenu && (
        <>
          <div className="fixed inset-0 z-[99]" onClick={closeMenu} onContextMenu={(e) => { e.preventDefault(); closeMenu(); }} />
          <div 
            className="fixed z-[100] bg-white rounded-lg shadow-xl border border-slate-200 py-1 min-w-[160px] text-sm animate-in fade-in zoom-in duration-150"
            style={{ top: contextMenu.y, left: contextMenu.x }}
          >
            <button 
              onClick={handleFlagClick}
              className="w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center gap-2 text-rose-600 font-medium transition-colors"
            >
              <Flag className="w-4 h-4" />
              Flag Discrepancy
            </button>
          </div>
        </>
      )}

      {showModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-rose-50 border-b border-rose-100 p-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-800 font-bold">
                <Flag className="w-5 h-5" />
                <span>Flag Data Mismatch</span>
              </div>
              <button onClick={() => setShowModal(false)} className="text-rose-400 hover:text-rose-700 hover:bg-rose-100 p-1.5 rounded-lg transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Remark / Reason for Flagging
                </label>
                <textarea 
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="Describe why this data point is incorrect..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 outline-none resize-none h-28"
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button 
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={submitFlag}
                  disabled={submitting || !remark.trim()}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 text-white hover:bg-rose-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {submitting ? 'Submitting...' : 'Submit Flag'}
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
