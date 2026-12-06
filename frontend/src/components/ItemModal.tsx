import React, { useState } from 'react';
import type { InventoryItem, InventoryCategory } from '../types/index.js';
import { itemFormSchema, type ItemFormData } from '../validators/schemas.js';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';
import { NumericInput } from './NumericInput.js';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect.js';
import { IconAlert, IconClose } from './Icons.js';
import { PastryLoading } from './PastryLoading.js';

interface ItemModalProps {
  item?: InventoryItem | null;
  onClose: () => void;
  onSave: (data: ItemFormData) => Promise<void>;
}

const CATEGORIES: InventoryCategory[] = ['Ingrediente', 'Material', 'Limpieza', 'Otros', 'Elaborado'];
const CATEGORY_OPTIONS: SearchableSelectOption[] = CATEGORIES.map(c => ({ value: c, label: c }));

export const ItemModal: React.FC<ItemModalProps> = ({ item, onClose, onSave }) => {
  const isEditing = Boolean(item);
  const { backdropProps } = useModalBackdrop(onClose);

  const [formData, setFormData] = useState<ItemFormData>({
    name: item?.name || '',
    category: item?.category || 'Ingrediente',
    quantity: item?.quantity || 0,
    unit: item?.unit || 'g',
    minThreshold: item?.minThreshold || 0,
    maxThreshold: item?.maxThreshold || 0
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleChange = (field: keyof ItemFormData, value: string | number) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
    if (errors[field]) {
      setErrors(prev => {
        const updated = { ...prev };
        delete updated[field];
        return updated;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneralError(null);

    const validation = itemFormSchema.safeParse(formData);

    if (!validation.success) {
      const fieldErrors: Record<string, string> = {};
      validation.error.issues.forEach(issue => {
        const field = issue.path[0] as string;
        if (field && !fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      });
      setErrors(fieldErrors);
      return;
    }

    try {
      setSaving(true);
      await onSave(validation.data);
      onClose();
    } catch (err: unknown) {
      setGeneralError(err instanceof Error ? err.message : 'Error al guardar el insumo');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" {...backdropProps}>
      <div className="box">
        <div className="modal-header">
          <h3>{isEditing ? `Editar: ${item?.name}` : 'Nuevo insumo de inventario'}</h3>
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

        {generalError && (
          <div className="general-error" role="alert">
            <IconAlert />
            <span>{generalError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label>
            Nombre del insumo
            <input
              type="text"
              value={formData.name}
              onChange={e => handleChange('name', e.target.value)}
              placeholder="Ej. Harina de arroz"
              style={{ borderColor: errors.name ? 'var(--rf)' : undefined }}
              autoFocus
            />
            {errors.name && <span className="field-error">{errors.name}</span>}
          </label>

          <div className="modal-grid-2">
            <label>
              Categoría
              <div style={{ marginTop: '0.25rem' }}>
                <SearchableSelect
                  value={formData.category}
                  options={CATEGORY_OPTIONS}
                  onChange={val => handleChange('category', val as InventoryCategory)}
                  searchable={false}
                  aria-label="Categoría"
                />
              </div>
            </label>

            <label>
              Unidad (g, mL, u., m...)
              <input
                type="text"
                value={formData.unit}
                onChange={e => handleChange('unit', e.target.value)}
                placeholder="g, mL, u."
                style={{ borderColor: errors.unit ? 'var(--rf)' : undefined }}
              />
              {errors.unit && <span className="field-error">{errors.unit}</span>}
            </label>
          </div>

          <label>
            {isEditing ? 'Cantidad actual' : 'Cantidad inicial'}
            <NumericInput
              value={formData.quantity}
              onChange={val => handleChange('quantity', val)}
              placeholder="0"
              style={{ borderColor: errors.quantity ? 'var(--rf)' : undefined }}
            />
            {errors.quantity && <span className="field-error">{errors.quantity}</span>}
          </label>

          <div className="modal-grid-2">
            <label>
              Umbral urgente (≤)
              <NumericInput
                value={formData.minThreshold}
                onChange={val => handleChange('minThreshold', val)}
                placeholder="0"
                style={{ borderColor: errors.minThreshold ? 'var(--rf)' : undefined }}
              />
              {errors.minThreshold && <span className="field-error">{errors.minThreshold}</span>}
            </label>

            <label>
              Umbral abastecido (≥)
              <NumericInput
                value={formData.maxThreshold}
                onChange={val => handleChange('maxThreshold', val)}
                placeholder="0"
                style={{ borderColor: errors.maxThreshold ? 'var(--rf)' : undefined }}
              />
              {errors.maxThreshold && <span className="field-error">{errors.maxThreshold}</span>}
            </label>
          </div>

          <div className="row">
            <button type="button" className="sec" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="pri" disabled={saving}>
              {saving ? <PastryLoading variant="inline" message="Guardando..." /> : 'Guardar insumo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
