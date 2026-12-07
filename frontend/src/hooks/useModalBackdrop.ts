import { useEffect, useId, useRef } from 'react';

const modalStack: Array<{ id: string; close: () => void }> = [];

/**
 * Hook para manejar el cierre de modales de forma segura.
 *
 * Evita el problema clásico donde el usuario selecciona texto dentro del modal
 * con el ratón y suelta el clic fuera (sobre el fondo oscuro), lo que provocaba
 * que el evento 'click' del navegador se disparara sobre el overlay y cerrara el modal.
 *
 * Solo cierra si tanto mousedown como mouseup ocurrieron sobre el overlay (backdrop).
 * También permite cerrar únicamente el modal superior con la tecla 'Escape' (respetando
 * eventos ya interceptados por controles internos como SearchableSelect).
 */
export function useModalBackdrop(onClose: () => void) {
  const isMouseDownOnBackdrop = useRef(false);
  const modalId = useId();
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const entry = {
      id: modalId,
      close: () => onCloseRef.current()
    };
    modalStack.push(entry);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) {
        return;
      }
      const top = modalStack[modalStack.length - 1];
      if (top && top.id === modalId) {
        e.preventDefault();
        top.close();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const idx = modalStack.findIndex(item => item.id === modalId);
      if (idx !== -1) {
        modalStack.splice(idx, 1);
      }
    };
  }, [modalId]);

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    isMouseDownOnBackdrop.current = e.target === e.currentTarget;
  };

  const onMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isMouseDownOnBackdrop.current && e.target === e.currentTarget) {
      onCloseRef.current();
    }
    isMouseDownOnBackdrop.current = false;
  };

  return {
    backdropProps: {
      onMouseDown,
      onMouseUp
    }
  };
}
