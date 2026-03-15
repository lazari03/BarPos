(function () {
  function createProductService(deps) {
    var selectMode = false;
    var selectedProductIds = [];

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

    function addProduct(name, category, price) {
      var products = deps.getProducts();
      var product = {
        id: deps.nextProductId(),
        name: name,
        cat: category,
        price: price
      };
      products.push(product);
      deps.ensureInventoryRows();
      deps.saveToFile();
      return product;
    }

    function editProduct(id, name, category, price) {
      var product = getById(id);
      if (!product) return null;
      product.name = name;
      product.cat = category;
      product.price = price;
      deps.saveToFile();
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
