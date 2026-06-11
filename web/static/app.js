/* LuxeMart — Advanced Shopping App */

const state = {
  products: [],
  categories: [],
  cart: null,
  wishlist: JSON.parse(localStorage.getItem("luxemart_wishlist") || "[]"),
  filters: {
    category: "All",
    search: "",
    sort: "featured",
    priceRanges: [],
    minRating: 0,
  },
  view: "grid",
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const gradients = [
  "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
  "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
  "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
  "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)",
  "linear-gradient(135deg, #fa709a 0%, #fee140 100%)",
  "linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)",
  "linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)",
  "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
];

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) throw new Error(await res.text() || "Request failed");
  return res.json();
}

function formatPrice(v) {
  return `$${Number(v).toFixed(2)}`;
}

function showToast(msg) {
  const toast = $("#toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  requestAnimationFrame(() => toast.classList.add("show"));
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.classList.add("hidden"), 300);
  }, 2800);
}

function stars(rating) {
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5;
  let s = "★".repeat(full);
  if (half) s += "½";
  s += "☆".repeat(5 - full - (half ? 1 : 0));
  return s.slice(0, 5);
}

function gradientFor(id) {
  return gradients[id % gradients.length];
}

function badgeClass(badge) {
  if (!badge) return "";
  const b = badge.toLowerCase();
  if (b === "sale") return "sale";
  if (b === "new") return "new";
  if (b === "premium" || b === "luxury") return "premium";
  return "";
}

function discountPercent(price, original) {
  if (!original || original <= price) return 0;
  return Math.round((1 - price / original) * 100);
}

function saveWishlist() {
  localStorage.setItem("luxemart_wishlist", JSON.stringify(state.wishlist));
  updateWishlistBadge();
}

function updateWishlistBadge() {
  const badge = $("#wishlist-badge");
  badge.textContent = state.wishlist.length;
  badge.classList.toggle("hidden", state.wishlist.length === 0);
}

function toggleWishlist(id) {
  const idx = state.wishlist.indexOf(id);
  if (idx >= 0) {
    state.wishlist.splice(idx, 1);
    showToast("Removed from wishlist");
  } else {
    state.wishlist.push(id);
    showToast("Added to wishlist ♡");
  }
  saveWishlist();
  renderProducts();
  renderWishlist();
}

function getFilteredProducts() {
  let list = [...state.products];

  if (state.filters.priceRanges.length) {
    list = list.filter((p) =>
      state.filters.priceRanges.some((range) => {
        if (range === "0-50") return p.price < 50;
        if (range === "50-100") return p.price >= 50 && p.price < 100;
        if (range === "100-200") return p.price >= 100 && p.price < 200;
        if (range === "200+") return p.price >= 200;
        return true;
      })
    );
  }

  if (state.filters.minRating > 0) {
    list = list.filter((p) => p.rating >= state.filters.minRating);
  }

  return list;
}

function renderCategories() {
  const counts = {};
  state.products.forEach((p) => {
    counts[p.category] = (counts[p.category] || 0) + 1;
  });

  $("#category-list").innerHTML = state.categories
    .map(
      (cat) => `
    <li>
      <button class="category-btn ${state.filters.category === cat ? "active" : ""}" data-category="${cat}">
        ${cat}
        <span class="category-count">${cat === "All" ? state.products.length : counts[cat] || 0}</span>
      </button>
    </li>`
    )
    .join("");

  $$(".category-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filters.category = btn.dataset.category;
      $$(".category-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      loadProducts();
    });
  });
}

