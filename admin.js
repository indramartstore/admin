
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  // Supabase configuration
  const url = String(window.INDRA_SUPABASE_URL || "").trim();

  const key = String(window.INDRA_SUPABASE_PUBLISHABLE_KEY || "")
    .trim()
    .replace(/[^\x20-\x7E]/g, "");

  const client = url && key && !key.includes("PASTE_") && window.supabase
    ? window.supabase.createClient(url, key)
    : null;

  let currentUser = null;
  let products = [];
  let categories = [];
  let controls = null;

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  const say = (id, message, error = false) => {
    const el = $(id);
    if (!el) return;
    el.textContent = message;
    el.classList.toggle("error", error);
  };

  const money = value =>
    value == null || value === ""
      ? "Price not set"
      : "₹" + Number(value).toFixed(2);

  const isAdmin = async user => {
    const { data, error } = await client
      .from("profiles")
      .select("role,full_name")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw error;

    if (String(data?.role || "").toLowerCase() !== "admin") {
      throw new Error(
        "इस अकाउंट को Admin permission नहीं मिली। profiles table में role = admin होना चाहिए।"
      );
    }

    return data;
  };

  // ADMIN-ONLY WEB PUSH: token is stored against the authenticated admin account.
  async function enableAdminPush() {
    const button = $("enablePushBtn");
    button.disabled = true;
    say("pushMsg", "Notification permission माँगी जा रही है...");
    try {
      if (!currentUser) throw new Error("पहले Admin login करें।");
      if (!window.firebase || !window.INDRA_FIREBASE_CONFIG || !window.INDRA_FIREBASE_VAPID_KEY) throw new Error("Firebase Web configuration नहीं मिली।");
      if (!("serviceWorker" in navigator) || !("Notification" in window)) throw new Error("इस browser में Web Push उपलब्ध नहीं है। Chrome में Admin Panel खोलें।");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notification permission Allow करें, फिर दोबारा कोशिश करें।");
      if (!firebase.apps.length) firebase.initializeApp(window.INDRA_FIREBASE_CONFIG);
      const registration = await navigator.serviceWorker.register("./firebase-messaging-sw.js");
      const messaging = firebase.messaging();
      const token = await messaging.getToken({ vapidKey: window.INDRA_FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration });
      if (!token) throw new Error("FCM token नहीं मिला। Chrome notification permission और HTTPS जाँचें।");
      const { error } = await client.from("admin_push_subscriptions").upsert({ user_id: currentUser.id, fcm_token: token, updated_at: new Date().toISOString() }, { onConflict: "fcm_token" });
      if (error) throw error;
      say("pushMsg", "इस Admin फोन पर order notifications चालू हो गई हैं।");
      messaging.onMessage(payload => {
        const title = payload?.notification?.title || "Indra Mart - New Order";
        const body = payload?.notification?.body || "आपके store पर नई order आई है।";
        if (Notification.permission === "granted") new Notification(title, { body, icon: "./icon-192.png" });
      });
    } catch (err) {
      say("pushMsg", err.message || String(err), true);
    } finally {
      button.disabled = false;
    }
  }

  $("enablePushBtn").addEventListener("click", enableAdminPush);

  async function start() {
    if (!client) {
      say(
        "loginMsg",
        "config.js में Supabase URL और publishable key जाँचें।",
        true
      );
      return;
    }

    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;

      if (data?.session) {
        await enter(data.session.user);
      }
    } catch (err) {
      say("loginMsg", err.message || String(err), true);
    }
  }

  async function enter(user) {
    try {
      const profile = await isAdmin(user);

      currentUser = user;

      $("loginView").classList.add("hidden");
      $("appView").classList.remove("hidden");
      $("logoutBtn").classList.remove("hidden");

      $("welcomeText").textContent =
        "Welcome, " + (profile.full_name || user.email || "Admin");

      await Promise.all([
        loadCategories(),
        loadProducts(),
        loadOrders(),
        loadControls()
      ]);

    } catch (err) {
      say("loginMsg", err.message || String(err), true);

      if (user) {
        await client.auth.signOut();
      }
    }
  }

  // ADMIN LOGIN
  $("loginForm").addEventListener("submit", async e => {
    e.preventDefault();

    if (!client) {
      say("loginMsg", "Supabase settings जाँचें।", true);
      return;
    }

    const email = $("email").value.trim();
    const password = $("password").value;

    if (!email || !password) {
      say("loginMsg", "Email और Password दोनों भरें।", true);
      return;
    }

    const loginButton = $("loginForm").querySelector(
      'button[type="submit"]'
    );

    if (loginButton) loginButton.disabled = true;

    say("loginMsg", "Logging in...");

    try {
      const { data, error } = await client.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      await enter(data.user);

    } catch (err) {
      say(
        "loginMsg",
        err.message || "Login failed. Please try again.",
        true
      );
    } finally {
      if (loginButton) loginButton.disabled = false;
    }
  });

  // LOGOUT
  $("logoutBtn").addEventListener("click", async () => {
    if (client) await client.auth.signOut();
    location.reload();
  });

  // TABS
  document.querySelectorAll(".tab").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(x =>
        x.classList.toggle("active", x === btn)
      );

      [
        "productsSection",
        "categoriesSection",
        "ordersSection",
        "settingsSection"
      ].forEach(id => {
        $(id).classList.toggle("hidden", id !== btn.dataset.tab);
      });
    });
  });

  $("showAddProduct").addEventListener("click", () => openProductForm());

  $("cancelProduct").addEventListener("click", () => {
    $("productForm").classList.add("hidden");
    $("productForm").reset();
  });

  $("productSearch").addEventListener("input", renderProducts);
  $("productCategoryFilter").addEventListener("change", renderProducts);
  $("refreshOrders").addEventListener("click", loadOrders);

  // CATEGORIES
  async function loadCategories() {
    const { data, error } = await client
      .from("categories")
      .select("*")
      .order("name");

    if (error) {
      say("categoryMsg", "Categories: " + error.message, true);
      return;
    }

    categories = data || [];
    renderCategories();
    fillCategorySelects();
  }

  function fillCategorySelects() {
    const options = categories.map(c =>
      `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`
    ).join("");

    $("productCategory").innerHTML =
      '<option value="">Select category</option>' + options;

    $("productCategoryFilter").innerHTML =
      '<option value="">All categories</option>' + options;
  }

  function renderCategories() {
    $("categoryList").innerHTML = categories.length
      ? categories.map(c => `
          <div class="category-row">
            <strong>${escapeHtml(c.name)}</strong>
            <button class="btn btn-light tiny"
              data-category-delete="${escapeHtml(c.id)}">
              Delete
            </button>
          </div>
        `).join("")
      : '<div class="empty">अभी कोई category नहीं है।</div>';

    document.querySelectorAll("[data-category-delete]").forEach(b => {
      b.addEventListener("click", async () => {
        if (!confirm(
          "इस category को delete करें? जिन products में यह category है, पहले उन्हें दूसरी category दें।"
        )) return;

        const { error } = await client
          .from("categories")
          .delete()
          .eq("id", b.dataset.categoryDelete);

        if (error) {
          say("categoryMsg", error.message, true);
          return;
        }

        await loadCategories();
        await loadProducts();
      });
    });
  }

  $("categoryForm").addEventListener("submit", async e => {
    e.preventDefault();

    const name = $("categoryName").value.trim();
    if (!name) return;

    const { error } = await client
      .from("categories")
      .insert({ name });

    if (error) {
      say("categoryMsg", error.message, true);
      return;
    }

    $("categoryName").value = "";
    say("categoryMsg", "Category added.");
    await loadCategories();
  });

  // PRODUCTS
  async function loadProducts() {
    $("productList").innerHTML =
      '<div class="empty">Loading products...</div>';

    const { data, error } = await client
      .from("products")
      .select("*")
      .order("name_en");

    if (error) {
      $("productList").innerHTML =
        '<div class="empty">Products error: ' +
        escapeHtml(error.message) + '</div>';
      return;
    }

    products = data || [];
    renderProducts();

    $("statProducts").textContent =
      products.filter(p => p.is_active !== false).length;
  }

  function renderProducts() {
    const q = $("productSearch").value.trim().toLowerCase();
    const cat = $("productCategoryFilter").value;

    const rows = products.filter(p =>
      (!cat || p.category === cat) &&
      [
        p.name_en,
        p.name_hi,
        p.brand,
        p.category
      ].join(" ").toLowerCase().includes(q)
    );

    $("productList").innerHTML = rows.length
      ? rows.map(p => `
          <article class="product-row">
            <img
              src="${escapeHtml(p.image_url || "https://placehold.co/100x100?text=Product")}"
              alt=""
            >

            <div>
              <h3>${escapeHtml(p.name_hi || p.name_en)}</h3>
              <small>${escapeHtml(p.name_en || "")} · ${escapeHtml(p.category || "")}</small>
              <small>${escapeHtml(p.brand || "")} ${escapeHtml(p.pack_size || "")}</small>
            </div>

            <div>
              <strong>${escapeHtml(money(p.price))}</strong>
              <small>${escapeHtml(p.unit || "PC")}</small>
            </div>

            <div class="stock-col">
              <small>Stock</small>
              <strong>${escapeHtml(p.stock ?? 0)}</strong>
              <small>${p.is_active === false ? "Hidden" : "Visible"}</small>
            </div>

            <div class="product-actions">
              <button class="btn btn-light tiny" data-edit="${escapeHtml(p.id)}">Edit</button>
              <button class="btn btn-light tiny" data-toggle="${escapeHtml(p.id)}">
                ${p.is_active === false ? "Show" : "Hide"}
              </button>
            </div>
          </article>
        `).join("")
      : '<div class="empty">कोई product नहीं मिला।</div>';

    document.querySelectorAll("[data-edit]").forEach(b => {
      b.addEventListener("click", () => {
        openProductForm(
          products.find(p => String(p.id) === b.dataset.edit)
        );
      });
    });

    document.querySelectorAll("[data-toggle]").forEach(b => {
      b.addEventListener("click", async () => {
        const p = products.find(x => String(x.id) === b.dataset.toggle);

        const { error } = await client
          .from("products")
          .update({
            is_active: p.is_active === false,
            updated_at: new Date().toISOString()
          })
          .eq("id", p.id);

        if (error) {
          alert(error.message);
          return;
        }

        await loadProducts();
      });
    });
  }

  function openProductForm(p = null) {
    $("productForm").reset();
    $("productForm").classList.remove("hidden");

    $("productId").value = p?.id || "";
    $("productFormTitle").textContent =
      p ? "Edit Product" : "Add New Product";

    $("nameEn").value = p?.name_en || "";
    $("nameHi").value = p?.name_hi || "";
    $("productCategory").value = p?.category || "";
    $("brand").value = p?.brand || "";
    $("packSize").value = p?.pack_size || "";
    $("unit").value = p?.unit || "PC";
    $("sellingType").value = p?.selling_type || "unit";
    $("baseGrams").value = p?.base_unit_grams || 1000;
    $("price").value = p?.price ?? "";
    $("stock").value = p?.stock ?? 0;
    $("description").value = p?.description || "";

    $("productForm").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  $("productForm").addEventListener("submit", async e => {
    e.preventDefault();

    const id = $("productId").value;
    const file = $("photo").files?.[0];

    const row = {
      name_en: $("nameEn").value.trim(),
      name_hi: $("nameHi").value.trim() || null,
      category: $("productCategory").value,
      brand: $("brand").value.trim() || null,
      pack_size: $("packSize").value.trim() || null,
      unit: $("unit").value,
      selling_type: $("sellingType").value,
      base_unit_grams: Number($("baseGrams").value || 1000),
      price: $("price").value === ""
        ? null
        : Number($("price").value),
      stock: Number($("stock").value || 0),
      description: $("description").value.trim(),
      description_en: $("description").value.trim(),
      updated_at: new Date().toISOString()
    };

    if (!row.name_en || !row.category) {
      say("productMsg", "Product name और category जरूरी हैं।", true);
      return;
    }

    if (row.price !== null &&
        (!Number.isFinite(row.price) || row.price < 0)) {
      say("productMsg", "Price सही डालें।", true);
      return;
    }

    if (!Number.isFinite(row.stock) || row.stock < 0) {
      say("productMsg", "Stock सही डालें।", true);
      return;
    }

    if (file &&
        (!file.type.startsWith("image/") ||
         file.size > 5 * 1024 * 1024)) {
      say("productMsg", "Image 5 MB से छोटी होनी चाहिए।", true);
      return;
    }

    const btn = $("saveProductBtn");
    btn.disabled = true;
    say("productMsg", "Saving...");

    try {
      if (file) {
        const path =
          `products/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

        const { error: upErr } = await client
          .storage
          .from("product-images")
          .upload(path, file, {
            upsert: false,
            contentType: file.type
          });

        if (upErr) throw upErr;

        row.image_url = client
          .storage
          .from("product-images")
          .getPublicUrl(path).data.publicUrl;
      }

      if (id) {
        const { error } = await client
          .from("products")
          .update(row)
          .eq("id", id);

        if (error) throw error;

      } else {
        row.is_active = true;

        const { error } = await client
          .from("products")
          .insert(row);

        if (error) throw error;
      }

      say("productMsg", "Product saved successfully.");

      $("productForm").reset();
      $("productForm").classList.add("hidden");

      await loadProducts();

    } catch (err) {
      say("productMsg", err.message || String(err), true);

    } finally {
      btn.disabled = false;
    }
  });

  // ORDERS
  async function loadOrders() {
    $("ordersList").innerHTML =
      '<div class="empty">Loading orders...</div>';

    const { data, error } = await client
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      $("ordersList").innerHTML =
        '<div class="empty">Orders error: ' +
        escapeHtml(error.message) + '</div>';
      return;
    }

    const rows = data || [];

    $("statOrders").textContent = rows.length;

    $("statPending").textContent =
      rows.filter(o => o.status === "pending" || !o.status).length;

    $("ordersList").innerHTML = rows.length
      ? rows.map(o => `
          <article class="order-card">
            <div class="order-top">
              <span>Order #${escapeHtml(String(o.order_number || String(o.id).slice(0, 8).toUpperCase()))}</span>
              <span>${escapeHtml(money(o.total_amount ?? o.total))}</span>
            </div>

            <p>
              <strong>${escapeHtml(o.customer_name || o.name || "Customer")}</strong>
              · ${escapeHtml(o.phone || "")}
            </p>

            <p>${escapeHtml(o.address || o.delivery_address || "")}</p>

            <small class="muted">${escapeHtml(o.created_at || "")}</small>

            <p class="muted">
              ${escapeHtml((Array.isArray(o.items) ? o.items.map(i => `${i.product_name_hi || i.name || i.product_name || "Item"} × ${i.quantity || 1}`).join(" · ") : (typeof o.items === "string" ? o.items : JSON.stringify(o.items || []))))}
            </p>
            <p><b>Payment:</b> ${escapeHtml(String(o.payment_status || "pending_verification").replaceAll("_", " ").toUpperCase())} · UPI · UTR: ${escapeHtml(o.payment_utr || "Not submitted")}</p>
            ${o.status === "pending" && (o.payment_status || "pending_verification") === "pending_verification" ? `<div class="order-payment-actions"><button type="button" class="btn btn-primary" data-payment-decision="verified" data-order-id="${escapeHtml(o.id)}">Verify Payment</button><button type="button" class="btn btn-light" data-payment-decision="rejected" data-order-id="${escapeHtml(o.id)}">Reject Payment</button></div>` : ""}
            <label>
              Order status
              <select data-order-status="${escapeHtml(o.id)}" ${o.payment_status !== "verified" && o.status === "pending" ? "disabled" : ""}>
                ${[
                  "pending",
                  "confirmed",
                  "preparing",
                  "out_for_delivery",
                  "delivered",
                  "cancelled"
                ].map(s => `
                  <option value="${s}" ${
                    (o.status || "pending") === s ? "selected" : ""
                  }>
                    ${s.replaceAll("_", " ")}
                  </option>
                `).join("")}
              </select>
            </label>
          </article>
        `).join("")
      : '<div class="empty">अभी कोई order नहीं है।</div>';

    document.querySelectorAll("[data-payment-decision]").forEach(button => {
      button.addEventListener("click", async () => {
        const decision = button.dataset.paymentDecision;
        const id = button.dataset.orderId;
        if (decision === "verified" && !confirm("क्या UPI payment bank/UPI app में verify हो गया है? तभी Confirm करें।")) return;
        button.disabled = true;
        const user = (await client.auth.getUser()).data?.user;
        const { error } = await client.from("orders").update({
          payment_status: decision,
          payment_verified_at: decision === "verified" ? new Date().toISOString() : null,
          payment_verified_by: decision === "verified" ? (user?.id || null) : null,
          updated_at: new Date().toISOString()
        }).eq("id", id);
        button.disabled = false;
        if (error) { alert("Payment update error: " + error.message); return; }
        await loadOrders();
      });
    });

    document.querySelectorAll("[data-order-status]").forEach(sel => {
      sel.addEventListener("change", async () => {
        const old = sel.dataset.old;
        if (sel.value === "confirmed") {
          const order = rows.find(o => String(o.id) === String(sel.dataset.orderStatus));
          if (order && order.payment_status !== "verified") {
            alert("पहले UPI Payment Verify करें।");
            sel.value = old;
            return;
          }
        }
        sel.disabled = true;

        const { error } = await client
          .from("orders")
          .update({ status: sel.value })
          .eq("id", sel.dataset.orderStatus);

        sel.disabled = false;

        if (error) {
          alert(error.message);
          sel.value = old;
          return;
        }

        sel.dataset.old = sel.value;
      });
    });

    document.querySelectorAll("[data-order-status]").forEach(s => {
      s.dataset.old = s.value;
    });
  }

  // STORE SETTINGS
  async function loadControls() {
    const { data, error } = await client
      .from("store_controls")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      say("settingsMsg", "Settings: " + error.message, true);
      return;
    }

    controls = data || {
      accepting_orders: true,
      accepting_cod: true,
      accepting_upi: true
    };

    $("acceptOrders").checked = controls.accepting_orders !== false;
    $("acceptCOD").checked = controls.accepting_cod !== false;
    $("acceptUPI").checked = controls.accepting_upi !== false;
  }

  $("saveSettings").addEventListener("click", async () => {
    const row = {
      id: 1,
      accepting_orders: $("acceptOrders").checked,
      accepting_cod: $("acceptCOD").checked,
      accepting_upi: $("acceptUPI").checked,
      updated_at: new Date().toISOString()
    };

    const { error } = await client
      .from("store_controls")
      .upsert(row, { onConflict: "id" });

    if (error) {
      say("settingsMsg", error.message, true);
      return;
    }

    say("settingsMsg", "Store settings saved. Accept Orders is the manual ON/OFF control; scheduled closing from 1:00 AM to 6:00 AM remains automatic.");
  });

  // START ADMIN PANEL
  start();

})();
