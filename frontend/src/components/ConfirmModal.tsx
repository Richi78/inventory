import React, { useState } from 'react';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';

interface ConfirmModalProps {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDanger?: boolean;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  title,
  message,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  isDanger = false,
  onConfirm,
  onClose
}) => {
  const { backdropProps } = useModalBackdrop(onClose);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    try {
      setLoading(true);
      setError(null);
      await onConfirm();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Ocurrió un error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" {...backdropProps}>
      <div className="box" style={{ maxWidth: '400px' }}>
        <h3 style={{ marginTop: 0, fontSize: '17px' }}>
          {isDanger ? '⚠️ ' : '💬 '}
          {title}
        </h3>

        {error && <div className="general-error">{error}</div>}

        <p className="m" style={{ fontSize: '14px', lineHeight: 1.5, margin: '8px 0 16px' }}>
          {message}
        </p>

        <div className="row" style={{ justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="sec" onClick={onClose} disabled={loading}>
            {cancelText}
          </button>
          <button
            type="button"
            className={isDanger ? 'danger' : 'pri'}
            onClick={handleConfirm}
            disabled={loading}
          >
            {loading ? 'Procesando...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};