function productCardHTML(p) {
  const discount = discountPercent(p.price, p.originalPrice);
  const inWishlist = state.wishlist.includes(p.id);

  return `
    <article class="product-card" data-id="${p.id}">
      <div class="product-image" style="background: ${gradientFor(p.id)}20">
        <div class="product-image-bg" style="background: ${gradientFor(p.id)}"></div>
        ${p.badge ? `<span class="product-badge ${badgeClass(p.badge)}">${p.badge}</span>` : ""}
        <button class="wishlist-btn ${inWishlist ? "active" : ""}" data-wishlist="${p.id}" aria-label="Wishlist">♥</button>
        <span style="position:relative;z-index:1">${p.image}</span>
      </div>
      <div class="product-info">
        <div class="product-brand">${p.brand}</div>
        <h3 class="product-name">${p.name}</h3>
        <div class="product-rating">
          <span class="stars">${stars(p.rating)}</span>
          <span>${p.rating}</span>
          <span class="rating-count">(${p.reviewCount.toLocaleString()})</span>
        </div>
        <div class="product-pricing">
          <span class="price-current">${formatPrice(p.price)}</span>
          ${p.originalPrice ? `<span class="price-original">${formatPrice(p.originalPrice)}</span>` : ""}
          ${discount ? `<span class="price-discount">-${discount}%</span>` : ""}
        </div>
        <div class="product-actions">
          <button class="btn btn-primary btn-sm" data-add="${p.id}">Add to Cart</button>
          <button class="btn btn-secondary btn-sm btn-quick" data-view="${p.id}">Quick View</button>
        </div>
      </div>
    </article>`;
}

function renderProducts() {
  const filtered = getFilteredProducts();
  const grid = $("#product-grid");
  const empty = $("#empty-state");
  const loading = $("#loading");

  loading.classList.add("hidden");

  if (!filtered.length) {
    grid.classList.add("hidden");
    empty.classList.remove("hidden");
    $("#product-count").textContent = "0 products";
    return;
  }

  empty.classList.add("hidden");
  grid.classList.remove("hidden");
  grid.className = `product-grid ${state.view === "list" ? "list-view" : ""}`;

  grid.innerHTML = filtered.map(productCardHTML).join("");
  $("#product-count").textContent = `${filtered.length} product${filtered.length !== 1 ? "s" : ""}`;
  $("#catalog-heading").textContent =
    state.filters.category === "All" ? "All Products" : state.filters.category;

  grid.querySelectorAll("[data-add]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await api("/api/cart/add", {
        method: "POST",
        body: JSON.stringify({ productId: Number(btn.dataset.add) }),
      });
      await loadCart();
      showToast("Added to cart ✓");
    });
  });

  grid.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openProductModal(Number(btn.dataset.view));
    });
  });

  grid.querySelectorAll("[data-wishlist]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleWishlist(Number(btn.dataset.wishlist));
    });
  });

  grid.querySelectorAll(".product-card").forEach((card) => {
    card.addEventListener("click", () => openProductModal(Number(card.dataset.id)));
  });
}

async function loadProducts() {
  const params = new URLSearchParams();
  if (state.filters.category !== "All") params.set("category", state.filters.category);
  if (state.filters.search) params.set("q", state.filters.search);
  if (state.filters.sort !== "featured") params.set("sort", state.filters.sort);

  state.products = await api(`/api/products?${params}`);
  renderProducts();
}

