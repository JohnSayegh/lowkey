import { Component } from '@theme/component';

const storageKey = 'lowkey.wishlist.1';

/** @returns {Set<string>} */
function readFavorites() {
  try {
    const list = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(list)) return new Set(list.filter((id) => typeof id === 'string'));
  } catch {
    // Private browsing may disable storage. Hearts still work for the current page.
  }
  return new Set();
}

/**
 * @typedef {{saved: HTMLButtonElement, wishlist: HTMLDialogElement, items: HTMLElement, empty: HTMLElement}} NavigationRefs
 * @extends Component<NavigationRefs>
 */
class LowkeyHome extends Component {
  requiredRefs = ['saved', 'wishlist', 'items', 'empty'];
  #saved = readFavorites();
  #events = new AbortController();

  connectedCallback() {
    super.connectedCallback();
    this.#mount();
  }

  updatedCallback() {
    super.updatedCallback();
    this.#mount();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#events.abort();
  }

  #mount() {
    this.#events.abort();
    this.#events = new AbortController();
    const { signal } = this.#events;
    document.addEventListener('click', this.#onClick, { signal });
    document.addEventListener('focusin', this.#dismissMenus, { signal });
    document.addEventListener('keydown', this.#onKey, { signal });
    document.addEventListener('shopify:section:load', this.#refresh, { signal });
    document.addEventListener('shopify:section:unload', this.#refresh, { signal });
    window.addEventListener(
      'storage',
      (e) => {
        if (e.key !== storageKey && e.key !== null) return;
        this.#saved = readFavorites();
        this.#refresh();
      },
      { signal },
    );
    this.refs.wishlist.addEventListener('click', closeBackdrop, { signal });
    this.#refresh();
  }

  /** @param {Event} event */
  #dismissMenus = (event) => {
    const target = event.target;
    for (const menu of this.querySelectorAll('details[open]')) {
      if (!(menu instanceof HTMLDetailsElement) || !(target instanceof Element)) continue;
      if (!menu.contains(target) || (event.type === 'click' && target.closest('a'))) menu.open = false;
    }
  };

  /** @param {KeyboardEvent} event */
  #onKey = (event) => {
    if (event.key !== 'Escape') return;
    const menu = [...this.querySelectorAll('details[open]')].pop();
    if (!(menu instanceof HTMLDetailsElement)) return;
    menu.open = false;
    menu.querySelector('summary')?.focus();
  };

  /** @param {MouseEvent} event */
  #onClick = (event) => {
    if (!(event.target instanceof Element)) return;
    this.#dismissMenus(event);
    const opener = event.target.closest('[data-lk-finder]');
    if (!opener) return;
    const container = opener.closest('.lk-shelf') || document;
    const finder = container.querySelector('lowkey-finder');
    if (finder instanceof LowkeyFinder && finder.available) {
      event.preventDefault();
      // The opener inside a collapsed menu is hidden when the dialog restores focus.
      const menu = opener.closest('.lk-nav__drawer, .lk-nav__wide > details');
      menu?.querySelector('summary')?.focus({ preventScroll: true });
      finder.start();
    }
  };

  #refresh = () => {
    const favorites = this.#cards();
    const hasProducts = !!document.querySelector('[data-lk-card]');
    this.refs.saved.hidden = !hasProducts;
    this.refs.saved.classList.toggle('has-saved', favorites.length > 0);
    document
      .querySelectorAll('[data-wishlist-trigger]')
      .forEach((trigger) => trigger.toggleAttribute('hidden', !hasProducts));
    for (const card of document.querySelectorAll('[data-lk-card]')) {
      const heart = card.querySelector('[data-lk-heart]');
      if (!heart) continue;
      heart.removeAttribute('hidden');
      heart.setAttribute('aria-pressed', String(this.#saved.has(card.getAttribute('data-lk-card') || '')));
    }
    const finder = document.querySelector('lowkey-finder');
    for (const trigger of document.querySelectorAll('[data-lk-finder]')) {
      const owner = trigger.closest('.lk-shelf')?.querySelector('lowkey-finder') || finder;
      trigger.toggleAttribute('hidden', !(owner instanceof LowkeyFinder && owner.available));
    }
    if (this.refs.wishlist.open) this.#renderList();
  };

  #cards() {
    return [...document.querySelectorAll('[data-lk-card]')].filter((card) =>
      this.#saved.has(card.getAttribute('data-lk-card') || ''),
    );
  }

  /** @param {MouseEvent} event */
  toggleFavorite(event) {
    if (!(event.target instanceof Element)) return;
    const trigger = event.target.closest('button');
    const id = trigger?.closest('[data-lk-card]')?.getAttribute('data-lk-card') || trigger?.dataset.remove;
    if (!id) return;
    if (this.#saved.has(id)) this.#saved.delete(id);
    else this.#saved.add(id);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...this.#saved]));
    } catch {
      // Keeping the in-memory selection is sufficient when storage is unavailable.
    }
    this.#refresh();
    if (this.refs.wishlist.open) {
      const target = this.refs.items.querySelector('button') || this.refs.wishlist.querySelector('h2');
      target?.focus();
    }
  }

  #renderList() {
    const { items, empty } = this.refs;
    const cards = this.#cards();
    empty.hidden = cards.length > 0;
    items.replaceChildren();
    for (const card of cards) {
      const row = document.createElement('article');
      const main = card.querySelector('.lk-card__main');
      const heart = card.querySelector('[data-lk-heart]');
      if (!main || !heart) continue;
      const link = document.createElement('a');
      link.href = main.getAttribute('href') || '#' + card.id;
      link.setAttribute('on:click', '/closeWishlist');
      for (const child of main.children) link.append(child.cloneNode(true));
      const remove = heart.cloneNode(true);
      if (!(remove instanceof HTMLButtonElement)) continue;
      remove.dataset.remove = card.getAttribute('data-lk-card') || '';
      remove.removeAttribute('data-lk-heart');
      remove.classList.remove('lk-heart');
      row.append(link, remove);
      items.append(row);
    }
  }

