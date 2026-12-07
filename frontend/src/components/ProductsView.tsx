import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ProductDetail, InventoryItem, ProductFormData, StoredStockItem } from '../types/index.js';
import { useAuth } from '../context/useAuth.js';
import { useInventoryStore } from '../stores/inventoryStore.js';
import { useStoredStockStore } from '../stores/storedStockStore.js';
import { useProductsStore } from '../stores/productsStore.js';
import { ProductModal } from './ProductModal.js';
import { ConfirmModal } from './ConfirmModal.js';
import { Pagination } from './Pagination.js';
import { PastryLoading } from './PastryLoading.js';
import {
  IconPlus,
  IconEdit,
  IconTrash,
  IconSearch,
  IconAlert,
  IconRecipes,
  IconClose,
  IconChevronRight,
  IconStoredStock,
  IconDispatch
} from './Icons.js';

export const ProductsView: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('products:manage');
  const canViewStoredStock =
    hasPermission('inventory:view') || hasPermission('products:view') || canManage;
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';

  const inventoryItems = useInventoryStore(state => state.items);
  const storedStockItems = useStoredStockStore(state => state.items);
  const storedStockLoaded = useStoredStockStore(state => state.loaded);
  const fetchStoredStock = useStoredStockStore(state => state.fetchStoredStock);
  const products = useProductsStore(state => state.products);
  const loading = useProductsStore(state => state.loading);
  const loaded = useProductsStore(state => state.loaded);
  const error = useProductsStore(state => state.error);
  const fetchProducts = useProductsStore(state => state.fetchProducts);
  const createProduct = useProductsStore(state => state.createProduct);
  const updateProduct = useProductsStore(state => state.updateProduct);
  const deleteProduct = useProductsStore(state => state.deleteProduct);

  const [typeFilter, setTypeFilter] = useState<'all' | 'base' | 'dispatch'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(9);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductDetail | null>(null);
  const [productToDelete, setProductToDelete] = useState<ProductDetail | null>(null);

  const setQuery = (nextQuery: string) => {
    setPage(1);
    setSearchParams(
      prev => {
        const next = new URLSearchParams(prev);
        if (nextQuery) {
          next.set('q', nextQuery);
        } else {
          next.delete('q');
        }
        return next;
      },
      { replace: true }
    );
  };

  useEffect(() => {
    void fetchProducts();
    if (canViewStoredStock && !storedStockLoaded) {
      void fetchStoredStock();
    }
  }, [fetchProducts, canViewStoredStock, storedStockLoaded, fetchStoredStock]);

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

  const filteredProducts = useMemo(() => {
    const q = query.toLowerCase().trim();
    return products.filter(p => {
      const matchesType = typeFilter === 'all' ? true : p.type === typeFilter;
      if (!matchesType) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.ingredients.some(ing => ing.itemName.toLowerCase().includes(q))
      );
    });
  }, [products, query, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, safePage, pageSize]);

  const handleOpenNew = () => {
    if (!canManage) return;
    setEditingProduct(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p: ProductDetail) => {
    if (!canManage) return;
    setEditingProduct(p);
    setIsModalOpen(true);
  };

  const confirmDeleteProduct = async () => {
    if (!productToDelete) return;
    await deleteProduct(productToDelete.id);
    if (canViewStoredStock) {
      void fetchStoredStock({ force: true });
    }
  };

  const handleSaveProduct = async (data: ProductFormData) => {
    if (editingProduct) {
      await updateProduct(editingProduct.id, data);
    } else {
      await createProduct(data);
    }
    if (canViewStoredStock) {
      void fetchStoredStock({ force: true });
    }
  };

  const currentSearch = searchParams.toString();

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Productos y Recetas</h1>
          <p className="page-header-subtitle">
            {products.length} receta(s) configuradas. Selecciona una receta para ver su fórmula completa.
          </p>
        </div>

        {canManage && (
          <button type="button" className="pri" onClick={handleOpenNew}>
            <IconPlus />
            <span>Nueva receta</span>
          </button>
        )}
      </div>

      {products.length > 0 && (
        <search>
          <div className="bar">
            <div className="search-field">
              <span className="search-field-icon">
                <IconSearch />
              </span>
              <input
                type="search"
                aria-label="Buscar producto o ingrediente"
                placeholder="Buscar receta o ingrediente…"
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setQuery('')}
                  aria-label="Limpiar búsqueda"
                >
                  <IconClose size={14} />
                </button>
              )}
            </div>

            <span className="sp" />

            <div className="daily-filters" role="group" aria-label="Filtrar por tipo de receta">
              <button
                type="button"
                className={`tag-toggle ${typeFilter === 'all' ? 'active' : ''}`}
                onClick={() => {
                  setTypeFilter('all');
                  setPage(1);
                }}
              >
                Todas ({products.length})
              </button>
              <button
                type="button"
                className={`tag-toggle ${typeFilter === 'base' ? 'active' : ''}`}
                onClick={() => {
                  setTypeFilter('base');
                  setPage(1);
                }}
              >
                Recetas Base ({products.filter(p => p.type === 'base').length})
              </button>
              <button
                type="button"
                className={`tag-toggle ${typeFilter === 'dispatch' ? 'active' : ''}`}
                onClick={() => {
                  setTypeFilter('dispatch');
                  setPage(1);
                }}
              >
                Despacho ({products.filter(p => p.type === 'dispatch').length})
              </button>
            </div>
          </div>
        </search>
      )}

      {error && (
        <div className="general-error" role="alert">
          <IconAlert />
          <span>{error}</span>
        </div>
      )}

      {loading && !loaded ? (
        <PastryLoading
          message="Cargando catálogo de recetas..."
          subtitle="Preparando fórmulas, ingredientes y rendimientos"
        />
      ) : filteredProducts.length === 0 ? (
        <div className="empty-state">
          <div style={{ marginBottom: '0.5rem', color: 'var(--mu)' }}>
            <IconRecipes size={28} />
          </div>
          <p style={{ margin: '0 0 0.35rem', fontWeight: 600, color: 'var(--fg)' }}>
            {query ? 'No hay recetas que coincidan con tu búsqueda' : 'Aún no hay productos registrados'}
          </p>
          <p className="m" style={{ margin: 0, fontSize: '0.875rem' }}>
            {query
              ? 'Intenta con otro nombre o limpia el filtro.'
              : 'Agrega tu primera receta para poder calcular insumos en la orden del día.'}
          </p>
          {!query && canManage && (
            <button type="button" className="pri" style={{ marginTop: '1rem' }} onClick={handleOpenNew}>
              <IconPlus />
              <span>Crear primera receta</span>
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="recipes-grid">
            {paginatedProducts.map(p => {
              let missingIngredients = 0;
              if (inventoryMap.size > 0 || storedStockMap.size > 0) {
                for (const ing of p.ingredients) {
                  const availableQty =
                    ing.source === 'stored_stock' && ing.storedStockId
                      ? storedStockMap.get(ing.storedStockId)?.quantity
                      : ing.itemId
                        ? inventoryMap.get(ing.itemId)?.quantity
                        : undefined;
                  if (availableQty !== undefined && availableQty < ing.quantity) {
                    missingIngredients += 1;
                  }
                }
              }

              const isDispatch = p.type === 'dispatch';

              return (
                <article
                  key={p.id}
                  className={`card recipe-card ${isDispatch ? 'recipe-card--dispatch' : 'recipe-card--base'}`}
                >
                  <div className="recipe-card-eyebrow">
                    <span className={`recipe-type-badge ${isDispatch ? 'is-dispatch' : 'is-base'}`}>
                      {isDispatch ? <IconDispatch size={13} /> : <IconStoredStock size={13} />}
                      <span>{isDispatch ? 'Producto de Despacho' : 'Receta Base'}</span>
                    </span>

                    {!isDispatch && (
                      <span className="recipe-subtag">
                        {p.sellableDirectly ? 'Despacho directo' : 'Base interna'}
                      </span>
                    )}
                  </div>

                  <header className="recipe-card-header">
                    <h3 className="recipe-card-title">
                      <Link
                        to={`/productos/${p.id}`}
                        state={{ fromSearch: currentSearch }}
                        className="card-link"
                      >
                        {p.name}
                      </Link>
                    </h3>

                    {canManage && (
                      <div className="recipe-card-actions">
                        <button
                          type="button"
                          className="sec icon-only"
                          onClick={() => handleOpenEdit(p)}
                          aria-label={`Editar receta ${p.name}`}
                          title="Editar receta"
                        >
                          <IconEdit />
                        </button>
                        <button
                          type="button"
                          className="danger icon-only"
                          onClick={() => setProductToDelete(p)}
                          aria-label={`Eliminar receta ${p.name}`}
                          title="Eliminar receta"
                        >
                          <IconTrash />
                        </button>
                      </div>
                    )}
                  </header>

                  <div className="recipe-card-meta">
                    <span className="b a">
                      Rinde: {p.yieldQuantity.toLocaleString('es-BO')} {p.yieldUnit}
                    </span>
                    {!isDispatch && p.storedStockId && (
                      <span className="chip recipe-meta-chip">
                        En stock:{' '}
                        {(
                          storedStockMap.get(p.storedStockId)?.quantity ??
                          p.storedStock ??
                          0
                        ).toLocaleString('es-BO')}{' '}
                        {p.yieldUnit}
                      </span>
                    )}
                    <span className="chip recipe-meta-chip">
                      {p.ingredients.length}{' '}
                      {p.ingredients.length === 1 ? 'insumo' : 'insumos'}
                    </span>
                    {missingIngredients > 0 && (
                      <span className="b u">
                        <span className="status-dot" aria-hidden="true" />
                        {missingIngredients} sin stock suficiente
                      </span>
                    )}
                  </div>

                  <p className="recipe-card-cta">
                    <span>{isDispatch ? 'Ver armado y despacho' : 'Ver fórmula base'}</span>
                    <IconChevronRight size={15} />
                  </p>
                </article>
              );
            })}
          </div>

          {filteredProducts.length > 9 && (
            <Pagination
              page={safePage}
              totalPages={totalPages}
              totalItems={filteredProducts.length}
              pageSize={pageSize}
              itemLabel="recetas"
              onPageChange={setPage}
              onPageSizeChange={nextSize => {
                setPageSize(nextSize);
                setPage(1);
              }}
              pageSizeOptions={[9, 18, 36]}
            />
          )}
        </>
      )}

      {isModalOpen && canManage && (
        <ProductModal
          product={editingProduct}
          inventoryItems={inventoryItems}
          onClose={() => setIsModalOpen(false)}
          onSave={handleSaveProduct}
        />
      )}

      {productToDelete && (
        <ConfirmModal
          title="Eliminar producto"
          message={`¿Estás seguro de que deseas eliminar permanentemente el producto '${productToDelete.name}' y su receta?`}
          confirmText="Eliminar"
          isDanger
          onConfirm={confirmDeleteProduct}
          onClose={() => setProductToDelete(null)}
        />
      )}
    </div>
  );
};
