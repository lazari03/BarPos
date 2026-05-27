(function () {
  function toLekAmount(value) {
    var n = Number(value);
    if (!isFinite(n)) return NaN;
    return Math.round(n);
  }

  function resolveTrackInventory(trackInventory, currentValue) {
    if (trackInventory === undefined) return currentValue !== false;
    return trackInventory !== false;
  }

  function createProductService(deps) {
    var selectMode = false;
    var selectedProductIds = [];

    function log(type, data) {
      if (deps.logAction) deps.logAction(type, data);
    }

    function getSelectionState() {
      return {
        selectMode: selectMode,
        selectedProductIds: selectedProductIds.slice()
      };
    }

    function isSelected(id) {
      return selectedProductIds.indexOf(id) >= 0;
    }

    function getSelectedCount() {
      return selectedProductIds.length;
    }

    function toggleSelectMode() {
      selectMode = !selectMode;
      if (!selectMode) selectedProductIds = [];
      return getSelectionState();
    }

    function toggleSelection(id, checked) {
      if (checked) {
        if (selectedProductIds.indexOf(id) === -1) selectedProductIds.push(id);
      } else {
        selectedProductIds = selectedProductIds.filter(function (x) { return x !== id; });
      }
      return getSelectionState();
    }

    function getById(id) {
      return deps.getProducts().find(function (x) { return x.id === id; }) || null;
    }

    function addProduct(name, category, price, trackInventory, partyPrice) {
      var normalizedPrice = toLekAmount(price);
      if (!normalizedPrice || normalizedPrice <= 0) return null;
      var normalizedPartyPrice = toLekAmount(partyPrice);
      var products = deps.getProducts();
      var product = {
        id: deps.nextProductId(),
        name: name,
        cat: category,
        price: normalizedPrice,
        trackInventory: resolveTrackInventory(trackInventory, true)
      };
      if (normalizedPartyPrice > 0) product.partyPrice = normalizedPartyPrice;
      products.push(product);
      deps.ensureInventoryRows();
      deps.saveToFile();
      log('PRODUCT_CREATE', { productId: product.id, productName: product.name, category: product.cat, price: product.price, trackInventory: product.trackInventory });
      return product;
    }

    function editProduct(id, name, category, price, trackInventory, partyPrice) {
      var normalizedPrice = toLekAmount(price);
      if (!normalizedPrice || normalizedPrice <= 0) return null;
      var product = getById(id);
      if (!product) return null;
      product.name = name;
      product.cat = category;
      product.price = normalizedPrice;
      product.trackInventory = resolveTrackInventory(trackInventory, product.trackInventory);
      var normalizedPartyPrice = toLekAmount(partyPrice);
      if (normalizedPartyPrice > 0) {
        product.partyPrice = normalizedPartyPrice;
      } else {
        delete product.partyPrice;
      }
      deps.ensureInventoryRows();
      deps.saveToFile();
      log('PRODUCT_UPDATE', { productId: id, productName: product.name, category: product.cat, price: product.price, trackInventory: product.trackInventory });
      return product;
    }

    function deleteProduct(id) {
      var products = deps.getProducts();
      var product = products.find(function (x) { return x.id === id; });
      if (!product) return null;

      deps.setProducts(products.filter(function (x) { return x.id !== id; }));
      selectedProductIds = selectedProductIds.filter(function (x) { return x !== id; });
      deps.ensureInventoryRows();
      deps.saveToFile();
      log('PRODUCT_DELETE', { productId: id, productName: product.name });
      return product;
    }

    function deleteSelectedProducts() {
      if (!selectMode || selectedProductIds.length === 0) return 0;
      var products = deps.getProducts();
      var before = products.length;
      deps.setProducts(products.filter(function (p) {
        return selectedProductIds.indexOf(p.id) === -1;
      }));
      var removed = before - deps.getProducts().length;

      selectedProductIds = [];
      selectMode = false;
      deps.ensureInventoryRows();
      deps.saveToFile();
      log('PRODUCT_BULK_DELETE', { removed: removed });
      return removed;
    }

    return {
      getSelectionState: getSelectionState,
      isSelected: isSelected,
      getSelectedCount: getSelectedCount,
      toggleSelectMode: toggleSelectMode,
      toggleSelection: toggleSelection,
      getById: getById,
      addProduct: addProduct,
      editProduct: editProduct,
      deleteProduct: deleteProduct,
      deleteSelectedProducts: deleteSelectedProducts
    };
  }

  window.createProductService = createProductService;
})();
