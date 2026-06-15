const DragManager = (() => {
  let draggedData = null;

  const initDragSource = (element, data) => {
    element.setAttribute('draggable', 'true');
    element.classList.add('drag-source');

    element.addEventListener('dragstart', (e) => {
      draggedData = data;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', JSON.stringify(data));
      element.classList.add('dragging');
      
      setTimeout(() => {
        element.classList.add('drag-ghost');
      }, 0);
    });

    element.addEventListener('dragend', (e) => {
      element.classList.remove('dragging', 'drag-ghost');
      draggedData = null;
      
      document.querySelectorAll('.drop-target').forEach(el => {
        el.classList.remove('drag-over');
      });
    });
  };

  const initDropTarget = (element, onDrop) => {
    element.classList.add('drop-target');

    element.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      element.classList.add('drag-over');
    });

    element.addEventListener('dragenter', (e) => {
      e.preventDefault();
      element.classList.add('drag-over');
    });

    element.addEventListener('dragleave', (e) => {
      if (!element.contains(e.relatedTarget)) {
        element.classList.remove('drag-over');
      }
    });

    element.addEventListener('drop', (e) => {
      e.preventDefault();
      element.classList.remove('drag-over');

      let data;
      try {
        const transferData = e.dataTransfer.getData('text/plain');
        data = transferData ? JSON.parse(transferData) : draggedData;
      } catch (err) {
        data = draggedData;
      }

      if (data && typeof onDrop === 'function') {
        onDrop(data, element);
      }
    });
  };

  const createDragCard = (productData) => {
    const card = document.createElement('div');
    card.className = 'drag-card';
    card.innerHTML = `
      <div class="drag-card__name">${escapeHtml(productData.name)}</div>
      ${productData.spec ? `<div class="drag-card__spec">${escapeHtml(productData.spec)}</div>` : ''}
      <div class="drag-card__qty">数量: ${productData.quantity}</div>
    `;

    initDragSource(card, productData);
    return card;
  };

  const escapeHtml = (text) => {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  };

  return {
    initDragSource,
    initDropTarget,
    createDragCard,
    getDraggedData: () => draggedData
  };
})();
