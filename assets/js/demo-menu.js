"use strict";

const cart = new Map();

function renderCart() {
  const entries = [...cart.entries()].filter(([, item]) => item.quantity > 0);
  const total = entries.reduce((sum, [, item]) => sum + item.quantity * item.price, 0);
  const summary = document.getElementById("summary");
  const totalNode = document.getElementById("total");

  if (summary) {
    summary.textContent = entries.length
      ? entries.map(([name, item]) => `${item.quantity}× ${name}`).join(" · ")
      : "Ainda não adicionaste produtos.";
  }
  if (totalNode) {
    totalNode.textContent = `${total.toLocaleString("pt-PT")} Kz`;
  }
}

document.addEventListener("click", (event) => {
  const addButton = event.target.closest("[data-add-item]");
  if (addButton) {
    const name = addButton.dataset.name;
    const price = Number(addButton.dataset.price);
    if (!name || !Number.isSafeInteger(price) || price < 0) return;

    const current = cart.get(name) || { quantity: 0, price };
    current.quantity += 1;
    cart.set(name, current);

    const quantity = document.querySelector(`[data-quantity-for="${CSS.escape(name)}"]`);
    if (quantity) quantity.textContent = `${current.quantity} no pedido`;
    renderCart();
    return;
  }

  if (event.target.closest("#request-menu-demo")) {
    const message = "Olá, Pechoty Digital. Vi a demonstração Sabor & Brasa e quero um menu digital semelhante para o meu negócio. Podemos conversar sobre o escopo e o orçamento?";
    const url = `https://wa.me/244921740824?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }
});
