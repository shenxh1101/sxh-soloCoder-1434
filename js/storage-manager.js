const StorageManager = (() => {
  const generateRackName = () => {
    const racks = Storage.loadData(Storage.KEYS.RACKS, []);
    const existingNames = racks.map(r => r.name);
    
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let li = 0; li < letters.length; li++) {
      for (let num = 1; num <= 99; num++) {
        const candidate = `${letters[li]}${String(num).padStart(2, '0')}`;
        if (!existingNames.includes(candidate)) {
          return candidate;
        }
      }
    }
    return `RACK${Date.now().toString().slice(-4)}`;
  };

  const checkRackNameExists = (name, excludeId = null) => {
    const racks = Storage.loadData(Storage.KEYS.RACKS, []);
    return racks.some(r => r.name === name && r.id !== excludeId);
  };

  const addRack = (rackData) => {
    const racks = Storage.loadData(Storage.KEYS.RACKS, []);
    const locations = Storage.loadData(Storage.KEYS.LOCATIONS, []);

    if (checkRackNameExists(rackData.name)) {
      return { success: false, message: '货架名称已存在，请换一个名称' };
    }

    const rack = {
      id: Storage.generateId('rack'),
      name: rackData.name,
      layers: parseInt(rackData.layers) || 5,
      capacityPerLayer: parseInt(rackData.capacityPerLayer) || 100,
      position: rackData.position || { row: Math.floor(racks.length / 4), col: racks.length % 4 },
      createdAt: Date.now()
    };

    racks.push(rack);

    for (let layer = 1; layer <= rack.layers; layer++) {
      const location = {
        id: `loc_${rack.id}_${layer}`,
        rackId: rack.id,
        layer: layer,
        name: `${rack.name}-第${layer}层`,
        capacity: rack.capacityPerLayer,
        products: []
      };
      locations.push(location);
    }

    Storage.saveData(Storage.KEYS.RACKS, racks);
    Storage.saveData(Storage.KEYS.LOCATIONS, locations);

    return { success: true, rack, locations: locations.filter(l => l.rackId === rack.id) };
  };

  const editRack = (rackId, updates) => {
    const racks = Storage.loadData(Storage.KEYS.RACKS, []);
    const locations = Storage.loadData(Storage.KEYS.LOCATIONS, []);
    const products = Storage.loadData(Storage.KEYS.PRODUCTS, []);

    const rackIndex = racks.findIndex(r => r.id === rackId);
    if (rackIndex === -1) {
      return { success: false, message: '货架不存在' };
    }

    const oldRack = racks[rackIndex];

    if (updates.name && updates.name !== oldRack.name) {
      if (checkRackNameExists(updates.name, rackId)) {
        return { success: false, message: '货架名称已存在，请换一个名称' };
      }
    }

    const newLayers = updates.layers !== undefined ? parseInt(updates.layers) : oldRack.layers;
    const newCapacity = updates.capacityPerLayer !== undefined ? parseInt(updates.capacityPerLayer) : oldRack.capacityPerLayer;
    const newName = updates.name || oldRack.name;

    if (newLayers < 1 || newLayers > 20) {
      return { success: false, message: '层数需在 1-20 之间' };
    }

    if (newLayers < oldRack.layers) {
      const oldLocationIds = locations
        .filter(l => l.rackId === rackId && l.layer > newLayers)
        .map(l => l.id);
      const hasProductsInRemoved = products.some(p => oldLocationIds.includes(p.locationId));
      if (hasProductsInRemoved) {
        return { success: false, message: '减少层数后，被删除的层还有库存，请先清空货物' };
      }
    }

    racks[rackIndex] = {
      ...oldRack,
      name: newName,
      layers: newLayers,
      capacityPerLayer: newCapacity
    };

    let newLocations = locations.filter(l => l.rackId !== rackId);
    const oldRackLocations = locations.filter(l => l.rackId === rackId);

    for (let layer = 1; layer <= newLayers; layer++) {
      const oldLocation = oldRackLocations.find(l => l.layer === layer);
      if (oldLocation) {
        newLocations.push({
          ...oldLocation,
          name: `${newName}-第${layer}层`,
          capacity: newCapacity
        });
      } else {
        newLocations.push({
          id: `loc_${rackId}_${layer}`,
          rackId: rackId,
          layer: layer,
          name: `${newName}-第${layer}层`,
          capacity: newCapacity,
          products: []
        });
      }
    }

    const oldLocationIdMap = {};
    oldRackLocations.forEach(oldLoc => {
      const newLoc = newLocations.find(l => l.rackId === rackId && l.layer === oldLoc.layer);
      if (newLoc) {
        oldLocationIdMap[oldLoc.id] = newLoc.id;
      }
    });

    products.forEach(p => {
      if (oldLocationIdMap[p.locationId]) {
        p.locationId = oldLocationIdMap[p.locationId];
      }
    });

    Storage.saveData(Storage.KEYS.RACKS, racks);
    Storage.saveData(Storage.KEYS.LOCATIONS, newLocations);
    Storage.saveData(Storage.KEYS.PRODUCTS, products);

    return { success: true, rack: racks[rackIndex] };
  };

  const updateRack = (rackId, updates) => {
    const racks = Storage.loadData(Storage.KEYS.RACKS, []);
    const index = racks.findIndex(r => r.id === rackId);
    
    if (index === -1) return null;
    
    racks[index] = { ...racks[index], ...updates };
    Storage.saveData(Storage.KEYS.RACKS, racks);
    
    return racks[index];
  };

  const deleteRack = (rackId) => {
    const racks = Storage.loadData(Storage.KEYS.RACKS, []);
    const locations = Storage.loadData(Storage.KEYS.LOCATIONS, []);
    const products = Storage.loadData(Storage.KEYS.PRODUCTS, []);

    const rackLocations = locations.filter(l => l.rackId === rackId);
    const locationIds = rackLocations.map(l => l.id);

    const hasProducts = products.some(p => locationIds.includes(p.locationId));
    if (hasProducts) {
      return { success: false, message: '该货架还有库存，请先清空货物' };
    }

    const newRacks = racks.filter(r => r.id !== rackId);
    const newLocations = locations.filter(l => l.rackId !== rackId);

    Storage.saveData(Storage.KEYS.RACKS, newRacks);
    Storage.saveData(Storage.KEYS.LOCATIONS, newLocations);

    return { success: true };
  };

  const getRacks = () => Storage.loadData(Storage.KEYS.RACKS, []);
  const getLocations = () => Storage.loadData(Storage.KEYS.LOCATIONS, []);
  const getProducts = () => Storage.loadData(Storage.KEYS.PRODUCTS, []);

  const getLocationById = (locationId) => {
    const locations = getLocations();
    return locations.find(l => l.id === locationId);
  };

  const getProductsByLocation = (locationId) => {
    const products = getProducts();
    return products.filter(p => p.locationId === locationId);
  };

  const addProduct = (productData, locationId) => {
    const products = getProducts();
    const inboundRecords = Storage.loadData(Storage.KEYS.INBOUND_RECORDS, []);
    const location = getLocationById(locationId);

    if (!location) {
      return { success: false, message: '货位不存在' };
    }

    const existingProduct = products.find(
      p => p.name === productData.name && 
           p.spec === (productData.spec || '') && 
           p.locationId === locationId
    );

    let product;
    if (existingProduct) {
      existingProduct.quantity += parseInt(productData.quantity);
      existingProduct.updatedAt = Date.now();
      product = existingProduct;
    } else {
      product = {
        id: Storage.generateId('prod'),
        name: productData.name,
        spec: productData.spec || '',
        quantity: parseInt(productData.quantity),
        locationId: locationId,
        warnThreshold: parseInt(productData.warnThreshold) || 5,
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      products.push(product);
    }

    const record = {
      id: Storage.generateId('in'),
      productName: product.name,
      spec: product.spec,
      quantity: parseInt(productData.quantity),
      locationId: locationId,
      operator: 'system',
      createdAt: Date.now()
    };
    inboundRecords.push(record);

    Storage.saveData(Storage.KEYS.PRODUCTS, products);
    Storage.saveData(Storage.KEYS.INBOUND_RECORDS, inboundRecords);

    return { success: true, product, record };
  };

  const removeProduct = (productId, quantity) => {
    const products = getProducts();
    const outboundRecords = Storage.loadData(Storage.KEYS.OUTBOUND_RECORDS, []);

    const productIndex = products.findIndex(p => p.id === productId);
    if (productIndex === -1) {
      return { success: false, message: '产品不存在' };
    }

    const product = products[productIndex];
    const qty = parseInt(quantity);

    if (qty > product.quantity) {
      return { success: false, message: '出库数量大于库存' };
    }

    product.quantity -= qty;
    product.updatedAt = Date.now();

    let removed = false;
    if (product.quantity <= 0) {
      products.splice(productIndex, 1);
      removed = true;
    }

    const record = {
      id: Storage.generateId('out'),
      productId: product.id,
      productName: product.name,
      spec: product.spec,
      quantity: qty,
      locationId: product.locationId,
      operator: 'system',
      createdAt: Date.now()
    };
    outboundRecords.push(record);

    Storage.saveData(Storage.KEYS.PRODUCTS, products);
    Storage.saveData(Storage.KEYS.OUTBOUND_RECORDS, outboundRecords);

    return { success: true, product: removed ? null : product, record, removed };
  };

  const transferProduct = (productId, targetLocationId, quantity) => {
    const products = getProducts();
    const locations = getLocations();
    const transferRecords = Storage.loadData(Storage.KEYS.TRANSFER_RECORDS, []);

    const productIndex = products.findIndex(p => p.id === productId);
    if (productIndex === -1) {
      return { success: false, message: '产品不存在' };
    }

    const product = products[productIndex];
    const qty = parseInt(quantity);

    if (qty <= 0) {
      return { success: false, message: '请输入有效的调拨数量' };
    }
    if (qty > product.quantity) {
      return { success: false, message: '调拨数量大于当前库存' };
    }

    const targetLocation = locations.find(l => l.id === targetLocationId);
    if (!targetLocation) {
      return { success: false, message: '目标货位不存在' };
    }
    if (targetLocation.id === product.locationId) {
      return { success: false, message: '目标货位与原货位相同' };
    }

    const sourceLocation = locations.find(l => l.id === product.locationId);

    product.quantity -= qty;
    product.updatedAt = Date.now();

    let sourceRemoved = false;
    if (product.quantity <= 0) {
      products.splice(productIndex, 1);
      sourceRemoved = true;
    }

    const existingInTarget = products.find(
      p => p.name === product.name &&
           p.spec === product.spec &&
           p.locationId === targetLocationId
    );

    if (existingInTarget) {
      existingInTarget.quantity += qty;
      existingInTarget.updatedAt = Date.now();
    } else {
      const newProduct = {
        id: Storage.generateId('prod'),
        name: product.name,
        spec: product.spec,
        quantity: qty,
        locationId: targetLocationId,
        warnThreshold: product.warnThreshold,
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      products.push(newProduct);
    }

    const record = {
      id: Storage.generateId('trans'),
      productId: product.id,
      productName: product.name,
      spec: product.spec,
      quantity: qty,
      sourceLocationId: product.locationId,
      sourceLocationName: sourceLocation ? sourceLocation.name : '未知',
      targetLocationId: targetLocationId,
      targetLocationName: targetLocation.name,
      operator: 'system',
      createdAt: Date.now()
    };
    transferRecords.push(record);

    Storage.saveData(Storage.KEYS.PRODUCTS, products);
    Storage.saveData(Storage.KEYS.TRANSFER_RECORDS, transferRecords);

    return { success: true, record };
  };

  const getTransferRecords = () => {
    const records = Storage.loadData(Storage.KEYS.TRANSFER_RECORDS, []);
    return records.sort((a, b) => b.createdAt - a.createdAt);
  };

  const searchProducts = (keyword) => {
    if (!keyword || keyword.trim() === '') {
      return [];
    }

    const products = getProducts();
    const locations = getLocations();
    const kw = keyword.toLowerCase().trim();

    const matched = products.filter(p => 
      p.name.toLowerCase().includes(kw) ||
      (p.spec && p.spec.toLowerCase().includes(kw))
    );

    return matched.map(p => {
      const location = locations.find(l => l.id === p.locationId);
      return {
        ...p,
        locationName: location ? location.name : '未知货位'
      };
    });
  };

  const getLowStockProducts = () => {
    const products = getProducts();
    const locations = getLocations();

    return products
      .filter(p => p.quantity <= p.warnThreshold)
      .map(p => {
        const location = locations.find(l => l.id === p.locationId);
        return {
          ...p,
          locationName: location ? location.name : '未知货位'
        };
      })
      .sort((a, b) => a.quantity - b.quantity);
  };

  const getLocationUtilization = (locationId) => {
    const location = getLocationById(locationId);
    if (!location) return 0;

    const products = getProductsByLocation(locationId);
    const totalQuantity = products.reduce((sum, p) => sum + p.quantity, 0);

    return Math.min(100, (totalQuantity / location.capacity) * 100);
  };

  const getRackUtilization = (rackId) => {
    const locations = getLocations().filter(l => l.rackId === rackId);
    if (locations.length === 0) return 0;

    const totalUtil = locations.reduce((sum, l) => sum + getLocationUtilization(l.id), 0);
    return totalUtil / locations.length;
  };

  const getRackStatus = (rackId) => {
    const util = getRackUtilization(rackId);
    const locations = getLocations().filter(l => l.rackId === rackId);
    const lowStock = locations.some(l => hasLowStock(l.id));

    if (lowStock) return 'lowstock';
    if (util >= 85) return 'full';
    if (util <= 20) return 'empty';
    return 'normal';
  };

  const getUtilizationColor = (utilization) => {
    if (utilization < 30) return { color: '#10b981', label: '空闲' };
    if (utilization < 70) return { color: '#f59e0b', label: '适中' };
    if (utilization < 90) return { color: '#f97316', label: '较满' };
    return { color: '#ef4444', label: '已满' };
  };

  const hasLowStock = (locationId) => {
    const products = getProductsByLocation(locationId);
    return products.some(p => p.quantity <= p.warnThreshold);
  };

  return {
    generateRackName,
    checkRackNameExists,
    addRack,
    editRack,
    updateRack,
    deleteRack,
    getRacks,
    getLocations,
    getProducts,
    getLocationById,
    getProductsByLocation,
    addProduct,
    removeProduct,
    transferProduct,
    getTransferRecords,
    searchProducts,
    getLowStockProducts,
    getLocationUtilization,
    getRackUtilization,
    getRackStatus,
    getUtilizationColor,
    hasLowStock
  };
})();
