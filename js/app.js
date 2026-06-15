const App = (() => {
  const state = {
    currentView: 'normal',
    selectedLocation: null,
    highlightedLocation: null,
    pendingInbound: [],
    searchKeyword: '',
    debounceTimer: null,
    viewFilter: 'all'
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
    let racks = StorageManager.getRacks();
    const locations = StorageManager.getLocations();
    const container = document.getElementById('rackGrid');
    container.innerHTML = '';

    if (state.viewFilter !== 'all') {
      racks = racks.filter(r => StorageManager.getRackStatus(r.id) === state.viewFilter);
    }

    const fragment = document.createDocumentFragment();

    racks.forEach(rack => {
      const rackElement = document.createElement('div');
      rackElement.className = 'rack';
      rackElement.dataset.rackId = rack.id;

      const rackStatus = StorageManager.getRackStatus(rack.id);
      const rackUtil = StorageManager.getRackUtilization(rack.id);
      const utilInfo = StorageManager.getUtilizationColor(rackUtil);

      const statusBadge = {
        full: { class: 'rack-status--full', label: '满仓', color: '#ef4444' },
        empty: { class: 'rack-status--empty', label: '空仓', color: '#10b981' },
        lowstock: { class: 'rack-status--lowstock', label: '预警', color: '#dc2626' },
        normal: { class: 'rack-status--normal', label: '正常', color: utilInfo.color }
      }[rackStatus];

      const rackHeader = document.createElement('div');
      rackHeader.className = 'rack__header';
      rackHeader.innerHTML = `
        <div class="rack__title">
          <span class="rack__name">${escapeHtml(rack.name)} 货架</span>
          <span class="rack-status ${statusBadge.class}" style="background: ${statusBadge.color}">
            ${statusBadge.label} ${rackUtil.toFixed(0)}%
          </span>
        </div>
        <div class="rack__actions">
          <button class="btn btn--small rack__action-btn" data-action="edit-rack" data-rack-id="${rack.id}" title="编辑货架">
            ✏️
          </button>
          <button class="btn btn--small btn--danger rack__action-btn" data-action="delete-rack" data-rack-id="${rack.id}" title="删除货架">
            ×
          </button>
        </div>
      `;
      rackElement.appendChild(rackHeader);

      if (state.currentView === 'heatmap') {
        const rackBar = document.createElement('div');
        rackBar.className = 'rack-util-bar';
        rackBar.innerHTML = `
          <div class="rack-util-bar__fill" style="width: ${rackUtil}%; background: ${utilInfo.color}"></div>
        `;
        rackElement.appendChild(rackBar);
      }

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
      const msg = state.viewFilter === 'all' 
        ? '还没有货架'
        : { full: '没有接近满仓的货架', empty: '没有接近空仓的货架', lowstock: '没有低库存的货架' }[state.viewFilter];
      const hint = state.viewFilter === 'all'
        ? '点击"货架管理"添加第一个货架'
        : '试试切换其他筛选条件';
      empty.innerHTML = `
        <div class="empty-state__icon">📦</div>
        <div class="empty-state__text">${msg}</div>
        <div class="empty-state__hint">${hint}</div>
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

    const panelEl = document.getElementById('locationDetail');
    const detailContainer = panelEl.querySelector('.detail');

    detailContainer.innerHTML = `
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
                <button class="btn btn--small btn--primary" data-action="outbound" data-product-id="${p.id}" title="出库">
                  出库
                </button>
                <button class="btn btn--small btn--accent" data-action="transfer" data-product-id="${p.id}" title="调拨">
                  调拨
                </button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    detailContainer.querySelectorAll('[data-action="outbound"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const productId = btn.dataset.productId;
        showOutboundModal(productId);
      });
    });

    detailContainer.querySelectorAll('[data-action="transfer"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const productId = btn.dataset.productId;
        showTransferModal(productId);
      });
    });

    panelEl.style.display = 'block';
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

  const showTransferModal = (productId) => {
    const product = StorageManager.getProducts().find(p => p.id === productId);
    if (!product) return;

    const sourceLocation = StorageManager.getLocationById(product.locationId);
    const allLocations = StorageManager.getLocations();
    const targetOptions = allLocations
      .filter(l => l.id !== product.locationId)
      .map(l => `<option value="${l.id}">${escapeHtml(l.name)}</option>`)
      .join('');

    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal__header">
          <h3>库内调拨</h3>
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
            <label>原货位</label>
            <div class="form-value" style="color: var(--color-danger)">${escapeHtml(sourceLocation.name)}</div>
          </div>
          <div class="form-group">
            <label>当前库存</label>
            <div class="form-value">${product.quantity} 件</div>
          </div>
          <div class="form-group">
            <label>目标货位 *</label>
            <select id="targetLocation" class="input">
              ${targetOptions}
            </select>
          </div>
          <div class="form-group">
            <label>调拨数量 *</label>
            <div style="display: flex; gap: 8px; align-items: center;">
              <input type="number" id="transferQty" class="input" min="1" max="${product.quantity}" value="${product.quantity}" placeholder="请输入调拨数量">
              <button type="button" class="btn btn--small" id="fillAllBtn" style="white-space: nowrap;">全部</button>
            </div>
          </div>
        </div>
        <div class="modal__footer">
          <button class="btn btn--default" data-action="close">取消</button>
          <button class="btn btn--primary" data-action="confirm">确认调拨</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const targetLocationEl = modal.querySelector('#targetLocation');
    const transferQtyEl = modal.querySelector('#transferQty');
    const fillAllBtn = modal.querySelector('#fillAllBtn');

    if (fillAllBtn) {
      fillAllBtn.addEventListener('click', () => {
        transferQtyEl.value = product.quantity;
      });
    }

    modal.querySelectorAll('[data-action="close"]').forEach(btn => {
      btn.addEventListener('click', () => modal.remove());
    });

    modal.querySelector('[data-action="confirm"]').addEventListener('click', () => {
      const targetLocationId = targetLocationEl.value;
      const qty = parseInt(transferQtyEl.value);

      if (!targetLocationId) {
        showToast('请选择目标货位', 'error');
        return;
      }
      if (qty <= 0 || qty > product.quantity) {
        showToast('请输入有效的调拨数量', 'error');
        return;
      }

      const result = StorageManager.transferProduct(productId, targetLocationId, qty);
      if (result.success) {
        render();
        renderWarningList();
        if (state.selectedLocation) {
          showLocationDetail(state.selectedLocation);
        }
        const targetLoc = StorageManager.getLocationById(targetLocationId);
        showToast(`调拨成功！${qty} 件已调至 ${targetLoc.name}`, 'success');
        modal.remove();
      } else {
        showToast(result.message, 'error');
      }
    });

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
  };

  const showRackModal = (rackId = null) => {
    const isEdit = !!rackId;
    let rack = null;
    if (isEdit) {
      rack = StorageManager.getRacks().find(r => r.id === rackId);
      if (!rack) return;
    }

    const suggestedName = isEdit ? rack.name : StorageManager.generateRackName();

    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal">
        <div class="modal__header">
          <h3>${isEdit ? '编辑货架' : '新增货架'}</h3>
          <button class="modal__close" data-action="close">×</button>
        </div>
        <div class="modal__body">
          <div class="form-group">
            <label>货架名称 * ${!isEdit ? '<span style="color: var(--color-text-muted); font-weight: normal; font-size: 12px;">（已自动填写不重复的编号，可修改）</span>' : ''}</label>
            <input type="text" id="rackName" class="input" value="${escapeHtml(suggestedName)}" maxlength="10" placeholder="例如：A01">
          </div>
          <div class="form-group">
            <label>货架层数 * <span style="color: var(--color-text-muted); font-weight: normal; font-size: 12px;">（1-20层）</span></label>
            <input type="number" id="rackLayers" class="input" min="1" max="20" value="${isEdit ? rack.layers : 5}" placeholder="1-20">
          </div>
          <div class="form-group">
            <label>每层容量（件）* <span style="color: var(--color-text-muted); font-weight: normal; font-size: 12px;">（10-1000件）</span></label>
            <input type="number" id="rackCapacity" class="input" min="10" max="1000" value="${isEdit ? rack.capacityPerLayer : 100}" placeholder="10-1000">
          </div>
          ${isEdit ? `
            <div class="form-tip" style="padding: 10px 12px; background: #fffbeb; border-left: 3px solid #f59e0b; border-radius: 6px; font-size: 12px; color: #92400e;">
              ⚠️ 修改名称会自动更新所有货位名称和库存关联；<br>
              ⚠️ 增加层数会自动新增空货位；<br>
              ⚠️ 减少层数时，被删除层需先清空库存。
            </div>
          ` : ''}
        </div>
        <div class="modal__footer">
          <button class="btn btn--default" data-action="close">取消</button>
          <button class="btn btn--primary" data-action="confirm">${isEdit ? '保存修改' : '确认添加'}</button>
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

      let result;
      if (isEdit) {
        result = StorageManager.editRack(rackId, { name, layers, capacityPerLayer: capacity });
      } else {
        result = StorageManager.addRack({ name, layers, capacityPerLayer: capacity });
      }

      if (result.success) {
        render();
        renderWarningList();
        showToast(isEdit ? '货架修改成功！' : '货架添加成功！', 'success');
        modal.remove();
      } else {
        showToast(result.message, 'error');
      }
    });

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
  };

  const showRackManager = () => {
    const racks = StorageManager.getRacks();
    const locations = StorageManager.getLocations();
    const products = StorageManager.getProducts();

    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal modal--large">
        <div class="modal__header">
          <h3>货架管理</h3>
          <button class="modal__close" data-action="close">×</button>
        </div>
        <div class="modal__body">
          <div style="margin-bottom: 16px;">
            <button class="btn btn--accent" id="addNewRackBtn">
              <span class="btn__icon">➕</span> 新增货架
            </button>
          </div>
          <div class="rack-manager-list">
            ${racks.length === 0 ? '<div class="empty-hint">还没有货架，点击上方按钮新增</div>' : ''}
            ${racks.map(r => {
              const rackLocations = locations.filter(l => l.rackId === r.id);
              const rackProductCount = rackLocations.reduce((sum, l) => {
                return sum + products.filter(p => p.locationId === l.id).reduce((s, p) => s + p.quantity, 0);
              }, 0);
              const util = StorageManager.getRackUtilization(r.id).toFixed(1);
              return `
                <div class="rack-manager-item">
                  <div class="rack-manager-item__main">
                    <div class="rack-manager-item__name">${escapeHtml(r.name)} 货架</div>
                    <div class="rack-manager-item__meta">
                      <span>${r.layers} 层</span>
                      <span>${r.capacityPerLayer}件/层</span>
                      <span>库存 ${rackProductCount} 件</span>
                      <span>利用率 ${util}%</span>
                    </div>
                  </div>
                  <div class="rack-manager-item__actions">
                    <button class="btn btn--small rack-manager-item__edit" data-rack-id="${r.id}">
                      ✏️ 编辑
                    </button>
                    <button class="btn btn--small btn--danger rack-manager-item__delete" data-rack-id="${r.id}">
                      🗑️ 删除
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
        <div class="modal__footer">
          <button class="btn btn--default" data-action="close">关闭</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelectorAll('[data-action="close"]').forEach(btn => {
      btn.addEventListener('click', () => modal.remove());
    });

    modal.querySelector('#addNewRackBtn').addEventListener('click', () => {
      modal.remove();
      showRackModal();
    });

    modal.querySelectorAll('.rack-manager-item__edit').forEach(btn => {
      btn.addEventListener('click', () => {
        const rackId = btn.dataset.rackId;
        modal.remove();
        showRackModal(rackId);
      });
    });

    modal.querySelectorAll('.rack-manager-item__delete').forEach(btn => {
      btn.addEventListener('click', () => {
        const rackId = btn.dataset.rackId;
        deleteRack(rackId);
      });
    });

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
  };

  const showTransferHistory = () => {
    const records = StorageManager.getTransferRecords();

    const formatDate = (ts) => {
      const d = new Date(ts);
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;
    };

    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal modal--large">
        <div class="modal__header">
          <h3>调拨历史记录</h3>
          <button class="modal__close" data-action="close">×</button>
        </div>
        <div class="modal__body">
          ${records.length === 0 ? '<div class="empty-hint">暂无调拨记录</div>' : `
            <div class="transfer-history">
              <div class="transfer-history__header">
                <span>时间</span>
                <span>产品</span>
                <span>数量</span>
                <span>原货位</span>
                <span>→</span>
                <span>目标货位</span>
              </div>
              ${records.map(r => `
                <div class="transfer-history__row">
                  <span class="transfer-history__time">${formatDate(r.createdAt)}</span>
                  <span class="transfer-history__product">
                    <div>${escapeHtml(r.productName)}</div>
                    ${r.spec ? `<small style="color: var(--color-text-muted)">${escapeHtml(r.spec)}</small>` : ''}
                  </span>
                  <span class="transfer-history__qty">${r.quantity}</span>
                  <span class="transfer-history__source">${escapeHtml(r.sourceLocationName)}</span>
                  <span>→</span>
                  <span class="transfer-history__target">${escapeHtml(r.targetLocationName)}</span>
                </div>
              `).join('')}
            </div>
          `}
        </div>
        <div class="modal__footer">
          <button class="btn btn--default" data-action="close">关闭</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelectorAll('[data-action="close"]').forEach(btn => {
      btn.addEventListener('click', () => modal.remove());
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

  const setViewFilter = (filter) => {
    state.viewFilter = filter;
    document.querySelectorAll('#viewFilter .filter-btn').forEach(btn => {
      btn.classList.toggle('filter-btn--active', btn.dataset.filter === filter);
    });
    render();
  };

  const deleteRack = (rackId) => {
    if (!confirm('确定要删除这个货架吗？')) return;

    const result = StorageManager.deleteRack(rackId);
    if (result.success) {
      render();
      renderWarningList();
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

    document.querySelectorAll('#viewFilter .filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        setViewFilter(btn.dataset.filter);
      });
    });

    document.getElementById('addRackBtn').addEventListener('click', showRackManager);

    document.getElementById('exportPrintBtn').addEventListener('click', () => {
      ExportManager.exportToPrint();
    });

    document.getElementById('exportCsvBtn').addEventListener('click', () => {
      ExportManager.exportToCSV();
    });

    document.getElementById('viewTransferBtn').addEventListener('click', showTransferHistory);

    document.getElementById('closeDetailBtn').addEventListener('click', hideLocationDetail);

    document.addEventListener('click', (e) => {
      const deleteBtn = e.target.closest('[data-action="delete-rack"]');
      if (deleteBtn) {
        e.stopPropagation();
        const rackId = deleteBtn.dataset.rackId;
        deleteRack(rackId);
      }

      const editBtn = e.target.closest('[data-action="edit-rack"]');
      if (editBtn) {
        e.stopPropagation();
        const rackId = editBtn.dataset.rackId;
        showRackModal(rackId);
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
