const ExportManager = (() => {
  const generateInventoryList = (filters = {}) => {
    const products = StorageManager.getProducts();
    const locations = StorageManager.getLocations();
    const racks = StorageManager.getRacks();

    let filtered = [...products];

    if (filters.rackId) {
      const rackLocations = locations.filter(l => l.rackId === filters.rackId).map(l => l.id);
      filtered = filtered.filter(p => rackLocations.includes(p.locationId));
    }

    if (filters.keyword) {
      const kw = filters.keyword.toLowerCase();
      filtered = filtered.filter(p => 
        p.name.toLowerCase().includes(kw) ||
        (p.spec && p.spec.toLowerCase().includes(kw))
      );
    }

    return filtered.map(p => {
      const location = locations.find(l => l.id === p.locationId);
      const rack = location ? racks.find(r => r.id === location.rackId) : null;
      return {
        ...p,
        locationName: location ? location.name : '未知',
        rackName: rack ? rack.name : '未知',
        isLowStock: p.quantity <= p.warnThreshold
      };
    }).sort((a, b) => {
      if (a.rackName !== b.rackName) return a.rackName.localeCompare(b.rackName);
      if (a.locationId !== b.locationId) return a.locationId.localeCompare(b.locationId);
      return a.name.localeCompare(b.name);
    });
  };

  const exportToCSV = (filters = {}) => {
    const list = generateInventoryList(filters);
    const headers = ['货架', '货位', '产品名称', '规格型号', '库存数量', '预警阈值', '预警状态', '更新时间'];
    
    const rows = list.map(item => [
      item.rackName,
      item.locationName,
      item.name,
      item.spec || '',
      item.quantity,
      item.warnThreshold,
      item.isLowStock ? '是' : '否',
      formatDate(item.updatedAt)
    ]);

    const csvContent = [
      '\uFEFF' + headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    downloadFile(blob, `库存清单_${formatDate(Date.now(), 'filename')}.csv`);
  };

  const exportToPrint = (filters = {}) => {
    const list = generateInventoryList(filters);
    const exportTime = formatDate(Date.now());

    const printWindow = window.open('', '_blank');
    const lowStockCount = list.filter(i => i.isLowStock).length;
    const totalQty = list.reduce((sum, i) => sum + i.quantity, 0);

    let currentRack = '';
    let currentLocation = '';
    let html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>仓库库存清单</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: "Microsoft YaHei", Arial, sans-serif; font-size: 12px; padding: 20px; }
    .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #333; padding-bottom: 10px; }
    .header h1 { font-size: 24px; margin-bottom: 10px; }
    .header .info { display: flex; justify-content: space-between; font-size: 12px; color: #666; }
    .summary { display: flex; gap: 30px; margin-bottom: 15px; padding: 10px; background: #f5f5f5; }
    .summary-item { font-size: 13px; }
    .summary-item strong { color: #333; }
    .summary-item.low-stock strong { color: #ef4444; }
    .rack-group { margin-bottom: 15px; page-break-inside: avoid; }
    .rack-title { background: #1e3a5f; color: #fff; padding: 8px 12px; font-size: 14px; font-weight: bold; }
    .location-group { margin: 10px 0; }
    .location-title { background: #e5e7eb; padding: 6px 12px; font-weight: bold; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin: 5px 0; }
    th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
    th { background: #f3f4f6; font-weight: bold; }
    .low-stock { color: #ef4444; font-weight: bold; }
    .empty { text-align: center; color: #999; padding: 20px; }
    .footer { margin-top: 30px; text-align: center; color: #999; font-size: 11px; border-top: 1px solid #ccc; padding-top: 10px; }
    @media print {
      body { padding: 0; }
      .rack-group { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>五金仓库库存清单</h1>
    <div class="info">
      <span>导出时间：${exportTime}</span>
      <span>共 ${list.length} 条记录</span>
    </div>
  </div>
  
  <div class="summary">
    <div class="summary-item"><strong>产品种类：</strong>${list.length}</div>
    <div class="summary-item"><strong>总库存数量：</strong>${totalQty}</div>
    <div class="summary-item low-stock"><strong>预警产品：</strong>${lowStockCount}</div>
  </div>
`;

    if (list.length === 0) {
      html += '<div class="empty">暂无库存数据</div>';
    } else {
      html += '<table><thead><tr><th>货架</th><th>货位</th><th>产品名称</th><th>规格型号</th><th>库存数量</th><th>预警阈值</th><th>状态</th><th>更新时间</th></tr></thead><tbody>';
      
      list.forEach(item => {
        html += `<tr class="${item.isLowStock ? 'low-stock' : ''}">
          <td>${escapeHtml(item.rackName)}</td>
          <td>${escapeHtml(item.locationName)}</td>
          <td>${escapeHtml(item.name)}</td>
          <td>${escapeHtml(item.spec || '')}</td>
          <td>${item.quantity}</td>
          <td>${item.warnThreshold}</td>
          <td>${item.isLowStock ? '库存不足' : '正常'}</td>
          <td>${formatDate(item.updatedAt)}</td>
        </tr>`;
      });
      
      html += '</tbody></table>';
    }

    html += `
  <div class="footer">
    五金仓库管理系统 | 导出时间：${exportTime}
  </div>
</body>
</html>`;

    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 500);
  };

  const formatDate = (timestamp, type = 'normal') => {
    const date = new Date(timestamp);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const h = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    const s = String(date.getSeconds()).padStart(2, '0');

    if (type === 'filename') {
      return `${y}${m}${d}_${h}${min}`;
    }
    return `${y}-${m}-${d} ${h}:${min}:${s}`;
  };

  const downloadFile = (blob, filename) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  };

  const escapeHtml = (text) => {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  };

  return {
    generateInventoryList,
    exportToCSV,
    exportToPrint
  };
})();
