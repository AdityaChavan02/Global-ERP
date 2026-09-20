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
            className="fixed z-[100] bg-card rounded-lg shadow-xl border border-border py-1 min-w-[160px] text-caption animate-in fade-in zoom-in duration-150"
            style={{ top: contextMenu.y, left: contextMenu.x }}
          >
            <button 
              onClick={handleFlagClick}
              className="w-full text-left px-4 py-2 hover:bg-muted flex items-center gap-2 text-destructive font-medium transition-colors"
            >
              <Flag className="w-4 h-4" />
              Flag Discrepancy
            </button>
          </div>
        </>
      )}

      {showModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-destructive/10 border-b border-destructive/20 p-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-destructive font-semibold">
                <Flag className="w-5 h-5" />
                <span>Flag Data Mismatch</span>
              </div>
              <button onClick={() => setShowModal(false)} className="text-destructive/70 hover:text-destructive hover:bg-destructive/10 p-1.5 rounded-lg transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-caption font-semibold text-foreground mb-1">
                  Remark / Reason for Flagging
                </label>
                <textarea 
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="Describe why this data point is incorrect..."
                  className="w-full rounded-xl border border-border p-3 text-caption focus:ring-2 focus:ring-destructive/25 focus:border-destructive outline-none resize-none h-28"
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button 
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-caption font-semibold text-muted-foreground hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={submitFlag}
                  disabled={submitting || !remark.trim()}
                  className="px-4 py-2 rounded-xl text-caption font-semibold bg-destructive text-white hover:bg-destructive/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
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
