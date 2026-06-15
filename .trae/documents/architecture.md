# 五金仓库货架管理系统 - 技术架构文档

## 1. 技术选型

### 1.1 前端框架
- **纯 HTML5 + CSS3 + 原生 JavaScript (Vanilla JS)**
  - 无需构建工具，开箱即用
  - 轻量级，性能优秀
  - 无需学习成本，代码可直接运行
  - 适合单页面应用场景

### 1.2 数据存储
- **localStorage** - 浏览器本地存储
  - 无需后端服务器
  - 数据持久化存储
  - 支持 JSON 格式

### 1.3 UI 组件库
- 自定义组件库
  - 原生实现，无需第三方依赖
  - 轻量级，加载快

### 1.4 拖拽实现
- **HTML5 原生 Drag and Drop API**
  - 浏览器原生支持
  - 性能优秀
  - 兼容性好

### 1.5 图表可视化
- **CSS 样式实现** - 热力图通过 CSS 渐变和背景色实现
  - 无需额外图表库
  - 性能更好

---

## 2. 目录结构

```
d:\code\TraeProjects\1434\
├── index.html              # 主入口文件
├── css/
│   ├── style.css         # 主样式文件
│   └── print.css         # 打印样式
├── js/
│   ├── app.js            # 主应用逻辑
│   ├── storage.js        # 数据存储模块
│   ├── drag.js           # 拖拽功能模块
│   ├── storage-manager.js  # 库存管理模块
│   └── export.js         # 导出功能模块
├── assets/
│   └── icons/          # 图标资源
└── .trae/
    └── documents/
        ├── prd.md
        └── architecture.md
```

---

## 3. 模块设计

### 3.1 数据模型

#### 3.1.1 货架 (Rack)
```javascript
{
  id: "rack_001",           // 唯一标识
  name: "A01",              // 货架名称
  layers: 5,                 // 层数
  capacityPerLayer: 100,        // 每层容量（件数）
  position: { row: 0, col: 0 }, // 布局位置
  createdAt: timestamp
}
```

#### 3.1.2 货位 (Location)
```javascript
{
  id: "loc_A01_2",           // 唯一标识
  rackId: "rack_001",        // 所属货架ID
  layer: 2,                  // 第几层
  name: "A01-第2层",         // 显示名称
  capacity: 100,             // 容量
  products: []               // 存放的产品列表
}
```

#### 3.1.3 产品 (Product)
```javascript
{
  id: "prod_001",            // 唯一标识
  name: "螺丝刀十字PH2",     // 产品名称
  spec: "6*150mm",           // 规格型号
  quantity: 20,             // 库存数量
  locationId: "loc_A01_2",   // 所在货位ID
  warnThreshold: 5,          // 预警阈值
  createdAt: timestamp,
  updatedAt: timestamp
}
```

#### 3.1.4 入库单据 (InboundRecord)
```javascript
{
  id: "in_001",
  productName: "螺丝刀",
  spec: "6*150mm",
  quantity: 50,
  locationId: "loc_A01_2",
  operator: "system",
  createdAt: timestamp
}
```

#### 3.1.5 出库单据 (OutboundRecord)
```javascript
{
  id: "out_001",
  productId: "prod_001",
  productName: "螺丝刀",
  quantity: 10,
  locationId: "loc_A01_2",
  operator: "system",
  createdAt: timestamp
}
```

### 3.2 核心模块

#### 3.2.1 Storage 模块 (`js/storage.js`)
- `saveData(key, data) - 保存数据到 localStorage
- `loadData(key)` - 从 localStorage 加载数据
- `clearData(key)` - 清除指定数据
- `exportAll()` - 导出全部数据为 JSON
- `importAll(data)` - 导入数据

#### 3.2.2 StorageManager 模块 (`js/storage-manager.js`)
- `addRack(rack)` - 新增货架
- `updateRack(rack)` - 更新货架
- `deleteRack(rackId)` - 删除货架
- `addProduct(product, locationId)` - 入库产品
- `removeProduct(productId, quantity)` - 出库产品
- `searchProducts(keyword)` - 搜索产品
- `getLowStockProducts()` - 获取低库存产品
- `getLocationUtilization(locationId)` - 计算货位利用率

#### 3.2.3 Drag 模块 (`js/drag.js`)
- `initDragSource(element, data)` - 初始化拖拽源
- `initDropTarget(element, onDrop)` - 初始化放置目标
- `createDragCard(productData)` - 创建拖拽卡片

#### 3.2.4 Export 模块 (`js/export.js`)
- `exportToCSV()` - 导出为 CSV
- `exportToPrint()` - 生成打印页面
- `generateInventoryList(filters)` - 生成库存清单

#### 3.2.5 App 主模块 (`js/app.js`)
- `init()` - 初始化应用
- `renderRacks()` - 渲染货架布局
- `renderLocations(rackId)` - 渲染货位
- `renderProductCard(product)` - 渲染产品卡片
- `showLocationDetail(locationId)` - 显示货位详情
- `highlightLocation(locationId)` - 高亮货位
- `toggleHeatmap()` - 切换热力图模式
- `initEventListeners()` - 初始化事件监听

---

## 4. 数据流

### 4.1 入库流程
```mermaid
sequenceDiagram
    participant User as 用户
    participant UI as 界面
    participant Form as 入库表单
    participant Drag as 拖拽模块
    participant SM as 库存管理
    participant Store as 本地存储

    User->>UI: 点击"新增入库
    UI->>Form: 打开入库表单
    User->>Form: 填写产品信息
    Form->>Drag: 生成拖拽卡片
    User->>Drag: 拖拽到目标货位
    Drag->>SM: 触发放置事件
    SM->>SM: 更新货位产品数据
    SM->>Store: 持久化存储
    Store-->>SM: 保存成功
    SM-->>UI: 刷新界面
    UI-->>User: 显示入库成功
