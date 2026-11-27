import { useEffect, useRef } from 'react';

/**
 * Hook para manejar el cierre de modales de forma segura.
 *
 * Evita el problema clásico donde el usuario selecciona texto dentro del modal
 * con el ratón y suelta el clic fuera (sobre el fondo oscuro), lo que provocaba
 * que el evento 'click' del navegador se disparara sobre el overlay y cerrara el modal.
 *
 * Solo cierra si tanto mousedown como mouseup ocurrieron sobre el overlay (backdrop).
 * También permite cerrar con la tecla 'Escape'.
 */
export function useModalBackdrop(onClose: () => void) {
  const isMouseDownOnBackdrop = useRef(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    isMouseDownOnBackdrop.current = e.target === e.currentTarget;
  };

  const onMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isMouseDownOnBackdrop.current && e.target === e.currentTarget) {
      onClose();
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
