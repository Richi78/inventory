import React, { useState, useEffect, useMemo, useId } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import type { InventoryItem, ProductFormData, StoredStockItem } from '../types/index.js';
import { useAuth } from '../context/useAuth.js';
import { ApiError } from '../services/api.js';
import { useInventoryStore } from '../stores/inventoryStore.js';
import { useStoredStockStore } from '../stores/storedStockStore.js';
import { useProductsStore } from '../stores/productsStore.js';
import { ProductModal } from './ProductModal.js';
import { ConfirmModal } from './ConfirmModal.js';
import { PastryLoading } from './PastryLoading.js';
import {
  IconArrowLeft,
  IconEdit,
  IconTrash,
  IconAlert,
  IconRecipes
} from './Icons.js';

interface ProductLocationState {
  fromSearch?: string;
}

function formatUpdatedDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-BO', {
      dateStyle: 'medium'
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export const ProductDetailView: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('products:manage');
  const canViewStoredStock =
    hasPermission('inventory:view') || hasPermission('products:view') || canManage;

  const inventoryItems = useInventoryStore(state => state.items);
  const storedStockItems = useStoredStockStore(state => state.items);
  const storedStockLoaded = useStoredStockStore(state => state.loaded);
  const fetchStoredStock = useStoredStockStore(state => state.fetchStoredStock);
  const product = useProductsStore(state =>
    id ? state.products.find(p => p.id === id) ?? null : null
  );
  const fetchProductById = useProductsStore(state => state.fetchProductById);
  const updateProduct = useProductsStore(state => state.updateProduct);
  const deleteProduct = useProductsStore(state => state.deleteProduct);

  const locationState = (location.state as ProductLocationState | null) ?? null;
  const backTo = locationState?.fromSearch
    ? `/productos?${locationState.fromSearch}`
    : '/productos';

  const [loadedId, setLoadedId] = useState<string | null>(product ? product.id : null);
  const [notFoundId, setNotFoundId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const ingredientsHeadingId = useId();

  useEffect(() => {
    if (!id) return;

    let cancelled = false;

    fetchProductById(id)
      .then(() => {
        if (cancelled) return;
        setLoadedId(id);
        setNotFoundId(null);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadedId(id);
        if (err instanceof ApiError && err.status === 404) {
          setNotFoundId(id);
          setError(null);
        } else {
          const message = err instanceof Error ? err.message : 'Error al cargar la receta';
          setError(message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id, fetchProductById]);

  const notFound = !id || notFoundId === id;
  const loading = Boolean(id) && !product && loadedId !== id && !notFound;

  useEffect(() => {
    if (canViewStoredStock && !storedStockLoaded) {
      void fetchStoredStock();
    }
  }, [canViewStoredStock, storedStockLoaded, fetchStoredStock]);

  const inventoryMap = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of inventoryItems) {
      map.set(item.id, item);
    }
    return map;
  }, [inventoryItems]);

  const storedStockMap = useMemo(() => {
    const map = new Map<string, StoredStockItem>();
    for (const item of storedStockItems) {
      map.set(item.id, item);
    }
    return map;
  }, [storedStockItems]);

  const hasInventoryData = inventoryMap.size > 0 || storedStockMap.size > 0;

  const stockSummary = useMemo(() => {
    if (!product || !hasInventoryData || product.ingredients.length === 0) {
      return null;
    }

    let missingCount = 0;
    let maxBatches = Number.POSITIVE_INFINITY;
    let allMatched = true;

    for (const ing of product.ingredients) {
      const availableQty =
        ing.source === 'stored_stock' && ing.storedStockId
          ? storedStockMap.get(ing.storedStockId)?.quantity
          : ing.itemId
            ? inventoryMap.get(ing.itemId)?.quantity
            : undefined;
      if (availableQty === undefined) {
        allMatched = false;
        continue;
      }
      if (availableQty < ing.quantity) {
        missingCount += 1;
      }
      if (ing.quantity > 0) {
        const possible = Math.floor(availableQty / ing.quantity);
        if (possible < maxBatches) {
          maxBatches = possible;
        }
      }
    }

    return {
      missingCount,
      maxBatches: allMatched && Number.isFinite(maxBatches) ? maxBatches : null
    };
  }, [product, hasInventoryData, inventoryMap, storedStockMap]);

  const handleSaveProduct = async (data: ProductFormData) => {
    if (!product) return;
    await updateProduct(product.id, data);
    if (canViewStoredStock) {
      void fetchStoredStock({ force: true });
    }
  };

  const handleConfirmDelete = async () => {
    if (!product) return;
    await deleteProduct(product.id);
    if (canViewStoredStock) {
      void fetchStoredStock({ force: true });
    }
    navigate(backTo, { replace: true });
  };

  if (loading) {
    return (
      <div>
        <div className="detail-top-bar">
          <Link to={backTo} className="btn-link sec">
            <IconArrowLeft size={16} />
            <span>Volver a recetas</span>
          </Link>
        </div>
        <PastryLoading
          message="Cargando detalle de receta..."
          subtitle="Obteniendo fórmula, cantidades y disponibilidad de insumos"
        />
      </div>
    );
  }

  if (notFound || (!product && !error)) {
    return (
      <div>
        <div className="detail-top-bar">
          <Link to={backTo} className="btn-link sec">
            <IconArrowLeft size={16} />
            <span>Volver a recetas</span>
          </Link>
        </div>
        <div className="empty-state">
          <div style={{ marginBottom: '0.5rem', color: 'var(--mu)' }}>
            <IconRecipes size={28} />
          </div>
          <p style={{ margin: '0 0 0.35rem', fontWeight: 600, color: 'var(--fg)' }}>
            Receta no encontrada
          </p>
          <p className="m" style={{ margin: 0, fontSize: '0.875rem' }}>
            Es posible que esta receta haya sido eliminada o que el enlace ya no sea válido.
          </p>
          <div style={{ marginTop: '1rem' }}>
            <Link to="/productos" className="btn-link pri">
              <IconArrowLeft size={16} />
              <span>Ir al catálogo de recetas</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const updatedLabel = product?.updatedAt ? formatUpdatedDate(product.updatedAt) : '';

  return (
    <div>
      <div className="detail-top-bar">
        <Link to={backTo} className="btn-link sec">
          <IconArrowLeft size={16} />
          <span>Volver a recetas</span>
        </Link>
      </div>

      {error && (
        <div className="general-error" role="alert">
          <IconAlert />
          <span>{error}</span>
        </div>
      )}

      {product && (
        <>
          <div className="page-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <h1>{product.name}</h1>
                <span className={`user-badge ${product.type === 'dispatch' ? 'admin' : 'user'}`}>
                  {product.type === 'dispatch' ? 'Producto de Despacho' : 'Receta Base'}
                </span>
                <span className="b a">
                  Rinde: {product.yieldQuantity.toLocaleString('es-BO')} {product.yieldUnit}
                </span>
              </div>
              <p className="page-header-subtitle">
                {product.ingredients.length}{' '}
                {product.ingredients.length === 1 ? 'componente configurado' : 'componentes configurados'}
                {product.type === 'base'
                  ? product.sellableDirectly
                    ? ' · Se almacena y se puede despachar directamente'
                    : ' · Base interna (se almacena para armar otros productos)'
                  : ' · Receta de armado/despacho'}
                {updatedLabel ? ` · Actualizada el ${updatedLabel}` : ''}
              </p>
            </div>

            {canManage && (
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="sec"
                  onClick={() => setIsEditModalOpen(true)}
                >
                  <IconEdit />
                  <span>Editar receta</span>
                </button>
                <button
                  type="button"
                  className="danger"
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  <IconTrash />
                  <span>Eliminar</span>
                </button>
              </div>
            )}
          </div>

          <div className="stats-grid">
            <div className="kpi-card">
              <span className="kpi-label">Rendimiento por tanda</span>
              <span className="kpi-value">
                {product.yieldQuantity.toLocaleString('es-BO')}{' '}
                <span style={{ fontSize: '0.95rem', fontWeight: 500, color: 'var(--mu)' }}>
                  {product.yieldUnit}
                </span>
              </span>
              <span className="m" style={{ fontSize: '0.78rem' }}>
                Producción base de 1 receta
              </span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Insumos en fórmula</span>
              <span className="kpi-value">{product.ingredients.length}</span>
              <span className="m" style={{ fontSize: '0.78rem' }}>
                Ingredientes registrados
              </span>
            </div>

            {product.type === 'base' && (
              <div className="kpi-card">
                <span className="kpi-label">Stock Almacenado</span>
                <span className="kpi-value">
                  {(
                    (product.storedStockId ? storedStockMap.get(product.storedStockId)?.quantity : undefined) ??
                    product.storedStock ??
                    0
                  ).toLocaleString('es-BO')}{' '}
                  <span style={{ fontSize: '0.95rem', fontWeight: 500, color: 'var(--mu)' }}>
                    {product.yieldUnit}
                  </span>
                </span>
                <span className="m" style={{ fontSize: '0.78rem' }}>
                  Listo en inventario elaborado
                </span>
              </div>
            )}

            {stockSummary && (
              <div className="kpi-card">
                <span
                  className="kpi-label"
                  style={{ color: stockSummary.missingCount > 0 ? 'var(--rf)' : 'var(--gf)' }}
                >
                  Disponibilidad actual
                </span>
                <span
                  className="kpi-value"
                  style={{ color: stockSummary.missingCount > 0 ? 'var(--rf)' : 'var(--gf)' }}
                >
                  {stockSummary.missingCount === 0
                    ? 'Stock listo'
                    : `${stockSummary.missingCount} faltante${stockSummary.missingCount === 1 ? '' : 's'}`}
                </span>
                <span className="m" style={{ fontSize: '0.78rem' }}>
                  {stockSummary.maxBatches !== null
                    ? stockSummary.maxBatches > 0
                      ? `Alcanza para hasta ${stockSummary.maxBatches.toLocaleString('es-BO')} ${stockSummary.maxBatches === 1 ? 'tanda' : 'tandas'}`
                      : 'Sin stock suficiente para 1 tanda completa'
                    : 'Comparado contra inventario actual'}
                </span>
              </div>
            )}
          </div>

          <section aria-labelledby={ingredientsHeadingId}>
            <div className="section-title">
              <h2 id={ingredientsHeadingId} style={{ fontSize: '1.1rem' }}>
                Fórmula e insumos ({product.ingredients.length})
              </h2>
            </div>

            {product.ingredients.length === 0 ? (
              <div className="empty-state">
                <p style={{ margin: '0 0 0.35rem', fontWeight: 600, color: 'var(--fg)' }}>
                  Esta receta aún no tiene insumos asignados
                </p>
                <p className="m" style={{ margin: 0, fontSize: '0.875rem' }}>
                  Edita la receta para agregar los ingredientes necesarios por tanda.
                </p>
              </div>
            ) : (
              <div
                className="wrap"
                tabIndex={0}
                role="region"
                aria-labelledby={ingredientsHeadingId}
              >
                <table
                  style={
                    (hasInventoryData
                      ? {
                          '--label-2': "'Cantidad por receta'",
                          '--label-3': "'Stock actual'",
                          '--label-4': "'Estado (1 tanda)'"
                        }
                      : {
                          '--label-2': "'Cantidad por receta'"
                        }) as unknown as React.CSSProperties
                  }
                >
                  <caption className="sr-only">
                    Lista completa de insumos de la receta {product.name}
                  </caption>
                  <thead>
                    <tr>
                      <th>Insumo</th>
                      <th className="n">Cantidad por receta</th>
                      {hasInventoryData && <th className="n">Stock actual</th>}
                      {hasInventoryData && <th>Estado (1 tanda)</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {product.ingredients.map(ing => {
                      const invItem =
                        ing.source === 'stored_stock' && ing.storedStockId
                          ? storedStockMap.get(ing.storedStockId)
                          : ing.itemId
                            ? inventoryMap.get(ing.itemId)
                            : undefined;
                      const hasEnough = invItem ? invItem.quantity >= ing.quantity : null;
                      const deficit = invItem ? Math.max(0, ing.quantity - invItem.quantity) : 0;

                      return (
                        <tr key={ing.id}>
                          <th scope="row">
                            <div style={{ fontWeight: 600, color: 'var(--fg)' }}>{ing.itemName}</div>
                            {(ing.source === 'stored_stock' || ing.itemCategory) && (
                              <div className="m" style={{ fontSize: '0.775rem' }}>
                                {ing.source === 'stored_stock'
                                  ? 'Stock Almacenado (Base)'
                                  : ing.itemCategory}
                              </div>
                            )}
                          </th>

                          <td className="n">
                            <b style={{ fontSize: '0.95rem' }}>
                              {ing.quantity.toLocaleString('es-BO')}
                            </b>{' '}
                            <span className="m" style={{ fontSize: '0.8125rem' }}>
                              {ing.itemUnit}
                            </span>
                          </td>

                          {hasInventoryData && (
                            <td className="n">
                              {invItem ? (
                                <>
                                  <span>{invItem.quantity.toLocaleString('es-BO')}</span>{' '}
                                  <span className="m" style={{ fontSize: '0.8125rem' }}>
                                    {invItem.unit}
                                  </span>
                                </>
                              ) : (
                                <span className="m">—</span>
                              )}
                            </td>
                          )}

                          {hasInventoryData && (
                            <td>
                              {hasEnough === null ? (
                                <span className="m" style={{ fontSize: '0.8125rem' }}>
                                  No disponible
                                </span>
                              ) : hasEnough ? (
                                <span className="b a">
                                  <span className="status-dot" aria-hidden="true" />
                                  Suficiente
                                </span>
                              ) : (
                                <span className="b u">
                                  <span className="status-dot" aria-hidden="true" />
                                  Faltan {deficit.toLocaleString('es-BO')} {ing.itemUnit}
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {isEditModalOpen && canManage && (
            <ProductModal
              product={product}
              inventoryItems={inventoryItems}
              onClose={() => setIsEditModalOpen(false)}
              onSave={handleSaveProduct}
            />
          )}

          {confirmDeleteOpen && (
            <ConfirmModal
              title="Eliminar producto"
              message={`¿Estás seguro de que deseas eliminar permanentemente el producto '${product.name}' y su receta?`}
              confirmText="Eliminar"
              isDanger
              onConfirm={handleConfirmDelete}
              onClose={() => setConfirmDeleteOpen(false)}
            />
          )}
        </>
      )}
    </div>
  );
};
