import { filterProducts } from "./search.js";
import { addItem, removeItem, setQuantity, summarize } from "./cart.js";
import { loadCart, saveCart } from "./storage.js";


const productList = document.querySelector("#product-list");
const productsStatus = document.querySelector("#message");
const productCount = document.querySelector("#count");
const productsSection = document.querySelector("#products");
const catalogView = document.querySelector("#catalog-view");
const searchInput = document.querySelector("#search");
const resetButton = document.querySelector("#reset");
const searchResults = document.querySelector("#search-results");
const shopMenu = document.querySelector("#shop-menu");
const shopLinks = document.querySelectorAll(".shop-submenu [data-product-id]");
const heroBackdrop = document.querySelector("#hero-backdrop");
const heroProductImage = document.querySelector("#hero-product-image");
const heroIndex = document.querySelector("#hero-index");
const isProductsPage = document.body.classList.contains("products-page");
const cartList = document.querySelector("#cart");
const cartSummary = document.querySelector("#summary");
const priceFormatter = new Intl.NumberFormat("ko-KR");
const state = { cart: [] };

const navDropdowns = document.querySelectorAll(".site-nav .nav-dropdown");
navDropdowns.forEach((dropdown) => {
  dropdown.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "touch") {
      return;
    }

    navDropdowns.forEach((otherDropdown) => {
      if (otherDropdown !== dropdown) {
        otherDropdown.open = false;
      }
    });
    dropdown.open = true;
  });

  dropdown.addEventListener("pointerleave", () => {
    if (!dropdown.matches(":focus-within")) {
      dropdown.open = false;
    }
  });
});

function createProductCard(product, onAdd) {
  const card = document.createElement("li");
  card.className = "product-card";

  const artwork = document.createElement("div");
  artwork.className = "product-art";

  const image = document.createElement("img");
  image.src = product.image;
  image.alt = `${product.name} 상품 사진`;
  artwork.append(image);

  const info = document.createElement("div");
  info.className = "product-info";

  const id = document.createElement("p");
  id.className = "product-id";
  id.textContent = product.id;

  const name = document.createElement("h3");
  name.className = "product-name";
  name.textContent = product.name;

  const price = document.createElement("p");
  price.className = "product-price";
  price.textContent = `${priceFormatter.format(product.price)}원`;

  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "product-button";
  addButton.textContent = `${product.name} 담기`;
  addButton.addEventListener("click", onAdd);

  info.append(id, name, price, addButton);
  card.append(artwork, info);
  return card;
}


