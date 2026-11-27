import React, { useState } from 'react';
import type { ProductDetail, InventoryItem, ProductFormData } from '../types/index.js';
import { productFormSchema } from '../validators/schemas.js';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';
import { NumericInput } from './NumericInput.js';

interface ProductModalProps {
  product?: ProductDetail | null;
  inventoryItems: InventoryItem[];
  onClose: () => void;
  onSave: (data: ProductFormData) => Promise<void>;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  product,
  inventoryItems,
  onClose,
  onSave
}) => {
  const isEditing = Boolean(product);
  const { backdropProps } = useModalBackdrop(onClose);

  const [name, setName] = useState(product?.name || '');
  const [yieldQuantity, setYieldQuantity] = useState<number>(product?.yieldQuantity || 1);
  const [yieldUnit, setYieldUnit] = useState(product?.yieldUnit || 'unidades');

  const [ingredients, setIngredients] = useState<Array<{ itemId: string; quantity: number }>>(() => {
    if (product && product.ingredients.length > 0) {
      return product.ingredients.map(ing => ({
        itemId: ing.itemId,
        quantity: ing.quantity
      }));
    }
    return inventoryItems.length > 0 ? [{ itemId: inventoryItems[0].id, quantity: 100 }] : [];
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleAddIngredient = () => {
    if (inventoryItems.length === 0) return;
    setIngredients(prev => [...prev, { itemId: inventoryItems[0].id, quantity: 0 }]);
  };

  const handleRemoveIngredient = (index: number) => {
    setIngredients(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleIngredientChange = (index: number, field: 'itemId' | 'quantity', value: any) => {
    setIngredients(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneralError(null);

    const formData: ProductFormData = {
      name,
      yieldQuantity: Number(yieldQuantity),
      yieldUnit,
      ingredients: ingredients.map(i => ({
        itemId: i.itemId,
        quantity: Number(i.quantity)
      }))
    };

    // Validación Zod
    const validation = productFormSchema.safeParse(formData);
    if (!validation.success) {
      const fieldErrors: Record<string, string> = {};
      validation.error.issues.forEach(issue => {
        const path = issue.path.join('.');
        fieldErrors[path] = issue.message;
      });
      setErrors(fieldErrors);
      setGeneralError('Por favor corrige los campos marcados en rojo.');
      return;
    }

    try {
      setSaving(true);
      await onSave(validation.data);
      onClose();
    } catch (err: any) {
      setGeneralError(err.message || 'Error al guardar el producto');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" {...backdropProps}>
      <div className="box" style={{ maxWidth: '560px' }}>
        <h3>{isEditing ? `Editar Producto: ${product?.name}` : 'Nuevo Producto y Receta'}</h3>

        {generalError && <div className="general-error">{generalError}</div>}

        <form onSubmit={handleSubmit}>
          <label>
            Nombre del producto
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Ej. Minidonas (bandeja de 4 unidades)"
              style={{ borderColor: errors['name'] ? 'var(--rf)' : undefined }}
            />
            {errors['name'] && <span className="field-error">{errors['name']}</span>}
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '8px' }}>
            <label>
              Rendimiento
              <NumericInput
                value={yieldQuantity}
                onChange={val => setYieldQuantity(val)}
                placeholder="1"
                min={0.01}
                style={{ borderColor: errors['yieldQuantity'] ? 'var(--rf)' : undefined }}
              />
              {errors['yieldQuantity'] && (
                <span className="field-error">{errors['yieldQuantity']}</span>
              )}
            </label>

            <label>
              Unidad de rendimiento
              <input
                type="text"
                value={yieldUnit}
                onChange={e => setYieldUnit(e.target.value)}
                placeholder="bandejas de 4 unidades, porciones..."
                style={{ borderColor: errors['yieldUnit'] ? 'var(--rf)' : undefined }}
              />
              {errors['yieldUnit'] && <span className="field-error">{errors['yieldUnit']}</span>}
            </label>
          </div>

          <div style={{ marginTop: '16px' }}>
            <p className="m" style={{ marginBottom: '8px', fontWeight: 600 }}>
              Ingredientes y materiales por receta:
            </p>

            {errors['ingredients'] && (
              <span className="field-error" style={{ marginBottom: '8px' }}>
                {errors['ingredients']}
              </span>
            )}

            {ingredients.map((ing, idx) => {
              const selectedItem = inventoryItems.find(i => i.id === ing.itemId);
              return (
                <div key={idx} className="row" style={{ alignItems: 'flex-start' }}>
                  <select
                    style={{ flex: 1 }}
                    value={ing.itemId}
                    onChange={e => handleIngredientChange(idx, 'itemId', e.target.value)}
                  >
                    {inventoryItems.map(it => (
                      <option key={it.id} value={it.id}>
                        {it.name} ({it.unit})
                      </option>
                    ))}
                  </select>

                  <NumericInput
                    style={{ width: '100px' }}
                    value={ing.quantity}
                    onChange={val => handleIngredientChange(idx, 'quantity', val)}
                    placeholder="Cantidad"
                  />

                  <span className="m" style={{ minWidth: '45px', paddingTop: '7px' }}>
                    {selectedItem?.unit || ''}
                  </span>

                  <button
                    type="button"
                    className="danger"
                    style={{ padding: '6px 10px' }}
                    onClick={() => handleRemoveIngredient(idx)}
                    title="Eliminar ingrediente de la receta"
                  >
                    ✕
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              className="sec"
              style={{ marginTop: '6px', fontSize: '13px' }}
              onClick={handleAddIngredient}
            >
              + Agregar ingrediente / material
            </button>
          </div>

          <div className="row" style={{ marginTop: '20px' }}>
            <button type="button" className="sec" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="pri" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar producto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