function openProductModal(id) {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;

  const discount = discountPercent(p.price, p.originalPrice);
  const stockClass = p.stock > 20 ? "in-stock" : "low-stock";
  const stockText = p.stock > 20 ? `In Stock (${p.stock} available)` : `Only ${p.stock} left!`;

  $("#modal-content").innerHTML = `
    <div class="modal-image" style="background: ${gradientFor(p.id)}15">
      <div class="product-image-bg" style="background: ${gradientFor(p.id)}; opacity:.2"></div>
      <span style="position:relative;z-index:1">${p.image}</span>
    </div>
    <div class="modal-details">
      <div class="product-brand">${p.brand}</div>
      <h2>${p.name}</h2>
      <div class="product-rating">
        <span class="stars">${stars(p.rating)}</span>
        <span>${p.rating}</span>
        <span class="rating-count">${p.reviewCount.toLocaleString()} reviews</span>
      </div>
      <p class="modal-desc">${p.description}</p>
      <div class="modal-tags">${(p.tags || []).map((t) => `<span class="tag">${t}</span>`).join("")}</div>
      <p class="modal-stock ${stockClass}">${stockText}</p>
      <div class="modal-pricing product-pricing">
        <span class="price-current">${formatPrice(p.price)}</span>
        ${p.originalPrice ? `<span class="price-original">${formatPrice(p.originalPrice)}</span>` : ""}
        ${discount ? `<span class="price-discount">Save ${discount}%</span>` : ""}
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary btn-lg" id="modal-add">Add to Cart</button>
        <button class="btn btn-secondary btn-lg" id="modal-wishlist">${state.wishlist.includes(p.id) ? "♥ Saved" : "♡ Wishlist"}</button>
      </div>
    </div>`;

  $("#modal-add").addEventListener("click", async () => {
    await api("/api/cart/add", { method: "POST", body: JSON.stringify({ productId: p.id }) });
    await loadCart();
    showToast("Added to cart ✓");
  });
  $("#modal-wishlist").addEventListener("click", () => {
    toggleWishlist(p.id);
    closeProductModal();
  });

  openOverlay("#modal-overlay", "#product-modal");
}

function closeProductModal() {
  closeOverlay("#modal-overlay", "#product-modal");
}

function renderCart(cart) {
  state.cart = cart;
  const badge = $("#cart-badge");
  badge.textContent = cart.itemCount;
  badge.classList.toggle("hidden", cart.itemCount === 0);
  $("#drawer-count").textContent = cart.itemCount ? `(${cart.itemCount})` : "";

  const empty = $("#cart-empty");
  const body = $("#cart-body");
  const footer = $("#cart-footer");

  if (!cart.items.length) {
    empty.classList.remove("hidden");
    body.classList.add("hidden");
    footer.classList.add("hidden");
    return;
  }

  empty.classList.add("hidden");
  body.classList.remove("hidden");
  footer.classList.remove("hidden");

  $("#cart-items").innerHTML = cart.items
    .map(
      (item) => `
    <div class="cart-item">
      <div class="cart-item-image" style="background: ${gradientFor(item.productId)}20">
        <span>${item.image || "📦"}</span>
      </div>
      <div class="cart-item-details">
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-brand">${item.brand || ""}</div>
        <div class="cart-item-bottom">
          <div class="qty-control">
            <button data-dec="${item.productId}">−</button>
            <span>${item.quantity}</span>
            <button data-inc="${item.productId}">+</button>
          </div>
          <span class="cart-item-price">${formatPrice(item.subtotal)}</span>
        </div>
        <button class="cart-item-remove" data-remove="${item.productId}">Remove</button>
      </div>
    </div>`
    )
    .join("");

  $("#summary-subtotal").textContent = formatPrice(cart.subtotal);
  $("#summary-shipping").textContent = cart.shipping === 0 ? "FREE" : formatPrice(cart.shipping);
  $("#summary-tax").textContent = formatPrice(cart.tax);
  $("#summary-total").textContent = formatPrice(cart.total);
  $("#checkout-total").textContent = formatPrice(cart.total);

  const freeMsg = $("#free-shipping-msg");
  if (cart.subtotal > 0 && cart.subtotal < 100) {
    freeMsg.textContent = `Add ${formatPrice(100 - cart.subtotal)} more for free shipping!`;
    freeMsg.classList.remove("hidden");
  } else {
    freeMsg.classList.add("hidden");
  }

  bindCartEvents(cart);
}