function startHeroSlideshow(products) {
  if (!heroBackdrop || !heroProductImage || !heroIndex) {
    return;
  }

  const slides = products.filter((product) => product.image).slice(0, 3);
  if (slides.length === 0) {
    return;
  }

  let currentSlide = 0;

  function showSlide(index) {
    const product = slides[index];
    heroBackdrop.src = product.image;
    heroProductImage.src = product.image;
    heroProductImage.alt = `${product.name} 상품 사진`;
    heroIndex.textContent =
      `${String(index + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`;
  }

  showSlide(currentSlide);

  if (
    slides.length < 2 ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  window.setInterval(() => {
    heroProductImage.classList.add("is-changing");

    window.setTimeout(() => {
      currentSlide = (currentSlide + 1) % slides.length;
      showSlide(currentSlide);
      heroProductImage.classList.remove("is-changing");
    }, 180);
  }, 4000);
}


async function showProducts() {
  try {
    const response = await fetch("./products.json");

    if (!response.ok) {
      productsStatus.textContent =
        `상품 데이터를 불러오지 못했습니다. (HTTP ${response.status})`;
      return;
    }

    const products = await response.json();

    if (!Array.isArray(products)) {
      productsStatus.textContent = "상품 데이터 형식이 올바르지 않습니다.";
      return;
    }

    const originalProducts = products.filter(
      (product) =>
        product &&
        Number.isInteger(product.price) &&
        product.price >= 0
    );

    startHeroSlideshow(originalProducts);

    const { cart, warning } = loadCart(localStorage, originalProducts);
    state.cart = cart;


    function renderCart() {
      const summary = summarize(state.cart, originalProducts);

      cartSummary.textContent =
        `소계 ${priceFormatter.format(summary.subtotal)}원 · ` +
        `배송비 ${priceFormatter.format(summary.shipping)}원 · ` +
        `합계 ${priceFormatter.format(summary.payable)}원`;

      if (state.cart.length === 0) {
        cartList.replaceChildren();
        return;
      }

      const cartRows = state.cart.map((item, index) => {
        const product = originalProducts.find(
          (originalProduct) => originalProduct.id === item.productId
        );

        if (!product) {
          throw new Error(
            `장바구니 상품을 찾을 수 없습니다: ${item.productId}`
          );
        }

        const row = document.createElement("li");

        const details = document.createElement("p");
        details.textContent =
          `${product.name} - ${priceFormatter.format(product.price)}원`;

        const quantityLabel = document.createElement("label");
        const quantityInput = document.createElement("input");

        quantityInput.id = `cart-quantity-${index}`;
        quantityInput.type = "number";
        quantityInput.min = "1";
        quantityInput.max = "99";
        quantityInput.step = "1";
        quantityInput.value = String(item.quantity);

        quantityLabel.htmlFor = quantityInput.id;
        quantityLabel.textContent = `${product.name} 수량`;

        quantityInput.addEventListener("change", () => {
          update(() =>
            setQuantity(
              state.cart,
              item.productId,
              Number(quantityInput.value)
            )
          );
        });

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = `${product.name} 삭제`;

        deleteButton.addEventListener("click", () => {
          update(() => removeItem(state.cart, item.productId));
        });

        row.append(
          details,
          quantityLabel,
          quantityInput,
          deleteButton
        );

        return row;
      });

      cartList.replaceChildren(...cartRows);
    }


    function update(change) {
      try {
        state.cart = change();
      } catch (error) {
        if (!(error instanceof RangeError)) {
          throw error;
        }

        productsStatus.textContent =
          `${error.message} (1~99 사이의 정수만 입력할 수 있습니다)`;

        return;
      }

      saveCart(localStorage, state.cart);
      productsStatus.textContent = "";
      renderCart();
    }


    function renderProducts(productsToRender) {
      productCount.textContent = `상품 ${productsToRender.length}개`;

      productList.replaceChildren(
        ...productsToRender.map((product) =>
          createProductCard(product, () =>
            update(() => addItem(state.cart, product.id, 1))
          )
        )
      );
    }


    shopLinks.forEach((link) => {
      link.addEventListener("click", () => {
        const product = originalProducts.find(
          (originalProduct) =>
            originalProduct.id === link.dataset.productId
        );

        if (!product) {
          productsSection.hidden = false;
          catalogView.hidden = false;

          productsStatus.textContent =
            `선택한 상품을 찾을 수 없습니다. (${link.dataset.productId})`;

          renderProducts([]);
          return;
        }

        searchInput.value = "";
        searchResults.replaceChildren();
        searchResults.hidden = true;

        productsSection.hidden = false;
        catalogView.hidden = false;
        productsStatus.textContent = "";

        renderProducts([product]);
        shopMenu.open = false;
      });
    });


    searchInput.addEventListener("input", () => {
      const query = searchInput.value.trim();

      if (!query) {
        searchResults.replaceChildren();
        searchResults.hidden = true;
        return;
      }

      const filteredProducts = filterProducts(
        originalProducts,
        searchInput.value
      );

      const results = filteredProducts.map((product) => {
        const item = document.createElement("li");
        const button = document.createElement("button");

        button.type = "button";
        button.textContent =
          `${product.name} · ${priceFormatter.format(product.price)}원`;

        button.addEventListener("click", () => {
          searchInput.value = product.name;
          searchResults.replaceChildren();
          searchResults.hidden = true;

          productsSection.hidden = false;
          catalogView.hidden = false;
          productsStatus.textContent = "";

          renderProducts([product]);
        });

        item.append(button);
        return item;
      });

      if (results.length === 0) {
        const emptyMessage = document.createElement("li");
        emptyMessage.className = "search-no-results";
        emptyMessage.textContent = "검색 결과가 없습니다.";
        results.push(emptyMessage);
      }

      searchResults.replaceChildren(...results);
      searchResults.hidden = false;
    });


    resetButton.addEventListener("click", () => {
      searchInput.value = "";
      searchResults.replaceChildren();
      searchResults.hidden = true;
    });


    renderCart();


    if (originalProducts.length === 0) {
      productsSection.hidden = false;
      catalogView.hidden = false;

      productsStatus.textContent =
        warning || "등록된 상품이 없습니다.";

      return;
    }


    productsStatus.textContent = warning || "";

    if (isProductsPage) {
      const selectedProductId = new URLSearchParams(
        window.location.search
      ).get("item");

      const selectedProduct = originalProducts.find(
        (product) => product.id === selectedProductId
      );

      if (selectedProductId && !selectedProduct) {
        productsStatus.textContent =
          `선택한 상품을 찾을 수 없습니다. (${selectedProductId})`;

        renderProducts([]);
        return;
      }

      renderProducts(
        selectedProduct ? [selectedProduct] : originalProducts
      );
    }

  } catch (error) {
    productsStatus.textContent =
      "상품 데이터를 불러오지 못했습니다.";

    console.error(
      "상품 데이터를 표시하는 중 오류가 발생했습니다.",
      error
    );
  }
}


showProducts();


// ==========================================
// 로그인한 회원 이름 및 로그아웃 버튼 표시
// ==========================================

async function loadLoggedInUser() {
  const accountLink = document.getElementById("accountLink");
  const logoutButton = document.getElementById("logoutButton");

  if (!accountLink) return;

  try {
    const response = await fetch(
      "http://localhost:3000/api/auth/me",
      {
        method: "GET",
        credentials: "include"
      }
    );

    if (!response.ok) {
      accountLink.textContent = "로그인/회원가입";

      if (logoutButton) {
        logoutButton.hidden = true;
      }

      return;
    }

    const data = await response.json();

    if (data.success && data.user) {
      accountLink.textContent = `${data.user.name}님`;

      if (logoutButton) {
        logoutButton.hidden = false;
      }

    } else {
      accountLink.textContent = "로그인/회원가입";

      if (logoutButton) {
        logoutButton.hidden = true;
      }
    }

  } catch (error) {
    console.error("로그인 상태 확인 오류:", error);

    accountLink.textContent = "로그인/회원가입";

    if (logoutButton) {
      logoutButton.hidden = true;
    }
  }
}


// 홈페이지 접속 시 로그인 상태 확인
loadLoggedInUser();


// ==========================================
// 바람상점 로그아웃 기능
// ==========================================

const shopLogoutButton = document.getElementById("logoutButton");

if (shopLogoutButton) {
  shopLogoutButton.addEventListener("click", async () => {
    try {
      const response = await fetch(
        "http://localhost:3000/api/auth/logout",
        {
          method: "POST",
          credentials: "include"
        }
      );

      if (!response.ok) {
        throw new Error("로그아웃 실패");
      }

      // 로그인 링크 다시 표시
      const accountLink = document.getElementById("accountLink");

      if (accountLink) {
        accountLink.textContent = "로그인/회원가입";
        accountLink.href = "http://localhost:3000/";
      }

      shopLogoutButton.hidden = true;

      alert("로그아웃되었습니다.");

    } catch (error) {
      console.error(error);
      alert("로그아웃 중 오류가 발생했습니다.");
    }
  });
}