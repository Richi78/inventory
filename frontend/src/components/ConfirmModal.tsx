import React, { useState } from 'react';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';
import { IconAlert, IconClose } from './Icons.js';
import { PastryLoading } from './PastryLoading.js';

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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ocurrió un error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" {...backdropProps}>
      <div className="box" style={{ maxWidth: '420px' }}>
        <div className="modal-header">
          <h3 style={{ color: isDanger ? 'var(--rf)' : undefined }}>
            {isDanger && <IconAlert size={19} />}
            <span>{title}</span>
          </h3>
          <button
            type="button"
            className="sec icon-only"
            onClick={onClose}
            disabled={loading}
            aria-label="Cerrar"
            style={{ border: 'none' }}
          >
            <IconClose />
          </button>
        </div>

        {error && (
          <div className="general-error" role="alert">
            <IconAlert />
            <span>{error}</span>
          </div>
        )}

        <p className="m" style={{ fontSize: '0.925rem', lineHeight: 1.55, margin: '0 0 1.25rem' }}>
          {message}
        </p>

        <div className="row" style={{ justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button type="button" className="sec" onClick={onClose} disabled={loading} autoFocus>
            {cancelText}
          </button>
          <button
            type="button"
            className={isDanger ? 'danger' : 'pri'}
            onClick={handleConfirm}
            disabled={loading}
          >
            {loading ? <PastryLoading variant="inline" message="Procesando..." /> : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};
