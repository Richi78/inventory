import React, { useState } from 'react';
import type { InventoryItem, StockAdjustmentPayload } from '../types/index.js';
import { stockAdjustmentFormSchema } from '../validators/schemas.js';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';
import { NumericInput } from './NumericInput.js';
import { IconAlert, IconClose, IconMinus, IconPlus } from './Icons.js';
import { PastryLoading } from './PastryLoading.js';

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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al actualizar el stock');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" {...backdropProps}>
      <div className="box">
        <div className="modal-header">
          <h3>
            {isBuy ? <IconPlus size={18} /> : <IconMinus size={18} />}
            <span>{isBuy ? 'Registrar Compra / Ingreso' : 'Registrar Retiro / Consumo'}</span>
          </h3>
          <button
            type="button"
            className="sec icon-only"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar"
            style={{ border: 'none' }}
          >
            <IconClose />
          </button>
        </div>

        <div
          style={{
            padding: '0.65rem 0.85rem',
            background: 'var(--bg-subtle)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--bd)',
            marginBottom: '0.85rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.35rem 0.75rem'
          }}
        >
          <span style={{ fontWeight: 600 }}>{item.name}</span>
          <span className="m" style={{ fontSize: '0.85rem', fontVariantNumeric: 'tabular-nums' }}>
            Stock actual: <b>{item.quantity.toLocaleString('es-BO')}</b> {item.unit}
          </span>
        </div>

        {error && (
          <div className="general-error" role="alert">
            <IconAlert />
            <span>{error}</span>
          </div>
        )}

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
                marginTop: '0.85rem',
                padding: '0.65rem 0.85rem',
                borderRadius: 'var(--radius-sm)',
                background: !isBuy && parsedAmount > item.quantity ? 'var(--rb)' : 'var(--ac-soft)',
                color: !isBuy && parsedAmount > item.quantity ? 'var(--rf)' : 'var(--ac)',
                fontSize: '0.85rem',
                fontVariantNumeric: 'tabular-nums'
              }}
            >
              Nuevo stock proyectado: <b>{projectedQuantity.toLocaleString('es-BO')} {item.unit}</b>
              {!isBuy && parsedAmount > item.quantity && (
                <span style={{ display: 'block', marginTop: '0.2rem', fontSize: '0.8rem' }}>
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
              {saving ? (
                <PastryLoading variant="inline" message="Guardando..." />
              ) : isBuy ? (
                'Confirmar Compra'
              ) : (
                'Confirmar Retiro'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