  showWishlist() {
    this.#renderList();
    this.refs.wishlist.showModal();
    this.refs.wishlist.querySelector('h2')?.focus();
  }

  closeWishlist() {
    this.refs.wishlist.close();
  }
}

/** @param {MouseEvent} event */
function closeBackdrop(event) {
  const popup = event.currentTarget;
  if (!(popup instanceof HTMLDialogElement) || event.target !== popup) return;
  const bounds = popup.getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    popup.close();
}

/**
 * @typedef {{popup: HTMLDialogElement, tone: HTMLElement, mood: HTMLElement, result: HTMLElement,
 *   title: HTMLElement, photo: HTMLElement, pairing: HTMLElement, link: HTMLAnchorElement, buy: HTMLButtonElement}} FinderRefs
 * @extends Component<FinderRefs>
 */
class LowkeyFinder extends Component {
  requiredRefs = ['popup', 'tone', 'mood', 'result', 'title', 'photo', 'pairing', 'link', 'buy'];
  #pink = false;
  /** @type {HTMLButtonElement | null} */
  #action = null;
  /** @type {HTMLDialogElement | undefined} */
  #popup;

  connectedCallback() {
    super.connectedCallback();
    this.#mount();
  }

  updatedCallback() {
    super.updatedCallback();
    this.#mount();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#popup?.removeEventListener('click', closeBackdrop);
    this.#action = null;
  }

  #mount() {
    this.#popup?.removeEventListener('click', closeBackdrop);
    this.#popup = this.refs.popup;
    this.#popup.addEventListener('click', closeBackdrop);
  }

  get available() {
    return ['espresso', 'cosmo', 'ice', 'neat'].every((art) => this.#card(art));
  }

  /** @param {string} art */
  #card(art) {
    return this.closest('.lk-shelf')?.querySelector('[data-shade="' + art + '"]');
  }

  /** @param {HTMLElement} panel */
  #show(panel) {
    const { tone, mood, result, popup } = this.refs;
    for (const step of [tone, mood, result]) step.hidden = step !== panel;
    if (!popup.open) popup.showModal();
    popup.scrollTop = 0;
    panel.querySelector('h3')?.focus({ preventScroll: true });
  }

  start() {
    this.#show(this.refs.tone);
  }
  selectPink() {
    this.#pink = true;
    this.#show(this.refs.mood);
  }
  selectBrown() {
    this.#pink = false;
    this.#show(this.refs.mood);
  }
  evening() {
    this.#match(this.#pink ? 'cosmo' : 'espresso');
  }
  day() {
    this.#match(this.#pink ? 'neat' : 'ice');
  }
  close() {
    this.refs.popup.close();
  }

  /** @param {string} art */
  #match(art) {
    const card = this.#card(art);
    const image = card?.querySelector('.lk-media');
    if (!card || !image) return this.close();
    const { photo, title, pairing, buy, link, result } = this.refs;
    photo.replaceChildren(image.cloneNode(true));
    title.textContent = card.querySelector('strong')?.textContent || '';
    pairing.textContent = card.getAttribute('data-pairing') || '';
    link.href = card.querySelector('a.lk-card__main')?.getAttribute('href') || '#' + card.id;
    link.setAttribute('on:click', '/close');
    this.#action = card.querySelector('button.lk-card__action');
    buy.hidden = !this.#action || this.#action.disabled;
    const price = card.querySelector('.price bdi')?.textContent || '';
    buy.textContent = [this.#action?.textContent?.trim(), price].filter(Boolean).join(' · ');
    this.#show(result);
  }

  buy() {
    if (!this.#action?.isConnected || this.#action.disabled) return;
    this.close();
    this.#action.focus();
    this.#action.click();
  }
}

if (!customElements.get('lowkey-finder')) customElements.define('lowkey-finder', LowkeyFinder);
if (!customElements.get('lowkey-home')) customElements.define('lowkey-home', LowkeyHome);
