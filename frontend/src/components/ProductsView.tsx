import React, { useState, useEffect, useMemo } from 'react';
import type { ProductDetail, InventoryItem, ProductFormData } from '../types/index.js';
import { useAuth } from '../context/AuthContext.js';
import { api } from '../services/api.js';
import { ProductModal } from './ProductModal.js';
import { ConfirmModal } from './ConfirmModal.js';
import { Pagination } from './Pagination.js';
import { PastryLoading } from './PastryLoading.js';
import { IconPlus, IconEdit, IconTrash, IconSearch, IconAlert, IconRecipes, IconClose } from './Icons.js';

interface ProductsViewProps {
  inventoryItems: InventoryItem[];
}

export const ProductsView: React.FC<ProductsViewProps> = ({ inventoryItems }) => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('products:manage');
  const [products, setProducts] = useState<ProductDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(9);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductDetail | null>(null);
  const [productToDelete, setProductToDelete] = useState<ProductDetail | null>(null);

  const fetchProducts = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.products.getAll();
      setProducts(data);
    } catch (err: any) {
      setError(err.message || 'Error al cargar productos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return products;
    return products.filter(
      p =>
        p.name.toLowerCase().includes(q) ||
        p.ingredients.some(ing => ing.itemName.toLowerCase().includes(q))
    );
  }, [products, query]);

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
    await api.products.delete(productToDelete.id);
    fetchProducts();
  };

  const handleSaveProduct = async (data: ProductFormData) => {
    if (editingProduct) {
      await api.products.update(editingProduct.id, data);
    } else {
      await api.products.create(data);
    }
    fetchProducts();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Productos y Recetas</h1>
          <p className="page-header-subtitle">
            {products.length} receta(s) configuradas con sus fórmulas de insumos y rendimientos.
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
          </div>
        </search>
      )}

      {error && (
        <div className="general-error" role="alert">
          <IconAlert />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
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
            {paginatedProducts.map(p => (
            <article key={p.id} className="card">
              <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: '0 0 0.3rem', fontSize: '1.05rem' }}>{p.name}</h3>
                  <span className="b a" style={{ fontSize: '0.75rem' }}>
                    Rinde: {p.yieldQuantity.toLocaleString('es-BO')} {p.yieldUnit}
                  </span>
                </div>

                {canManage && (
                  <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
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

              <div
                style={{
                  borderTop: '1px solid var(--bd)',
                  paddingTop: '0.65rem',
                  marginTop: '0.15rem',
                  flex: 1
                }}
              >
                <div
                  className="m"
                  style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.45rem' }}
                >
                  Insumos por receta ({p.ingredients.length})
                </div>

                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {p.ingredients.map(ing => (
                    <li
                      key={ing.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '0.875rem',
                        padding: '0.25rem 0.5rem',
                        borderRadius: '6px',
                        background: 'var(--bg-subtle)'
                      }}
                    >
                      <span>{ing.itemName}</span>
                      <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                        {ing.quantity.toLocaleString('es-BO')}{' '}
                        <span className="m" style={{ fontWeight: 400 }}>{ing.itemUnit}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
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
              pageSizeOptions={[9, 18, 30]}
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
