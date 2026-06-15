const StorageManager = (() => {
  const addRack = (rackData) => {
    const racks = Storage.loadData(Storage.KEYS.RACKS, []);
    const locations = Storage.loadData(Storage.KEYS.LOCATIONS, []);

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
        id: `loc_${rack.name}_${layer}`,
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

    return { rack, locations: locations.filter(l => l.rackId === rack.id) };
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
    addRack,
    updateRack,
    deleteRack,
    getRacks,
    getLocations,
    getProducts,
    getLocationById,
    getProductsByLocation,
    addProduct,
    removeProduct,
    searchProducts,
    getLowStockProducts,
    getLocationUtilization,
    getUtilizationColor,
    hasLowStock
  };
})();
