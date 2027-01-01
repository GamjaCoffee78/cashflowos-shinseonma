if (!customElements.get('cart-upsell')) {
  customElements.define('cart-upsell', class extends HTMLElement {
    connectedCallback() {
      if (this.bound) return;
      this.bound = true;
      this.addEventListener('click', (e) => {
        const button = e.target.closest('button');
        if (button) this.run(button);
      });
    }

    async run(button) {
      if (this.busy) return;
      this.busy = true;
      const buttons = this.querySelectorAll('button');
      const error = this.querySelector('.cart-upsell__error');
      buttons.forEach((b) => (b.disabled = true));
      error.hidden = true;
      const root = window.Shopify?.routes?.root || '/';
      const post = async (path, body) => {
        const response = await fetch(root + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await response.json();
        if (!response.ok || data.errors) throw new Error(data.description || 'Sorry, this item could not be added.');
        return data;
      };
      const refresh = { sections: ['cart-drawer', 'cart-icon-bubble'], sections_url: window.location.pathname };
      try {
        const { upsellAdd, upsellFrom, upsellTo } = button.dataset;
        let state;
        if (upsellAdd) {
          state = await post('cart/add.js', { items: [{ id: Number(upsellAdd), quantity: 1 }], ...refresh });
        } else {
          // Swap one pack for the set in a single request, so the cart never holds both.
          const cart = await (await fetch(root + 'cart.js')).json();
          const count = (id) => cart.items.filter((i) => i.variant_id === Number(id)).reduce((n, i) => n + i.quantity, 0);
          const updates = { [upsellFrom]: Math.max(count(upsellFrom) - 1, 0), [upsellTo]: count(upsellTo) + 1 };
          state = await post('cart/update.js', { updates, ...refresh });
        }
        document.querySelector('cart-drawer').renderContents(state);
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
        buttons.forEach((b) => (b.disabled = false));
      }
      this.busy = false;
    }
  });
}
