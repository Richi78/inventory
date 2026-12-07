import React, { useState, useMemo, useEffect } from 'react';
import type { ProductDetail, ProductType, InventoryItem, ProductFormData } from '../types/index.js';
import { useAuth } from '../context/useAuth.js';
import { useStoredStockStore } from '../stores/storedStockStore.js';
import { productFormSchema } from '../validators/schemas.js';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';
import { NumericInput } from './NumericInput.js';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect.js';
import { IconAlert, IconClose, IconPlus, IconTrash } from './Icons.js';
import { PastryLoading } from './PastryLoading.js';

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
  const [type, setType] = useState<ProductType>(product?.type || 'base');
  const [sellableDirectly, setSellableDirectly] = useState<boolean>(
    product ? product.sellableDirectly : true
  );
  const [yieldQuantity, setYieldQuantity] = useState<number>(product?.yieldQuantity || 1);
  const [yieldUnit, setYieldUnit] = useState(product?.yieldUnit || 'unidades');

  const { hasPermission } = useAuth();
  const canViewStoredStock =
    hasPermission('inventory:view') ||
    hasPermission('products:view') ||
    hasPermission('products:manage');

  const storedStockItems = useStoredStockStore(state => state.items);
  const storedStockLoaded = useStoredStockStore(state => state.loaded);
  const fetchStoredStock = useStoredStockStore(state => state.fetchStoredStock);

  useEffect(() => {
    if (canViewStoredStock && !storedStockLoaded) {
      void fetchStoredStock();
    }
  }, [canViewStoredStock, storedStockLoaded, fetchStoredStock]);

  const ownStoredStockId = product?.storedStockId;
  const selectableStoredStock = useMemo(
    () =>
      storedStockItems.filter(
        st => !(ownStoredStockId && st.id === ownStoredStockId)
      ),
    [storedStockItems, ownStoredStockId]
  );

  const ingredientSelectOptions = useMemo<SearchableSelectOption[]>(
    () => [
      ...selectableStoredStock.map(st => ({
        value: `stored:${st.id}`,
        label: st.productName,
        meta: st.unit,
        group: 'Stock Almacenado (Elaborados)'
      })),
      ...inventoryItems.map(it => ({
        value: `item:${it.id}`,
        label: it.name,
        meta: it.unit,
        group: 'Insumos y Materiales',
        keywords: it.category
      }))
    ],
    [selectableStoredStock, inventoryItems]
  );

  const recipeTypeOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: 'base', label: 'Receta Base (Horneado / ingresa a Stock Almacenado)' },
      { value: 'dispatch', label: 'Producto de Despacho (Armado con bases + relleno/empaque)' }
    ],
    []
  );

  const defaultIngredientKey = useMemo(() => {
    if (inventoryItems.length > 0) return `item:${inventoryItems[0].id}`;
    if (selectableStoredStock.length > 0) return `stored:${selectableStoredStock[0].id}`;
    return '';
  }, [inventoryItems, selectableStoredStock]);

  const [ingredients, setIngredients] = useState<Array<{ key: string; quantity: number }>>(() => {
    if (product && product.ingredients.length > 0) {
      return product.ingredients.map(ing => ({
        key:
          ing.source === 'stored_stock' && ing.storedStockId
            ? `stored:${ing.storedStockId}`
            : `item:${ing.itemId || ''}`,
        quantity: ing.quantity
      }));
    }
    return defaultIngredientKey ? [{ key: defaultIngredientKey, quantity: 100 }] : [];
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleAddIngredient = () => {
    if (!defaultIngredientKey) return;
    setIngredients(prev => [...prev, { key: defaultIngredientKey, quantity: 0 }]);
  };

  const handleRemoveIngredient = (index: number) => {
    setIngredients(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleIngredientChange = (
    index: number,
    field: 'key' | 'quantity',
    value: string | number
  ) => {
    setIngredients(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
    setErrors(prev => {
      const next = { ...prev };
      delete next[`ingredients.${index}.itemId`];
      delete next[`ingredients.${index}.storedStockId`];
      delete next[`ingredients.${index}.quantity`];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneralError(null);

    const formData: ProductFormData = {
      name,
      type,
      sellableDirectly: type === 'base' ? sellableDirectly : false,
      yieldQuantity: Number(yieldQuantity),
      yieldUnit,
      ingredients: ingredients.map(i =>
        i.key.startsWith('stored:')
          ? { storedStockId: i.key.slice(7), quantity: Number(i.quantity) }
          : { itemId: i.key.slice(5), quantity: Number(i.quantity) }
      )
    };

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
    } catch (err: unknown) {
      setGeneralError(err instanceof Error ? err.message : 'Error al guardar el producto');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" {...backdropProps}>
      <div className="box" style={{ maxWidth: '580px' }}>
        <div className="modal-header">
          <h3>{isEditing ? `Editar Receta: ${product?.name}` : 'Nueva Receta de Producto'}</h3>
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
            Tipo de receta
            <div style={{ marginTop: '0.25rem' }}>
              <SearchableSelect
                value={type}
                options={recipeTypeOptions}
                onChange={val => setType(val as ProductType)}
                searchable={false}
                aria-label="Tipo de receta"
              />
            </div>
          </label>

          {type === 'base' && (
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginTop: '0.65rem',
                cursor: 'pointer',
                fontWeight: 500,
                fontSize: '0.85rem'
              }}
            >
              <input
                type="checkbox"
                checked={sellableDirectly}
                onChange={e => setSellableDirectly(e.target.checked)}
                style={{ width: 'auto', marginTop: 0 }}
              />
              <span>También se puede despachar directamente tal cual sale del horno (ej. brownies, galletas)</span>
            </label>
          )}

          <label>
            Nombre del producto
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder={
                type === 'dispatch'
                  ? 'Ej. Alfajor armado'
                  : 'Ej. Tapitas de alfajor / Minidonas'
              }
              style={{ borderColor: errors['name'] ? 'var(--rf)' : undefined }}
              autoFocus
            />
            {errors['name'] && <span className="field-error">{errors['name']}</span>}
          </label>

          <div className="modal-grid-yield">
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

          <div style={{ marginTop: '1.15rem', borderTop: '1px solid var(--bd)', paddingTop: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
              <b style={{ fontSize: '0.875rem' }}>Ingredientes y materiales por receta</b>
              <span className="chip" style={{ fontSize: '0.75rem' }}>{ingredients.length}</span>
            </div>

            {errors['ingredients'] && (
              <span className="field-error" style={{ marginBottom: '0.5rem' }}>
                {errors['ingredients']}
              </span>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {ingredients.map((ing, idx) => {
                const selectedUnit = ing.key.startsWith('stored:')
                  ? selectableStoredStock.find(st => st.id === ing.key.slice(7))?.unit
                  : inventoryItems.find(i => i.id === ing.key.slice(5))?.unit;
                const rowKeyError =
                  errors[`ingredients.${idx}.itemId`] || errors[`ingredients.${idx}.storedStockId`];
                const rowQtyError = errors[`ingredients.${idx}.quantity`];
                const rowError = rowKeyError || rowQtyError;

                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      flexWrap: 'wrap',
                      padding: '0.45rem 0.5rem',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-subtle)',
                      border: rowError ? '1px solid var(--rf)' : '1px solid var(--bd)'
                    }}
                  >
                    <SearchableSelect
                      aria-label={`Insumo ${idx + 1}`}
                      style={{ flex: '1 1 200px', minWidth: 0, width: 'auto' }}
                      value={ing.key}
                      options={ingredientSelectOptions}
                      onChange={val => handleIngredientChange(idx, 'key', val)}
                      searchPlaceholder="Buscar insumo o base…"
                    />

                    <NumericInput
                      aria-label={`Cantidad ingrediente ${idx + 1}`}
                      className={rowQtyError ? 'input-error' : undefined}
                      style={{ width: '92px', marginTop: 0 }}
                      value={ing.quantity}
                      onChange={val => handleIngredientChange(idx, 'quantity', val)}
                      placeholder="Cant."
                    />

                    <span className="m" style={{ minWidth: '38px', fontSize: '0.825rem' }}>
                      {selectedUnit || ''}
                    </span>

                    <button
                      type="button"
                      className="danger icon-only"
                      onClick={() => handleRemoveIngredient(idx)}
                      aria-label="Eliminar ingrediente de la receta"
                      title="Eliminar ingrediente de la receta"
                    >
                      <IconTrash size={14} />
                    </button>

                    {rowError && (
                      <span className="field-error" style={{ width: '100%', marginTop: 0 }}>
                        {rowError}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className="sec"
              style={{ marginTop: '0.65rem', fontSize: '0.825rem' }}
              onClick={handleAddIngredient}
            >
              <IconPlus size={14} />
              <span>Agregar ingrediente / material</span>
            </button>
          </div>

          <div className="row" style={{ marginTop: '1.25rem' }}>
            <button type="button" className="sec" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="pri" disabled={saving}>
              {saving ? <PastryLoading variant="inline" message="Guardando..." /> : 'Guardar producto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
