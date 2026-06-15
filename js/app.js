const App = (() => {
  const state = {
    currentView: 'normal',
    selectedLocation: null,
    highlightedLocation: null,
    pendingInbound: [],
    searchKeyword: '',
    debounceTimer: null
  };

  const init = () => {
    initDemoData();
    render();
    initEventListeners();
    renderWarningList();
  };

  const initDemoData = () => {
    const racks = StorageManager.getRacks();
    if (racks.length === 0) {
      StorageManager.addRack({ name: 'A01', layers: 5, capacityPerLayer: 100 });
      StorageManager.addRack({ name: 'A02', layers: 5, capacityPerLayer: 100 });
      StorageManager.addRack({ name: 'B01', layers: 4, capacityPerLayer: 80 });
    }
  };

  const render = () => {
    renderRacks();
    renderPendingInbound();
    updateStats();
  };

  const updateStats = () => {
    const racks = StorageManager.getRacks();
    const locations = StorageManager.getLocations();
    const products = StorageManager.getProducts();

    const rackCountEl = document.getElementById('rackCount');
    const locationCountEl = document.getElementById('locationCount');
    const productCountEl = document.getElementById('productCount');

    if (rackCountEl) rackCountEl.textContent = racks.length;
    if (locationCountEl) locationCountEl.textContent = locations.length;
    if (productCountEl) productCountEl.textContent = products.length;
  };

  const renderRacks = () => {
    const racks = StorageManager.getRacks();
    const locations = StorageManager.getLocations();
    const container = document.getElementById('rackGrid');
    container.innerHTML = '';

    const fragment = document.createDocumentFragment();

    racks.forEach(rack => {
      const rackElement = document.createElement('div');
      rackElement.className = 'rack';
      rackElement.dataset.rackId = rack.id;

      const rackHeader = document.createElement('div');
      rackHeader.className = 'rack__header';
      rackHeader.innerHTML = `
        <span class="rack__name">${escapeHtml(rack.name)} 货架</span>
        <div class="rack__actions">
          <button class="btn btn--small btn--danger" data-action="delete-rack" data-rack-id="${rack.id}" title="删除货架">
            ×
          </button>
        </div>
      `;
      rackElement.appendChild(rackHeader);

      const rackLocations = locations
        .filter(l => l.rackId === rack.id)
        .sort((a, b) => b.layer - a.layer);

      const locationsContainer = document.createElement('div');
      locationsContainer.className = 'rack__locations';

      rackLocations.forEach(location => {
        const locationElement = createLocationElement(location);
        locationsContainer.appendChild(locationElement);
      });

      rackElement.appendChild(locationsContainer);
      fragment.appendChild(rackElement);
    });

    if (racks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = `
        <div class="empty-state__icon">📦</div>
        <div class="empty-state__text">还没有货架</div>
        <div class="empty-state__hint">点击"货架管理"添加第一个货架</div>
      `;
      fragment.appendChild(empty);
    }

    container.appendChild(fragment);
  };

  const createLocationElement = (location) => {
    const element = document.createElement('div');
    element.className = 'location';
    element.dataset.locationId = location.id;

    const utilization = StorageManager.getLocationUtilization(location.id);
    const utilInfo = StorageManager.getUtilizationColor(utilization);
    const hasLowStock = StorageManager.hasLowStock(location.id);
    const products = StorageManager.getProductsByLocation(location.id);

    if (state.currentView === 'heatmap') {
      element.style.backgroundColor = utilInfo.color + '33';
      element.style.borderLeftColor = utilInfo.color;
      element.style.borderLeftWidth = '4px';
      element.style.borderLeftStyle = 'solid';
    }

    if (hasLowStock) {
      element.classList.add('location--warning');
    }

    if (state.highlightedLocation === location.id) {
      element.classList.add('location--highlighted');
    }

    const header = document.createElement('div');
    header.className = 'location__header';

    let titleHtml = `<span class="location__name">${escapeHtml(location.name)}</span>`;

    if (state.currentView === 'heatmap') {
      titleHtml += `<span class="location__util" style="color: ${utilInfo.color}">${utilization.toFixed(0)}%</span>`;
    }

    header.innerHTML = titleHtml;
    element.appendChild(header);

    const body = document.createElement('div');
    body.className = 'location__body';

    if (products.length === 0) {
      body.innerHTML = '<div class="location__empty">空货位</div>';
    } else {
      const productList = document.createElement('div');
      productList.className = 'location__products';

      products.slice(0, 3).forEach(product => {
        productList.appendChild(createProductMiniElement(product));
      });

      if (products.length > 3) {
        const more = document.createElement('div');
        more.className = 'location__more';
        more.textContent = `还有 ${products.length - 3} 种...`;
        productList.appendChild(more);
      }

      body.appendChild(productList);
    }

    element.appendChild(body);

    element.addEventListener('click', () => showLocationDetail(location.id));

    DragManager.initDropTarget(element, (data) => {
      handleDropOnLocation(data, location.id);
    });

    return element;
  };

  const createProductMiniElement = (product) => {
    const element = document.createElement('div');
    element.className = 'product-mini';

    if (product.quantity <= product.warnThreshold) {
      element.classList.add('product-mini--warning');
    }

    element.innerHTML = `
      <span class="product-mini__name">${escapeHtml(product.name)}</span>
      <span class="product-mini__qty">${product.quantity}</span>
    `;

    return element;
  };

  const renderPendingInbound = () => {
    const container = document.getElementById('pendingInbound');
    container.innerHTML = '';

    if (state.pendingInbound.length === 0) {
      container.innerHTML = `
        <div class="empty-hint">
          填写上方入库表单，生成待入库卡片
        </div>
      `;
      return;
    }

    state.pendingInbound.forEach((item, index) => {
      const card = DragManager.createDragCard(item);
      card.innerHTML += `
        <button class="drag-card__remove" data-index="${index}" title="移除">×</button>
      `;
      container.appendChild(card);
    });

    container.querySelectorAll('.drag-card__remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const index = parseInt(btn.dataset.index);
        state.pendingInbound.splice(index, 1);
        renderPendingInbound();
      });
    });
  };

  const renderWarningList = () => {
    const container = document.getElementById('warningList');
    const warnings = StorageManager.getLowStockProducts();

    const countBadge = document.querySelector('.sidebar__badge');
    if (countBadge) {
      countBadge.textContent = warnings.length;
      countBadge.style.display = warnings.length > 0 ? 'inline-block' : 'none';
    }

    container.innerHTML = '';

    if (warnings.length === 0) {
      container.innerHTML = `
        <div class="warning-empty">
          <div class="warning-empty__icon">✓</div>
          <div class="warning-empty__text">暂无库存预警</div>
        </div>
      `;
      return;
    }

    warnings.forEach(product => {
      const item = document.createElement('div');
      item.className = 'warning-item';
      item.innerHTML = `
        <div class="warning-item__header">
          <span class="warning-item__name">${escapeHtml(product.name)}</span>
          <span class="warning-item__qty">${product.quantity}</span>
        </div>
        <div class="warning-item__location">
          📍 ${escapeHtml(product.locationName)}
        </div>
      `;

      item.addEventListener('click', () => {
        highlightLocation(product.locationId);
        showLocationDetail(product.locationId);
      });

      container.appendChild(item);
    });
  };

  const showLocationDetail = (locationId) => {
    state.selectedLocation = locationId;
    const location = StorageManager.getLocationById(locationId);
    const products = StorageManager.getProductsByLocation(locationId);
    const utilization = StorageManager.getLocationUtilization(locationId);
    const utilInfo = StorageManager.getUtilizationColor(utilization);

    const container = document.getElementById('locationDetail');
    container.innerHTML = `
      <div class="detail__header">
        <h3>${escapeHtml(location.name)}</h3>
        <span class="detail__util" style="color: ${utilInfo.color}">
          利用率 ${utilization.toFixed(1)}% · ${utilInfo.label}
        </span>
      </div>
      <div class="detail__info">
        <div>容量：${location.capacity} 件</div>
        <div>产品种类：${products.length} 种</div>
      </div>
      <div class="detail__products">
        <h4>库存产品</h4>
        ${products.length === 0 ? '<div class="detail__empty">暂无产品</div>' : ''}
        <div class="detail__product-list">
          ${products.map(p => `
            <div class="detail-product ${p.quantity <= p.warnThreshold ? 'detail-product--warning' : ''}">
              <div class="detail-product__info">
                <div class="detail-product__name">${escapeHtml(p.name)}</div>
                ${p.spec ? `<div class="detail-product__spec">${escapeHtml(p.spec)}</div>` : ''}
                <div class="detail-product__stock">
                  库存：<strong>${p.quantity}</strong>
                  / 预警：${p.warnThreshold}
                </div>
              </div>
              <div class="detail-product__actions">
                <button class="btn btn--small btn--primary" data-action="outbound" data-product-id="${p.id}">
                  出库
                </button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    container.querySelectorAll('[data-action="outbound"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const productId = btn.dataset.productId;
        showOutboundModal(productId);
      });
    });

    container.style.display = 'block';
  };

  const hideLocationDetail = () => {
    state.selectedLocation = null;
    document.getElementById('locationDetail').style.display = 'none';
  };

  const highlightLocation = (locationId) => {
    state.highlightedLocation = locationId;
    renderRacks();

    const element = document.querySelector(`[data-location-id="${locationId}"]`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    setTimeout(() => {
      state.highlightedLocation = null;
      renderRacks();
    }, 3000);
  };

  const handleDropOnLocation = (data, locationId) => {
    const result = StorageManager.addProduct(data, locationId);

    if (result.success) {
      const pendingIndex = state.pendingInbound.findIndex(
        p => p.name === data.name && p.spec === data.spec && p.quantity === data.quantity
      );
      if (pendingIndex > -1) {
        state.pendingInbound.splice(pendingIndex, 1);
      }

      render();
      renderWarningList();
      if (state.selectedLocation === locationId) {
        showLocationDetail(locationId);
      }
      showToast('入库成功！', 'success');
    } else {
      showToast(result.message, 'error');
    }
  };

  const addToPendingInbound = (productData) => {
    if (!productData.name || !productData.name.trim()) {
      showToast('请输入产品名称', 'error');
      return;
    }
    if (!productData.quantity || productData.quantity <= 0) {
      showToast('请输入有效数量', 'error');
      return;
    }

    state.pendingInbound.push({
      name: productData.name.trim(),
      spec: productData.spec ? productData.spec.trim() : '',
      quantity: parseInt(productData.quantity),
      warnThreshold: parseInt(productData.warnThreshold) || 5
    });

    renderPendingInbound();
    showToast('已添加到待入库列表，拖拽卡片到货位完成入库', 'success');
  };

  const showOutboundModal = (productId) => {
    const product = StorageManager.getProducts().find(p => p.id === productId);
    if (!product) return;

    const location = StorageManager.getLocationById(product.locationId);

    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal__header">
          <h3>产品出库</h3>
          <button class="modal__close" data-action="close">×</button>
        </div>
        <div class="modal__body">
          <div class="form-group">
            <label>产品名称</label>
            <div class="form-value">${escapeHtml(product.name)}</div>
          </div>
          ${product.spec ? `
            <div class="form-group">
              <label>规格型号</label>
              <div class="form-value">${escapeHtml(product.spec)}</div>
            </div>
          ` : ''}
          <div class="form-group">
            <label>所在货位</label>
            <div class="form-value">${escapeHtml(location.name)}</div>
          </div>
          <div class="form-group">
            <label>当前库存</label>
            <div class="form-value">${product.quantity} 件</div>
          </div>
          <div class="form-group">
            <label>出库数量 *</label>
            <input type="number" id="outboundQty" class="input" min="1" max="${product.quantity}" value="${product.quantity}" placeholder="请输入出库数量">
          </div>
        </div>
        <div class="modal__footer">
          <button class="btn btn--default" data-action="close">取消</button>
          <button class="btn btn--primary" data-action="confirm">确认出库</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelectorAll('[data-action="close"]').forEach(btn => {
      btn.addEventListener('click', () => modal.remove());
    });

    modal.querySelector('[data-action="confirm"]').addEventListener('click', () => {
      const qty = parseInt(document.getElementById('outboundQty').value);
      if (qty <= 0 || qty > product.quantity) {
        showToast('请输入有效的出库数量', 'error');
        return;
      }

      const result = StorageManager.removeProduct(productId, qty);
      if (result.success) {
        render();
        renderWarningList();
        if (state.selectedLocation) {
          showLocationDetail(state.selectedLocation);
        }
        showToast(`出库成功！已出库 ${qty} 件`, 'success');
        modal.remove();
      } else {
        showToast(result.message, 'error');
      }
    });

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
  };

  const showRackModal = () => {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal__header">
          <h3>新增货架</h3>
          <button class="modal__close" data-action="close">×</button>
        </div>
        <div class="modal__body">
          <div class="form-group">
            <label>货架名称 *</label>
            <input type="text" id="rackName" class="input" placeholder="例如：A01" maxlength="10">
          </div>
          <div class="form-group">
            <label>货架层数 *</label>
            <input type="number" id="rackLayers" class="input" min="1" max="20" value="5" placeholder="1-20">
          </div>
          <div class="form-group">
            <label>每层容量（件）*</label>
            <input type="number" id="rackCapacity" class="input" min="10" max="1000" value="100" placeholder="10-1000">
          </div>
        </div>
        <div class="modal__footer">
          <button class="btn btn--default" data-action="close">取消</button>
          <button class="btn btn--primary" data-action="confirm">确认添加</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelectorAll('[data-action="close"]').forEach(btn => {
      btn.addEventListener('click', () => modal.remove());
    });

    modal.querySelector('[data-action="confirm"]').addEventListener('click', () => {
      const name = document.getElementById('rackName').value.trim();
      const layers = parseInt(document.getElementById('rackLayers').value);
      const capacity = parseInt(document.getElementById('rackCapacity').value);

      if (!name) {
        showToast('请输入货架名称', 'error');
        return;
      }
      if (!layers || layers < 1 || layers > 20) {
        showToast('层数需在 1-20 之间', 'error');
        return;
      }
      if (!capacity || capacity < 10 || capacity > 1000) {
        showToast('容量需在 10-1000 之间', 'error');
        return;
      }

      StorageManager.addRack({ name, layers, capacityPerLayer: capacity });
      render();
      showToast('货架添加成功！', 'success');
      modal.remove();
    });

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
  };

  const handleSearch = (keyword) => {
    clearTimeout(state.debounceTimer);
    state.debounceTimer = setTimeout(() => {
      state.searchKeyword = keyword;
      renderSearchResults(keyword);
    }, 200);
  };

  const renderSearchResults = (keyword) => {
    const container = document.getElementById('searchResults');
    const results = StorageManager.searchProducts(keyword);

    if (!keyword || keyword.trim() === '') {
      container.innerHTML = `
        <div class="search-hint">
          输入产品名称搜索，快速定位货位
        </div>
      `;
      return;
    }

    if (results.length === 0) {
      container.innerHTML = `
        <div class="search-empty">
          未找到包含 "<strong>${escapeHtml(keyword)}</strong>" 的产品
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="search-count">找到 ${results.length} 个结果</div>
      ${results.map(p => `
        <div class="search-result" data-location-id="${p.locationId}" data-product-id="${p.id}">
          <div class="search-result__name">${escapeHtml(p.name)}</div>
          ${p.spec ? `<div class="search-result__spec">${escapeHtml(p.spec)}</div>` : ''}
          <div class="search-result__info">
            <span class="search-result__location">📍 ${escapeHtml(p.locationName)}</span>
            <span class="search-result__qty ${p.quantity <= p.warnThreshold ? 'search-result__qty--warning' : ''}">
              库存：${p.quantity}
            </span>
          </div>
        </div>
      `).join('')}
    `;

    container.querySelectorAll('.search-result').forEach(item => {
      item.addEventListener('click', () => {
        const locationId = item.dataset.locationId;
        const productId = item.dataset.productId;
        highlightLocation(locationId);
        showLocationDetail(locationId);
        setTimeout(() => {
          showOutboundModal(productId);
        }, 500);
      });
    });
  };

  const toggleHeatmap = () => {
    state.currentView = state.currentView === 'normal' ? 'heatmap' : 'normal';
    const btn = document.getElementById('toggleHeatmap');
    btn.innerHTML = state.currentView === 'heatmap'
      ? '<span class="btn__icon">👁</span> 普通视图'
      : '<span class="btn__icon">🔥</span> 热力图';
    btn.classList.toggle('btn--active', state.currentView === 'heatmap');
    render();
  };

  const deleteRack = (rackId) => {
    if (!confirm('确定要删除这个货架吗？')) return;

    const result = StorageManager.deleteRack(rackId);
    if (result.success) {
      render();
      showToast('货架已删除', 'success');
    } else {
      showToast(result.message, 'error');
    }
  };

  const showToast = (message, type = 'info') => {
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => toast.classList.add('toast--show'), 10);
    setTimeout(() => {
      toast.classList.remove('toast--show');
      setTimeout(() => toast.remove(), 300);
    }, 2500);
  };

  const escapeHtml = (text) => {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  };

  const initEventListeners = () => {
    document.getElementById('inboundForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const formData = new FormData(e.target);
      addToPendingInbound({
        name: formData.get('productName'),
        spec: formData.get('productSpec'),
        quantity: formData.get('productQty'),
        warnThreshold: formData.get('warnThreshold')
      });
      e.target.reset();
    });

    document.getElementById('searchInput').addEventListener('input', (e) => {
      handleSearch(e.target.value);
    });

    document.getElementById('toggleHeatmap').addEventListener('click', toggleHeatmap);

    document.getElementById('addRackBtn').addEventListener('click', showRackModal);

    document.getElementById('exportPrintBtn').addEventListener('click', () => {
      ExportManager.exportToPrint();
    });

    document.getElementById('exportCsvBtn').addEventListener('click', () => {
      ExportManager.exportToCSV();
    });

    document.getElementById('closeDetailBtn').addEventListener('click', hideLocationDetail);

    document.addEventListener('click', (e) => {
      const deleteBtn = e.target.closest('[data-action="delete-rack"]');
      if (deleteBtn) {
        const rackId = deleteBtn.dataset.rackId;
        deleteRack(rackId);
      }
    });
  };

  return {
    init,
    render
  };
})();

document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