function bindCartEvents(cart) {
  $("#cart-items").querySelectorAll("[data-inc]").forEach((btn) => {
    btn.onclick = async () => {
      const id = Number(btn.dataset.inc);
      const item = cart.items.find((i) => i.productId === id);
      await api("/api/cart/update", {
        method: "POST",
        body: JSON.stringify({ productId: id, quantity: item.quantity + 1 }),
      });
      await loadCart();
    };
  });

  $("#cart-items").querySelectorAll("[data-dec]").forEach((btn) => {
    btn.onclick = async () => {
      const id = Number(btn.dataset.dec);
      const item = cart.items.find((i) => i.productId === id);
      await api("/api/cart/update", {
        method: "POST",
        body: JSON.stringify({ productId: id, quantity: item.quantity - 1 }),
      });
      await loadCart();
    };
  });

  $("#cart-items").querySelectorAll("[data-remove]").forEach((btn) => {
    btn.onclick = async () => {
      await api("/api/cart/remove", {
        method: "POST",
        body: JSON.stringify({ productId: Number(btn.dataset.remove) }),
      });
      await loadCart();
      showToast("Item removed");
    };
  });
}

async function loadCart() {
  const cart = await api("/api/cart");
  renderCart(cart);
}

function renderWishlist() {
  const items = state.wishlist
    .map((id) => state.products.find((p) => p.id === id))
    .filter(Boolean);

  $("#wishlist-empty").classList.toggle("hidden", items.length > 0);
  $("#wishlist-items").innerHTML = items.length
    ? items
        .map(
          (p) => `
      <div class="cart-item">
        <div class="cart-item-image" style="background:${gradientFor(p.id)}20"><span>${p.image}</span></div>
        <div class="cart-item-details">
          <div class="cart-item-name">${p.name}</div>
          <div class="cart-item-brand">${p.brand}</div>
          <div class="cart-item-bottom">
            <span class="cart-item-price">${formatPrice(p.price)}</span>
            <button class="btn btn-primary btn-sm" data-wl-add="${p.id}">Add to Cart</button>
          </div>
          <button class="cart-item-remove" data-wl-remove="${p.id}">Remove</button>
        </div>
      </div>`
        )
        .join("")
    : "";

  $("#wishlist-items").querySelectorAll("[data-wl-add]").forEach((btn) => {
    btn.onclick = async () => {
      await api("/api/cart/add", {
        method: "POST",
        body: JSON.stringify({ productId: Number(btn.dataset.wlAdd) }),
      });
      await loadCart();
      showToast("Added to cart from wishlist");
    };
  });

  $("#wishlist-items").querySelectorAll("[data-wl-remove]").forEach((btn) => {
    btn.onclick = () => toggleWishlist(Number(btn.dataset.wlRemove));
  });
}

function openOverlay(overlaySel, panelSel) {
  $(overlaySel).classList.remove("hidden");
  $(panelSel).classList.remove("hidden");
  requestAnimationFrame(() => {
    $(overlaySel).classList.add("visible");
    $(panelSel).classList.add("open");
  });
  document.body.style.overflow = "hidden";
}

function closeOverlay(overlaySel, panelSel) {
  $(overlaySel).classList.remove("visible");
  $(panelSel).classList.remove("open");
  setTimeout(() => {
    $(overlaySel).classList.add("hidden");
    $(panelSel).classList.add("hidden");
    document.body.style.overflow = "";
  }, 350);
}

function openCart() {
  openOverlay("#cart-overlay", "#cart-drawer");
}

function closeCart() {
  closeOverlay("#cart-overlay", "#cart-drawer");
}

function openWishlist() {
  renderWishlist();
  openOverlay("#wishlist-overlay", "#wishlist-drawer");
}

function closeWishlist() {
  closeOverlay("#wishlist-overlay", "#wishlist-drawer");
}

function openCheckout() {
  if (!state.cart?.items.length) return;
  $("#checkout-form").classList.remove("hidden");
  $("#order-success").classList.add("hidden");
  openOverlay("#checkout-overlay", "#checkout-modal");
}

function closeCheckout() {
  closeOverlay("#checkout-overlay", "#checkout-modal");
}

function resetFilters() {
  state.filters = { category: "All", search: "", sort: "featured", priceRanges: [], minRating: 0 };
  $("#search-input").value = "";
  $("#sort-select").value = "featured";
  $$('input[type="checkbox"]').forEach((cb) => (cb.checked = false));
  renderCategories();
  loadProducts();
}