```

### 4.2 出库流程
```mermaid
sequenceDiagram
    participant User as 用户
    participant UI as 界面
    participant Search as 搜索模块
    participant SM as 库存管理
    participant Store as 本地存储

    User->>UI: 输入产品名称搜索
    UI->>Search: 执行搜索
    Search->>SM: 查询匹配产品
    SM->>Store: 读取数据
    Store-->>SM: 返回产品列表
    SM-->>UI: 显示搜索结果
    User->>UI: 点击出库
    UI->>UI: 高亮对应货位
    User->>UI: 填写出库数量
    UI->>SM: 执行出库
    SM->>SM: 扣减库存
    SM->>Store: 更新存储
    UI-->>User: 显示出库成功
```

---

## 5. 界面组件结构

```
App (主容器)
├── Header (顶部工具栏)
│   ├── SearchBox (搜索框)
│   ├── ModeToggle (模式切换)
│   └── ExportBtn (导出按钮)
│   └── RackManageBtn (货架管理)
│
├── Sidebar (左侧边栏)
│   ├── NavMenu (导航菜单)
│   └── WarningList (预警列表)
│
├── MainArea (主工作区)
│   └── RackGrid (货架网格)
│       └── Rack (货架)
│           └── Location (货位)
│               ├── LocationHeader (货位标题)
│               └── ProductList (产品列表)
│
└── RightPanel (右侧面板)
    ├── InboundForm (入库表单)
    ├── DragCardArea (待拖拽卡片区)
    └── LocationDetail (货位详情)
```

---

## 6. 状态管理

### 6.1 应用状态
```javascript
const AppState = {
  racks: [],              // 货架列表
  locations: [],         // 货位列表
  products: [],           // 产品列表
  inboundRecords: [],     // 入库记录
  outboundRecords: [],   // 出库记录
  pendingInbound: [],     // 待入库卡片
  currentView: 'normal',  // normal | heatmap
  searchKeyword: '',
  highlightedLocation: null,
  warningThreshold: 5,
  selectedLocation: null
};
```

### 6.2 状态更新机制
- 采用单向数据流
- 状态变更通过事件总线通知
- 变更后自动持久化到 localStorage
- UI 根据状态重新渲染

---

## 7. 性能优化

### 7.1 渲染优化
- 使用 DocumentFragment 批量 DOM 操作
- 虚拟滚动（如需要）
- 防抖和节流处理输入事件

### 7.2 数据优化
- localStorage 分片存储
- 数据索引优化
- 懒加载非关键数据

### 7.3 动画优化
- CSS transform 和 opacity 动画
- will-change 提示浏览器优化
- 合理使用 requestAnimationFrame

---

## 8. 兼容性

### 8.1 浏览器兼容性
- Chrome 80+
- Firefox 75+
- Edge 80+
- Safari 13+

### 8.2 特性检测
- 检测 localStorage 支持
- 检测拖拽 API 支持
- 降级方案处理

---

## 9. 开发规范

### 9.1 代码规范
- 使用 ES6+ 语法
- 模块化组织
- 语义化 HTML
- BEM 命名规范
- 注释规范

### 9.2 命名规范
- 变量：camelCase
- 常量：UPPER_SNAKE_CASE
- 类名：PascalCase
- CSS类：kebab-case
- 文件名：kebab-case

---

## 10. 安全考虑

- XSS 防护：对用户输入进行转义
- 数据验证：入库出库数量校验
- 操作确认：关键操作二次确认
- 数据备份：支持导出备份
