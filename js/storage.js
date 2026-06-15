const Storage = (() => {
  const STORAGE_PREFIX = 'warehouse_';

  const KEYS = {
    RACKS: 'racks',
    LOCATIONS: 'locations',
    PRODUCTS: 'products',
    INBOUND_RECORDS: 'inbound_records',
    OUTBOUND_RECORDS: 'outbound_records',
    TRANSFER_RECORDS: 'transfer_records',
    PENDING_INBOUND: 'pending_inbound',
    SETTINGS: 'settings'
  };

  const saveData = (key, data) => {
    try {
      const prefixedKey = STORAGE_PREFIX + key;
      localStorage.setItem(prefixedKey, JSON.stringify(data));
      return true;
    } catch (e) {
      console.error('保存数据失败:', e);
      return false;
    }
  };

  const loadData = (key, defaultValue = null) => {
    try {
      const prefixedKey = STORAGE_PREFIX + key;
      const data = localStorage.getItem(prefixedKey);
      return data ? JSON.parse(data) : defaultValue;
    } catch (e) {
      console.error('读取数据失败:', e);
      return defaultValue;
    }
  };

  const clearData = (key) => {
    try {
      const prefixedKey = STORAGE_PREFIX + key;
      localStorage.removeItem(prefixedKey);
      return true;
    } catch (e) {
      console.error('清除数据失败:', e);
      return false;
    }
  };

  const exportAll = () => {
    const data = {
      racks: loadData(KEYS.RACKS, []),
      locations: loadData(KEYS.LOCATIONS, []),
      products: loadData(KEYS.PRODUCTS, []),
      inboundRecords: loadData(KEYS.INBOUND_RECORDS, []),
      outboundRecords: loadData(KEYS.OUTBOUND_RECORDS, []),
      settings: loadData(KEYS.SETTINGS, {})
    };
    return JSON.stringify(data, null, 2);
  };

  const importAll = (jsonData) => {
    try {
      const data = typeof jsonData === 'string' ? JSON.parse(jsonData) : jsonData;
      
      if (data.racks) saveData(KEYS.RACKS, data.racks);
      if (data.locations) saveData(KEYS.LOCATIONS, data.locations);
      if (data.products) saveData(KEYS.PRODUCTS, data.products);
      if (data.inboundRecords) saveData(KEYS.INBOUND_RECORDS, data.inboundRecords);
      if (data.outboundRecords) saveData(KEYS.OUTBOUND_RECORDS, data.outboundRecords);
      if (data.settings) saveData(KEYS.SETTINGS, data.settings);
      
      return true;
    } catch (e) {
      console.error('导入数据失败:', e);
      return false;
    }
  };

  const clearAll = () => {
    Object.values(KEYS).forEach(key => clearData(key));
  };

  const generateId = (prefix) => {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  };

  return {
    KEYS,
    saveData,
    loadData,
    clearData,
    exportAll,
    importAll,
    clearAll,
    generateId
  };
})();
