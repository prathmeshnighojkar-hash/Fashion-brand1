/* =====================================================================
   RedCox Clothing — Unified Site Engine (site.js)
   Handles: mobile drawer, persistent cart + drawer + checkout,
            product filtering/search/sort, contact form validation,
            login/signup auth (localStorage), and toast notifications.
   ===================================================================== */

(function () {
  const CART_KEY = 'redcox_cart';
  const USERS_KEY = 'redcox_users';
  const SESSION_KEY = 'redcox_session';
  const CONTACT_KEY = 'redcox_contact_messages';
  const ORDERS_KEY = 'redcox_orders';

  const FREE_SHIPPING_THRESHOLD = 999;
  const SHIPPING_FEE = 99;

  // ---------- Helpers ----------
  function readJson(key, fallback) {
    try {
      const val = JSON.parse(localStorage.getItem(key) || 'null');
      return val === null ? fallback : val;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota issues
    }
  }

  function formatINR(amount) {
    return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isValidEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  }

  function genId(prefix) {
    return `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
  }

  // ---------- Toast ----------
  let toastEl = null;
  let toastTimer = null;

  function ensureToast() {
    if (toastEl) return toastEl;
    toastEl = document.getElementById('rcxToast');
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'rcxToast';
      toastEl.className = 'rcx-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    return toastEl;
  }

  function showToast(html) {
    const el = ensureToast();
    el.innerHTML = html;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
  }

  // ---------- Mobile Menu ----------
  function initMobileMenu() {
    const toggle = document.getElementById('menuToggle');
    const menu = document.getElementById('mobileMenu');
    if (!toggle || !menu) return;

    toggle.addEventListener('click', () => {
      const open = menu.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      const icon = toggle.querySelector('i');
      if (icon) icon.className = open ? 'fas fa-times' : 'fas fa-bars';
    });

    menu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        menu.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        const icon = toggle.querySelector('i');
        if (icon) icon.className = 'fas fa-bars';
      });
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 960 && menu.classList.contains('open')) {
        menu.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        const icon = toggle.querySelector('i');
        if (icon) icon.className = 'fas fa-bars';
      }
    });
  }

  // ---------- Cart State & Slide-Over Drawer ----------
  let cartView = 'cart'; // 'cart' | 'checkout' | 'success'
  let selectedPayment = 'card';
  let lastOrder = null;

  function getCart() {
    const data = readJson(CART_KEY, []);
    return Array.isArray(data) ? data : [];
  }

  function saveCart(items) {
    writeJson(CART_KEY, items);
    updateCartBadges();
  }

  function getCartCount() {
    return getCart().reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
  }

  function getCartSubtotal() {
    return getCart().reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 1), 0);
  }

  function updateCartBadges() {
    const count = getCartCount();
    document.querySelectorAll('.cart-count, #cart-Count').forEach((el) => {
      el.textContent = String(count);
    });
  }

  function addToCart(product) {
    const items = getCart();
    const existing = items.find((i) => i.id === product.id);
    if (existing) {
      existing.qty += 1;
    } else {
      items.push({
        id: product.id,
        name: product.name,
        price: Number(product.price),
        category: product.category || 'fashion',
        image: product.image,
        qty: 1,
      });
    }
    saveCart(items);
    if (document.getElementById('rcxCartDrawer')?.classList.contains('open')) {
      renderDrawer();
    }
    showToast(
      `<i class="fas fa-check-circle"></i> <span><strong>${escapeHtml(product.name)}</strong> added to cart.</span> <button type="button" data-open-cart="true">View Cart</button>`
    );
  }

  function ensureDrawerMarkup() {
    if (document.getElementById('rcxCartDrawer')) return;

    const backdrop = document.createElement('div');
    backdrop.id = 'rcxDrawerBackdrop';
    backdrop.className = 'rcx-drawer-backdrop';

    const drawer = document.createElement('aside');
    drawer.id = 'rcxCartDrawer';
    drawer.className = 'rcx-cart-drawer';
    drawer.setAttribute('aria-label', 'Shopping Cart');
    drawer.innerHTML = `
      <div class="rcx-drawer-head">
        <h3 id="rcxDrawerTitle"><i class="fas fa-shopping-bag"></i> Shopping Cart</h3>
        <button type="button" class="rcx-drawer-close" id="rcxCloseDrawer" aria-label="Close cart">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="rcx-drawer-body" id="rcxDrawerBody"></div>
      <div class="rcx-drawer-foot" id="rcxDrawerFoot"></div>
    `;

    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);

    backdrop.addEventListener('click', closeCartDrawer);
    drawer.querySelector('#rcxCloseDrawer').addEventListener('click', closeCartDrawer);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawer.classList.contains('open')) closeCartDrawer();
    });
  }

  function openCartDrawer() {
    ensureDrawerMarkup();
    cartView = 'cart';
    renderDrawer();
    document.getElementById('rcxDrawerBackdrop').classList.add('open');
    document.getElementById('rcxCartDrawer').classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeCartDrawer() {
    document.getElementById('rcxDrawerBackdrop')?.classList.remove('open');
    document.getElementById('rcxCartDrawer')?.classList.remove('open');
    document.body.style.overflow = '';
  }

  function renderDrawer() {
    const titleEl = document.getElementById('rcxDrawerTitle');
    const bodyEl = document.getElementById('rcxDrawerBody');
    const footEl = document.getElementById('rcxDrawerFoot');
    if (!bodyEl || !footEl) return;

    const items = getCart();
    const subtotal = getCartSubtotal();
    const shipping = items.length === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const total = subtotal + shipping;

    if (cartView === 'success' && lastOrder) {
      titleEl.innerHTML = '<i class="fas fa-check-circle"></i> Order Confirmed';
      bodyEl.innerHTML = `
        <div class="rcx-success-panel show" style="margin-top: 1rem;">
          <div class="rcx-success-icon"><i class="fas fa-check"></i></div>
          <h3>Thank you, ${escapeHtml(lastOrder.name)}!</h3>
          <p>Your RedCox Clothing order has been placed successfully and will be shipped to ${escapeHtml(lastOrder.city)}.</p>
          <div class="rcx-ref-pill">Order ID: ${escapeHtml(lastOrder.id)}</div>
          <p style="font-weight:700; color:#064e3b;">Total Paid (${escapeHtml(lastOrder.payment.toUpperCase())}): ${formatINR(lastOrder.total)}</p>
        </div>
      `;
      footEl.innerHTML = `
        <button type="button" class="rcx-btn rcx-btn-primary" style="width:100%;" id="rcxContinueAfterOrder">
          <i class="fas fa-bag-shopping"></i> Continue Shopping
        </button>
      `;
      footEl.querySelector('#rcxContinueAfterOrder').addEventListener('click', closeCartDrawer);
      return;
    }

    if (cartView === 'checkout') {
      titleEl.innerHTML = '<i class="fas fa-lock"></i> Checkout';
      const session = readJson(SESSION_KEY, null);
      bodyEl.innerHTML = `
        <button type="button" class="rcx-btn rcx-btn-outline" style="padding:0.45rem 0.9rem; font-size:0.82rem; margin-bottom:1rem;" id="rcxBackToCart">
          <i class="fas fa-arrow-left"></i> Back to Cart
        </button>
        <form class="rcx-form" id="rcxCheckoutForm" novalidate>
          <div class="rcx-field">
            <label for="coName">Full Name <span class="rcx-req">*</span></label>
            <input id="coName" type="text" value="${escapeHtml(session?.name || '')}" placeholder="Enter your full name" required>
            <div class="rcx-error-msg"></div>
          </div>
          <div class="rcx-field">
            <label for="coEmail">Email Address <span class="rcx-req">*</span></label>
            <input id="coEmail" type="email" value="${escapeHtml(session?.email || '')}" placeholder="you@example.com" required>
            <div class="rcx-error-msg"></div>
          </div>
          <div class="rcx-field">
            <label for="coAddress">Shipping Address <span class="rcx-req">*</span></label>
            <input id="coAddress" type="text" placeholder="House no., street, landmark" required>
            <div class="rcx-error-msg"></div>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem;">
            <div class="rcx-field">
              <label for="coCity">City <span class="rcx-req">*</span></label>
              <input id="coCity" type="text" placeholder="Indore" required>
              <div class="rcx-error-msg"></div>
            </div>
            <div class="rcx-field">
              <label for="coPin">PIN Code <span class="rcx-req">*</span></label>
              <input id="coPin" type="text" placeholder="452001" required>
              <div class="rcx-error-msg"></div>
            </div>
          </div>
          <div class="rcx-field">
            <label>Payment Method</label>
            <div class="rcx-pay-methods">
              <button type="button" class="rcx-pay-opt ${selectedPayment === 'card' ? 'active' : ''}" data-pay="card"><i class="fas fa-credit-card"></i> Card</button>
              <button type="button" class="rcx-pay-opt ${selectedPayment === 'upi' ? 'active' : ''}" data-pay="upi"><i class="fas fa-mobile-screen-button"></i> UPI</button>
              <button type="button" class="rcx-pay-opt ${selectedPayment === 'cod' ? 'active' : ''}" data-pay="cod"><i class="fas fa-truck"></i> COD</button>
            </div>
          </div>
        </form>
      `;
      footEl.innerHTML = `
        <div class="rcx-summary-row"><span>Subtotal (${getCartCount()} items)</span><strong>${formatINR(subtotal)}</strong></div>
        <div class="rcx-summary-row"><span>Delivery</span><strong>${shipping === 0 ? 'FREE' : formatINR(shipping)}</strong></div>
        <div class="rcx-summary-row total"><span>Total Payable</span><span>${formatINR(total)}</span></div>
        <button type="submit" form="rcxCheckoutForm" class="rcx-btn rcx-btn-primary" style="width:100%;">
          <i class="fas fa-check"></i> Place Order (${formatINR(total)})
        </button>
      `;

      bodyEl.querySelector('#rcxBackToCart').addEventListener('click', () => {
        cartView = 'cart';
        renderDrawer();
      });

      bodyEl.querySelectorAll('.rcx-pay-opt').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedPayment = btn.dataset.pay;
          bodyEl.querySelectorAll('.rcx-pay-opt').forEach((b) => b.classList.toggle('active', b === btn));
        });
      });

      bodyEl.querySelector('#rcxCheckoutForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fields = [
          { id: 'coName', check: (v) => v.length >= 2, msg: 'Enter your full name.' },
          { id: 'coEmail', check: isValidEmail, msg: 'Enter a valid email address.' },
          { id: 'coAddress', check: (v) => v.length >= 6, msg: 'Enter a complete delivery address.' },
          { id: 'coCity', check: (v) => v.length >= 2, msg: 'Enter your city.' },
          { id: 'coPin', check: (v) => /^\d{5,6}$/.test(v), msg: 'Enter a valid 5–6 digit PIN code.' },
        ];
        let invalid = false;
        fields.forEach(({ id, check, msg }) => {
          const inp = document.getElementById(id);
          const group = inp.closest('.rcx-field');
          const err = group.querySelector('.rcx-error-msg');
          const ok = check(inp.value.trim());
          group.classList.toggle('has-error', !ok);
          err.innerHTML = ok ? '' : `<i class="fas fa-exclamation-circle"></i> ${msg}`;
          if (!ok && !invalid) {
            invalid = true;
            inp.focus();
          }
        });
        if (invalid) return;

        lastOrder = {
          id: genId('RCX-ORD'),
          name: document.getElementById('coName').value.trim(),
          email: document.getElementById('coEmail').value.trim(),
          address: document.getElementById('coAddress').value.trim(),
          city: document.getElementById('coCity').value.trim(),
          pin: document.getElementById('coPin').value.trim(),
          payment: selectedPayment,
          items,
          total,
          createdAt: new Date().toISOString(),
        };
        const orders = readJson(ORDERS_KEY, []);
        orders.unshift(lastOrder);
        writeJson(ORDERS_KEY, orders.slice(0, 20));
        saveCart([]);
        cartView = 'success';
        renderDrawer();
      });
      return;
    }

    // Default: Cart items view
    titleEl.innerHTML = `<i class="fas fa-shopping-bag"></i> Shopping Cart (${getCartCount()})`;
    if (items.length === 0) {
      bodyEl.innerHTML = `
        <div class="rcx-cart-empty">
          <i class="fas fa-shopping-cart"></i>
          <h4>Your cart is empty</h4>
          <p>Explore our latest Men, Women &amp; Accessories collections to find your vibe.</p>
          <a href="all-items.html" class="rcx-btn rcx-btn-primary">Browse All Items</a>
        </div>
      `;
      footEl.innerHTML = '';
      return;
    }

    bodyEl.innerHTML = items
      .map(
        (item) => `
        <div class="rcx-cart-item" data-id="${escapeHtml(item.id)}">
          <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}">
          <div class="rcx-cart-item-info">
            <div class="rcx-cart-item-top">
              <div>
                <div class="rcx-cart-item-title">${escapeHtml(item.name)}</div>
                <div style="font-size:0.75rem; color:#6b7280; text-transform:capitalize;">${escapeHtml(item.category)}</div>
              </div>
              <button type="button" class="rcx-cart-remove" data-remove="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.name)}">
                <i class="fas fa-trash-can"></i>
              </button>
            </div>
            <div class="rcx-cart-qty-row">
              <div class="rcx-qty-controls">
                <button type="button" class="rcx-qty-btn" data-qty="${escapeHtml(item.id)}" data-delta="-1" aria-label="Decrease quantity">−</button>
                <span class="rcx-qty-value">${item.qty}</span>
                <button type="button" class="rcx-qty-btn" data-qty="${escapeHtml(item.id)}" data-delta="1" aria-label="Increase quantity">+</button>
              </div>
              <span class="rcx-cart-item-price">${formatINR(item.price * item.qty)}</span>
            </div>
          </div>
        </div>`
      )
      .join('');

    const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
    const shipMsg =
      remaining === 0
        ? '<i class="fas fa-truck-fast"></i> Yay! You unlocked <strong>FREE Delivery</strong>.'
        : `<i class="fas fa-truck"></i> Add <strong>${formatINR(remaining)}</strong> more for free delivery.`;

    footEl.innerHTML = `
      <div class="rcx-ship-note">${shipMsg}</div>
      <div class="rcx-summary-row"><span>Subtotal</span><strong>${formatINR(subtotal)}</strong></div>
      <div class="rcx-summary-row"><span>Delivery</span><strong>${shipping === 0 ? 'FREE' : formatINR(shipping)}</strong></div>
      <div class="rcx-summary-row total"><span>Total</span><span>${formatINR(total)}</span></div>
      <div class="rcx-drawer-actions">
        <button type="button" class="rcx-btn rcx-btn-outline" id="rcxClearCart" aria-label="Clear cart" title="Clear cart">
          <i class="fas fa-trash"></i>
        </button>
        <button type="button" class="rcx-btn rcx-btn-primary" id="rcxGoCheckout">
          Proceed to Checkout <i class="fas fa-arrow-right"></i>
        </button>
      </div>
    `;

    bodyEl.querySelectorAll('[data-qty]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.qty;
        const delta = Number(btn.dataset.delta);
        const list = getCart();
        const found = list.find((i) => i.id === id);
        if (!found) return;
        found.qty += delta;
        const updated = found.qty <= 0 ? list.filter((i) => i.id !== id) : list;
        saveCart(updated);
        renderDrawer();
      });
    });

    bodyEl.querySelectorAll('[data-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.remove;
        saveCart(getCart().filter((i) => i.id !== id));
        renderDrawer();
      });
    });

    footEl.querySelector('#rcxClearCart').addEventListener('click', () => {
      saveCart([]);
      renderDrawer();
    });

    footEl.querySelector('#rcxGoCheckout').addEventListener('click', () => {
      cartView = 'checkout';
      renderDrawer();
    });
  }

  function initCartTriggers() {
    updateCartBadges();

    document.addEventListener('click', (e) => {
      const cartBtn = e.target.closest('#cartTrigger, #promoteCartBtn, [data-open-cart="true"]');
      if (cartBtn) {
        e.preventDefault();
        openCartDrawer();
        return;
      }

      const addBtn = e.target.closest('.rcx-add-btn[data-product-id]');
      if (addBtn) {
        e.preventDefault();
        addToCart({
          id: addBtn.dataset.productId,
          name: addBtn.dataset.productName,
          price: Number(addBtn.dataset.productPrice),
          category: addBtn.dataset.productCategory,
          image: addBtn.dataset.productImage,
        });
        const original = addBtn.innerHTML;
        addBtn.classList.add('added');
        addBtn.innerHTML = '<i class="fas fa-check"></i> Added!';
        setTimeout(() => {
          addBtn.classList.remove('added');
          addBtn.innerHTML = original;
        }, 900);
      }
    });
  }

  // ---------- Product Filtering, Search & Sorting ----------
  function initCatalogControls() {
    const grid = document.getElementById('productGrid');
    if (!grid) return;

    const allCards = Array.from(grid.querySelectorAll('.rcx-product-card'));
    const filterBtns = document.querySelectorAll('.rcx-filter-btn[data-filter]');
    const searchInput = document.getElementById('productSearch');
    const sortSelect = document.getElementById('productSort');
    const resultCount = document.getElementById('resultCount');

    const defaultFilter = grid.dataset.defaultFilter || 'all';
    let currentFilter = defaultFilter;

    // Remember original order
    allCards.forEach((card, idx) => {
      card.dataset.origIndex = String(idx);
    });

    function applyFilters() {
      const query = (searchInput?.value || '').trim().toLowerCase();
      const sortMode = sortSelect?.value || 'featured';

      let visible = allCards.filter((card) => {
        const cat = card.dataset.category || '';
        const name = (card.dataset.name || '').toLowerCase();
        const matchCat = currentFilter === 'all' || cat === currentFilter;
        const matchQuery = !query || name.includes(query) || cat.includes(query);
        return matchCat && matchQuery;
      });

      visible.sort((a, b) => {
        const pa = Number(a.dataset.price) || 0;
        const pb = Number(b.dataset.price) || 0;
        if (sortMode === 'price-asc') return pa - pb;
        if (sortMode === 'price-desc') return pb - pa;
        if (sortMode === 'name-asc') return (a.dataset.name || '').localeCompare(b.dataset.name || '');
        return Number(a.dataset.origIndex) - Number(b.dataset.origIndex);
      });

      allCards.forEach((card) => {
        card.style.display = 'none';
      });
      grid.querySelector('.rcx-empty-products')?.remove();

      visible.forEach((card) => {
        card.style.display = '';
        grid.appendChild(card);
      });

      if (visible.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'rcx-empty-products';
        empty.innerHTML = `
          <i class="fas fa-magnifying-glass"></i>
          <h3>No matching items found</h3>
          <p>Try a different search keyword or reset your filters.</p>
          <button type="button" class="rcx-btn rcx-btn-primary" id="rcxResetFilters">Reset Filters</button>
        `;
        grid.appendChild(empty);
        empty.querySelector('#rcxResetFilters').addEventListener('click', () => {
          currentFilter = defaultFilter;
          if (searchInput) searchInput.value = '';
          if (sortSelect) sortSelect.value = 'featured';
          filterBtns.forEach((b) => b.classList.toggle('active', b.dataset.filter === currentFilter));
          applyFilters();
        });
      }

      if (resultCount) {
        resultCount.textContent = `Showing ${visible.length} item${visible.length === 1 ? '' : 's'}`;
      }
    }

    filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        currentFilter = btn.dataset.filter;
        filterBtns.forEach((b) => b.classList.toggle('active', b === btn));
        applyFilters();
      });
    });

    if (searchInput) searchInput.addEventListener('input', applyFilters);
    if (sortSelect) sortSelect.addEventListener('change', applyFilters);

    applyFilters();
  }

  // ---------- Contact Page Form Validation ----------
  function initContactForm() {
    const form = document.getElementById('contactForm');
    if (!form) return;

    const nameInput = document.getElementById('contact-name');
    const emailInput = document.getElementById('contact-email');
    const subjectInput = document.getElementById('contact-subject');
    const msgInput = document.getElementById('contact-msg');
    const alertBanner = document.getElementById('contactErrorBanner');
    const successPanel = document.getElementById('contactSuccessPanel');
    const refEl = document.getElementById('contactRefCode');
    const summaryEl = document.getElementById('contactSummaryText');
    const resetBtn = document.getElementById('contactNewBtn');

    function setErr(inp, msg) {
      const group = inp.closest('.rcx-field');
      const err = group.querySelector('.rcx-error-msg');
      group.classList.toggle('has-error', Boolean(msg));
      group.classList.toggle('is-valid', !msg);
      err.innerHTML = msg ? `<i class="fas fa-exclamation-circle"></i> ${msg}` : '';
      return !msg;
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v1 = setErr(nameInput, nameInput.value.trim().length < 2 ? 'Please enter your full name.' : '');
      const v2 = setErr(emailInput, !isValidEmail(emailInput.value.trim()) ? 'Please enter a valid email address.' : '');
      const v3 = setErr(subjectInput, subjectInput.value.trim().length < 3 ? 'Please enter a short subject.' : '');
      const v4 = setErr(msgInput, msgInput.value.trim().length < 10 ? 'Message must be at least 10 characters.' : '');

      if (!(v1 && v2 && v3 && v4)) {
        alertBanner.innerHTML = '<i class="fas fa-circle-exclamation"></i> Please fix the highlighted fields before sending.';
        alertBanner.classList.add('show');
        return;
      }

      alertBanner.classList.remove('show');
      const ref = genId('RCX-MSG');
      const messages = readJson(CONTACT_KEY, []);
      messages.unshift({
        ref,
        name: nameInput.value.trim(),
        email: emailInput.value.trim(),
        subject: subjectInput.value.trim(),
        message: msgInput.value.trim(),
        sentAt: new Date().toISOString(),
      });
      writeJson(CONTACT_KEY, messages.slice(0, 25));

      form.style.display = 'none';
      if (refEl) refEl.textContent = `Ticket ID: ${ref}`;
      if (summaryEl) {
        summaryEl.textContent = `Thanks, ${nameInput.value.trim()}! Our support team received your message and will reply to ${emailInput.value.trim()} soon.`;
      }
      successPanel.classList.add('show');
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        form.reset();
        [nameInput, emailInput, subjectInput, msgInput].forEach((inp) => {
          const g = inp.closest('.rcx-field');
          g.classList.remove('has-error', 'is-valid');
          g.querySelector('.rcx-error-msg').textContent = '';
        });
        successPanel.classList.remove('show');
        form.style.display = 'flex';
      });
    }
  }

  // ---------- Auth Session Header & Login/Signup Forms ----------
  function renderAuthHeader() {
    const session = readJson(SESSION_KEY, null);
    if (!session || !session.name) return;

    const firstName = session.name.split(' ')[0];
    document.querySelectorAll('.rcx-auth-links, .auth-links').forEach((container) => {
      container.outerHTML = `
        <div class="rcx-user-chip">
          <i class="fas fa-user-circle"></i>
          <span>Hi, ${escapeHtml(firstName)}</span>
          <button type="button" class="rcx-logout-btn" data-rcx-logout="true">Logout</button>
        </div>
      `;
    });

    document.querySelectorAll('.rcx-mobile-auth, .mobile-auth-row').forEach((container) => {
      container.innerHTML = `
        <a href="all-items.html" style="flex:1;">Hi, ${escapeHtml(firstName)}</a>
        <a href="#" class="signup" data-rcx-logout="true">Logout</a>
      `;
    });

    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-rcx-logout="true"]')) {
        e.preventDefault();
        localStorage.removeItem(SESSION_KEY);
        showToast('<i class="fas fa-right-from-bracket"></i> You have been logged out.');
        setTimeout(() => window.location.reload(), 550);
      }
    });
  }

  function initPasswordToggles() {
    document.querySelectorAll('.rcx-pw-toggle[data-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = document.getElementById(btn.dataset.target);
        if (!inp) return;
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        btn.innerHTML = show ? '<i class="fas fa-eye-slash"></i>' : '<i class="fas fa-eye"></i>';
      });
    });
  }

  function initLoginForm() {
    const form = document.getElementById('loginForm');
    if (!form) return;

    const emailInp = document.getElementById('loginEmail');
    const pwInp = document.getElementById('loginPassword');
    const errBox = document.getElementById('loginErrorBanner');
    const okPanel = document.getElementById('loginSuccessPanel');

    function setErr(inp, msg) {
      const g = inp.closest('.rcx-field');
      g.classList.toggle('has-error', Boolean(msg));
      g.querySelector('.rcx-error-msg').innerHTML = msg ? `<i class="fas fa-exclamation-circle"></i> ${msg}` : '';
      return !msg;
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = emailInp.value.trim().toLowerCase();
      const pw = pwInp.value;

      const v1 = setErr(emailInp, !isValidEmail(email) ? 'Enter a valid email address.' : '');
      const v2 = setErr(pwInp, pw.length < 6 ? 'Password must be at least 6 characters.' : '');
      if (!(v1 && v2)) return;

      const users = readJson(USERS_KEY, []);
      const found = users.find((u) => u.email.toLowerCase() === email);

      if (found && found.password !== pw) {
        errBox.innerHTML = '<i class="fas fa-circle-exclamation"></i> Incorrect password. Please try again.';
        errBox.classList.add('show');
        return;
      }

      errBox.classList.remove('show');
      const sessionUser = found
        ? { name: found.name, email: found.email }
        : { name: email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()), email };

      writeJson(SESSION_KEY, sessionUser);
      form.style.display = 'none';
      okPanel.classList.add('show');
      document.getElementById('loginSuccessText').textContent = `Welcome back, ${sessionUser.name}! Redirecting you to RedCox Clothing...`;
      setTimeout(() => {
        window.location.href = 'index.html';
      }, 1100);
    });
  }

  function initSignupForm() {
    const form = document.getElementById('signupForm');
    if (!form) return;

    const nameInp = document.getElementById('signupName');
    const emailInp = document.getElementById('signupEmail');
    const pwInp = document.getElementById('signupPassword');
    const confirmInp = document.getElementById('signupConfirm');
    const errBox = document.getElementById('signupErrorBanner');
    const okPanel = document.getElementById('signupSuccessPanel');

    function setErr(inp, msg) {
      const g = inp.closest('.rcx-field');
      g.classList.toggle('has-error', Boolean(msg));
      g.querySelector('.rcx-error-msg').innerHTML = msg ? `<i class="fas fa-exclamation-circle"></i> ${msg}` : '';
      return !msg;
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = nameInp.value.trim();
      const email = emailInp.value.trim().toLowerCase();
      const pw = pwInp.value;
      const cf = confirmInp.value;

      const v1 = setErr(nameInp, name.length < 2 ? 'Enter your full name.' : '');
      const v2 = setErr(emailInp, !isValidEmail(email) ? 'Enter a valid email address.' : '');
      const v3 = setErr(pwInp, pw.length < 6 ? 'Password must be at least 6 characters.' : '');
      const v4 = setErr(confirmInp, cf !== pw || !cf ? 'Passwords do not match.' : '');
      if (!(v1 && v2 && v3 && v4)) return;

      const users = readJson(USERS_KEY, []);
      if (users.some((u) => u.email.toLowerCase() === email)) {
        errBox.innerHTML = '<i class="fas fa-circle-exclamation"></i> An account with this email already exists. Please login.';
        errBox.classList.add('show');
        return;
      }

      errBox.classList.remove('show');
      users.push({ name, email, password: pw, createdAt: new Date().toISOString() });
      writeJson(USERS_KEY, users);
      writeJson(SESSION_KEY, { name, email });

      form.style.display = 'none';
      okPanel.classList.add('show');
      document.getElementById('signupSuccessText').textContent = `Account created for ${name}! Taking you to the home page...`;
      setTimeout(() => {
        window.location.href = 'index.html';
      }, 1200);
    });
  }

  // ---------- Initialize Everything ----------
  document.addEventListener('DOMContentLoaded', () => {
    initMobileMenu();
    initCartTriggers();
    initCatalogControls();
    initContactForm();
    renderAuthHeader();
    initPasswordToggles();
    initLoginForm();
    initSignupForm();
  });
})();

