import { useEffect } from 'react';

export const useFormNavigation = (containerRef: React.RefObject<HTMLElement>) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement;
      
      // Do not interfere with textareas, selects, or elements that naturally use arrow keys
      if (!activeEl) return;
      if (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT') {
        return;
      }

      const { key } = e;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) {
        if (!containerRef.current) return;
        
        // Find all focusable elements in the container
        const focusableElements = containerRef.current.querySelectorAll(
          'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])'
        );
        const focusable = Array.from(focusableElements) as HTMLElement[];
        
        const index = focusable.indexOf(activeEl);
        if (index > -1) {
          let nextIndex = index;
          
          const isTextInput = activeEl instanceof HTMLInputElement && 
            ['text', 'email', 'password', 'search', 'tel', 'url', ''].includes(activeEl.type);
            
          if (key === 'ArrowDown' || key === 'ArrowRight') {
            if (isTextInput && key === 'ArrowRight') {
               const inputEl = activeEl as HTMLInputElement;
               // Only navigate if cursor is at the end
               try {
                 if (inputEl.selectionEnd !== null && inputEl.selectionEnd !== inputEl.value.length) {
                     return; 
                 }
               } catch (err) {
                 // Some input types might throw when accessing selectionStart/End
               }
            }
            nextIndex = index + 1;
          } else if (key === 'ArrowUp' || key === 'ArrowLeft') {
            if (isTextInput && key === 'ArrowLeft') {
               const inputEl = activeEl as HTMLInputElement;
               // Only navigate if cursor is at the beginning
               try {
                 if (inputEl.selectionStart !== null && inputEl.selectionStart !== 0) {
                     return;
                 }
               } catch (err) {
                 // handle potential errors
               }
            }
            nextIndex = index - 1;
          }
          
          if (nextIndex >= 0 && nextIndex < focusable.length && nextIndex !== index) {
            e.preventDefault();
            focusable[nextIndex].focus();
          }
        }
      }
    };

    const container = containerRef.current;
    if (container) {
      container.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      if (container) {
        container.removeEventListener('keydown', handleKeyDown);
      }
    };
  }, [containerRef]);
};