function setupEvents() {
  let searchTimer;
  $("#search-input").addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    const val = e.target.value.trim();
    $("#search-clear").classList.toggle("hidden", !val);
    searchTimer = setTimeout(() => {
      state.filters.search = val;
      loadProducts();
    }, 300);
  });

  $("#search-clear").addEventListener("click", () => {
    $("#search-input").value = "";
    state.filters.search = "";
    $("#search-clear").classList.add("hidden");
    loadProducts();
  });

  $("#sort-select").addEventListener("change", (e) => {
    state.filters.sort = e.target.value;
    loadProducts();
  });

  $$('input[data-price]').forEach((cb) => {
    cb.addEventListener("change", () => {
      state.filters.priceRanges = [...$$('input[data-price]:checked')].map((c) => c.dataset.price);
      renderProducts();
    });
  });

  $$('input[data-rating]').forEach((cb) => {
    cb.addEventListener("change", () => {
      const checked = [...$$('input[data-rating]:checked')];
      state.filters.minRating = checked.length
        ? Math.min(...checked.map((c) => parseFloat(c.dataset.rating)))
        : 0;
      renderProducts();
    });
  });

  $$(".view-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = btn.dataset.view;
      $$(".view-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderProducts();
    });
  });

  $$('[data-action="cart"]').forEach((el) => el.addEventListener("click", openCart));
  $$('[data-action="wishlist"]').forEach((el) => el.addEventListener("click", openWishlist));
  $$('[data-action="shop-now"], [data-action="home"]').forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      closeCart();
      closeWishlist();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
  $$('[data-action="deals"]').forEach((el) => {
    el.addEventListener("click", () => {
      state.filters.sort = "price-desc";
      $("#sort-select").value = "price-desc";
      loadProducts();
      document.querySelector(".catalog")?.scrollIntoView({ behavior: "smooth" });
    });
  });
  $$('[data-action="reset-filters"]').forEach((el) => el.addEventListener("click", resetFilters));
  $$('[data-action="continue-shopping"]').forEach((el) => {
    el.addEventListener("click", () => {
      closeCheckout();
      resetFilters();
    });
  });

  $("#close-cart").addEventListener("click", closeCart);
  $("#cart-overlay").addEventListener("click", closeCart);
  $("#close-wishlist").addEventListener("click", closeWishlist);
  $("#wishlist-overlay").addEventListener("click", closeWishlist);
  $("#close-modal").addEventListener("click", closeProductModal);
  $("#modal-overlay").addEventListener("click", closeProductModal);
  $("#close-checkout").addEventListener("click", closeCheckout);
  $("#checkout-overlay").addEventListener("click", closeCheckout);

  $("#checkout-btn").addEventListener("click", () => {
    closeCart();
    setTimeout(openCheckout, 400);
  });

  $("#clear-cart-btn").addEventListener("click", async () => {
    await api("/api/cart/clear", { method: "POST" });
    await loadCart();
    showToast("Cart cleared");
  });

  $("#checkout-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const result = await api("/api/cart/checkout", { method: "POST" });
      $("#checkout-form").classList.add("hidden");
      $("#order-success").classList.remove("hidden");
      $("#order-message").textContent = `${result.message} Total: ${formatPrice(result.total)}`;
      $("#order-id").textContent = result.orderId?.toUpperCase() || "—";
      await loadCart();
    } catch {
      showToast("Cart is empty");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeCart();
      closeWishlist();
      closeProductModal();
      closeCheckout();
    }
  });
}

async function init() {
  try {
    setupEvents();
    updateWishlistBadge();
    state.categories = await api("/api/categories");
    state.products = await api("/api/products");
    renderCategories();
    renderProducts();
    await loadCart();
  } catch (err) {
    $("#loading").classList.add("hidden");
    $("#product-grid").innerHTML = `<div class="empty-state"><h3>Failed to connect</h3><p>Make sure the server is running: go run main.go</p></div>`;
    console.error(err);
  }
}

init();
