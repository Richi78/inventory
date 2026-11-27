import React, { useState, useEffect } from 'react';
import type { ProductDetail, InventoryItem, ProductFormData } from '../types/index.js';
import { useAuth } from '../context/AuthContext.js';
import { api } from '../services/api.js';
import { ProductModal } from './ProductModal.js';
import { ConfirmModal } from './ConfirmModal.js';

interface ProductsViewProps {
  inventoryItems: InventoryItem[];
}

export const ProductsView: React.FC<ProductsViewProps> = ({ inventoryItems }) => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('products:manage');
  const [products, setProducts] = useState<ProductDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
      <div className="bar">
        {canManage && (
          <button className="pri" onClick={handleOpenNew}>
            + Nuevo producto
          </button>
        )}
        <span className="m" style={{ marginLeft: '4px' }}>
          {products.length} producto(s) y recetas registradas
        </span>
      </div>

      {error && <div className="general-error">{error}</div>}

      {loading ? (
        <p className="m">Cargando productos...</p>
      ) : products.length === 0 ? (
        <div className="card">
          <p className="m">Aún no hay productos registrados.</p>
          {canManage && (
            <button className="pri" style={{ marginTop: '8px' }} onClick={handleOpenNew}>
              Crear primera receta
            </button>
          )}
        </div>
      ) : (
        products.map(p => (
          <div key={p.id} className="card">
            <div className="row">
              <b style={{ fontSize: '16px' }}>{p.name}</b>
              <span className="sp" />

              {canManage && (
                <>
                  <button className="sec" onClick={() => handleOpenEdit(p)}>
                    Editar
                  </button>
                  <button className="danger" onClick={() => setProductToDelete(p)}>
                    Eliminar
                  </button>
                </>
              )}
            </div>

            <p className="m" style={{ margin: '4px 0 10px' }}>
              Cada receta rinde: <b>{p.yieldQuantity}</b> {p.yieldUnit}
            </p>

            <p className="m" style={{ fontSize: '13px', margin: '6px 0 4px', fontWeight: 600 }}>
              Ingredientes necesarios por receta:
            </p>
            <ul style={{ margin: 0, paddingLeft: '20px', columns: 2 }}>
              {p.ingredients.map(ing => (
                <li key={ing.id} style={{ fontSize: '14px', marginBottom: '3px' }}>
                  {ing.itemName}: <b>{ing.quantity.toLocaleString('es-BO')}</b> {ing.itemUnit}
                </li>
              ))}
            </ul>
          </div>
        ))
      )}

      {/* Modal para Crear / Editar Receta */}
      {isModalOpen && canManage && (
        <ProductModal
          product={editingProduct}
          inventoryItems={inventoryItems}
          onClose={() => setIsModalOpen(false)}
          onSave={handleSaveProduct}
        />
      )}

      {/* Modal de confirmación para eliminar producto (sin native alerts) */}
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
