import React, { useState } from 'react';
import type { InventoryItem, StockAdjustmentPayload } from '../types/index.js';
import { stockAdjustmentFormSchema } from '../validators/schemas.js';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';
import { NumericInput } from './NumericInput.js';

interface StockModalProps {
  item: InventoryItem;
  type: 'in' | 'out';
  onClose: () => void;
  onConfirm: (payload: StockAdjustmentPayload) => Promise<void>;
}

export const StockModal: React.FC<StockModalProps> = ({ item, type, onClose, onConfirm }) => {
  const isBuy = type === 'in';
  const { backdropProps } = useModalBackdrop(onClose);
  const [amountStr, setAmountStr] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const parsedAmount = parseFloat(amountStr) || 0;
  const projectedQuantity = isBuy
    ? item.quantity + parsedAmount
    : Math.max(0, item.quantity - parsedAmount);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validación con Zod
    const validation = stockAdjustmentFormSchema.safeParse({
      amount: parseFloat(amountStr),
      reason: reason || undefined
    });

    if (!validation.success) {
      setError(validation.error.issues[0]?.message || 'Cantidad inválida');
      return;
    }

    try {
      setSaving(true);
      await onConfirm({
        type,
        amount: validation.data.amount,
        reason: validation.data.reason
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error al actualizar el stock');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" {...backdropProps}>
      <div className="box">
        <h3>
          {isBuy ? '➕ Registrar Compra / Ingreso' : '➖ Registrar Retiro / Consumo'}
        </h3>
        <p className="m" style={{ marginTop: 0 }}>
          Ítem: <b>{item.name}</b> (Stock actual: {item.quantity} {item.unit})
        </p>

        {error && <div className="general-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <label>
            Cantidad a {isBuy ? 'ingresar' : 'retirar'} ({item.unit})
            <NumericInput
              autoFocus
              value={amountStr}
              onChange={(_num, raw) => setAmountStr(raw)}
              placeholder={`Ej. ${isBuy ? '1000' : '250'}`}
            />
          </label>

          <label>
            Motivo / Comprobante (opcional)
            <input
              type="text"
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder={isBuy ? 'Factura #1234, Proveedor...' : 'Uso en taller para minidonas...'}
            />
          </label>

          {parsedAmount > 0 && (
            <div
              style={{
                marginTop: '10px',
                padding: '8px 12px',
                borderRadius: '8px',
                background: 'var(--bg)',
                fontSize: '13px'
              }}
            >
              Nuevo stock proyectado: <b>{projectedQuantity} {item.unit}</b>
              {!isBuy && parsedAmount > item.quantity && (
                <span style={{ color: 'var(--rf)', display: 'block', marginTop: '2px' }}>
                  ⚠️ Atención: El retiro supera el stock actual disponible.
                </span>
              )}
            </div>
          )}

          <div className="row">
            <button type="button" className="sec" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="pri" disabled={saving}>
              {saving ? 'Guardando...' : isBuy ? 'Confirmar Compra' : 'Confirmar Retiro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
