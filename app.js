// =====================================================================
//    Coloque o IP público da instância do BACKEND (EC2).
//    Ele muda toda vez que a instância é parada e ligada de novo.
//    Exemplo: const BACKEND_IP = '54.91.52.211';
// =====================================================================
const BACKEND_IP = 'COLOQUE_AQUI_O_IP_PUBLICO_DO_BACKEND';

const API_URL = `http://${BACKEND_IP}:3000/products`;

const productList = document.querySelector('#products');
const productForm = document.querySelector('#add-product-form');
const formTitle = document.querySelector('#form-title');
const formBarLabel = document.querySelector('#form-bar-label');
const formSubmit = document.querySelector('#form-submit');
const formCancel = document.querySelector('#form-cancel');
const updateProductId = document.querySelector('#update-id');
const searchForm = document.querySelector('#search-form');
const searchInput = document.querySelector('#search-id');
const searchClear = document.querySelector('#search-clear');

let searchId = null; // null = mostra todos

// inclinação de cada card (repete em ciclo, então funciona com qualquer quantidade)
const ROTATIONS = ['1deg', '-1.2deg', '0.6deg', '-0.8deg', '1.4deg', '-0.5deg'];

let knownIds = null; // ids da última renderização, para destacar produtos novos

// ---------- requisições ----------
// Lê a resposta como JSON quando for JSON, e trata erro HTTP (4xx/5xx) como erro.
async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const isJson = (response.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await response.json() : await response.text();
  if (!response.ok) {
    throw new Error((data && data.error) || `HTTP ${response.status}`);
  }
  return data;
}

// aviso rápido no canto da tela
let toastTimer;
function showToast(message, isError = false) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.toggle('is-error', isError);
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 3200);
}

// ---------- helpers ----------
function formatPrice(value) {
  const n = Number(value) || 0;
  return '$' + n.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2
  });
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// "Teclado 75%" + posição 4 -> "TE-04"
function productCode(name, index) {
  const letters = (name || 'XX').replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase() || 'XX';
  return `${letters.padEnd(2, 'X')}-${String(index + 1).padStart(2, '0')}`;
}

function showState(type, title, message) {
  productList.innerHTML = '';
  const li = el('li', `state ${type}`);
  li.appendChild(el('strong', '', title));
  li.appendChild(el('span', '', message));
  productList.appendChild(li);
}

function updateStats(products, status) {
  const total = products.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
  document.querySelector('#stat-count').textContent = String(products.length).padStart(2, '0');
  document.querySelector('#stat-total').textContent = formatPrice(total);
  document.querySelector('#stat-status').textContent = `[${status}]`;
}

// ---------- card ----------
function createCard(product, index, isNew) {
  // no 1º carregamento todos entram em cascata; depois, só o produto novo anima
  let className = 'card';
  if (isNew) className += ' is-new';
  else if (knownIds !== null) className += ' no-anim';
  const li = el('li', className);
  li.dataset.id = product.id;
  li.style.setProperty('--rot', ROTATIONS[index % ROTATIONS.length]);
  if (knownIds === null) li.style.animationDelay = `${index * 50}ms`; // cascata só no 1º carregamento

  const bar = el('div', 'card-bar');
  bar.appendChild(el('span', '', `» unit_#${productCode(product.name, index)}`));
  bar.appendChild(el('span', 'id', `id:${product.id}`));
  li.appendChild(bar);

  const body = el('div', 'card-body');
  const head = el('div', 'card-head');
  head.appendChild(el('h3', 'card-name', product.name));
  const star = el('span', 'star', '✶');
  star.setAttribute('aria-hidden', 'true');
  head.appendChild(star);
  body.appendChild(head);

  const desc = product.description && product.description.trim();
  body.appendChild(el('p', desc ? 'card-desc' : 'card-desc empty',
    desc ? `// ${desc}` : '// no description'));
  li.appendChild(body);

  const foot = el('div', 'card-foot');
  foot.appendChild(el('span', 'card-price', formatPrice(product.price)));

  const actions = el('div', 'card-actions');

  const updateButton = el('button', 'btn-update', 'Update');
  updateButton.type = 'button';
  updateButton.addEventListener('click', () => startEditing(product, li));

  const deleteButton = el('button', 'btn-delete', 'Delete');
  deleteButton.type = 'button';
  deleteButton.addEventListener('click', () => removeCard(product.id, li));

  actions.appendChild(updateButton);
  actions.appendChild(deleteButton);
  foot.appendChild(actions);
  li.appendChild(foot);

  return li;
}

// ---------- listar ----------
async function fetchProducts() {
  if (knownIds === null) showState('loading', 'LOADING', 'fetching products from server...');

  try {
    const products = await request(API_URL);

    updateStats(products, 'ONLINE'); // estatísticas continuam sendo do inventário todo

    if (!products.length) {
      showState('empty', 'NO_PRODUCTS', 'nenhum produto cadastrado — use o formulário Add Product.');
      knownIds = new Set();
      return;
    }

    // se há busca ativa, mostra só o produto com aquele id
    const matches = (product) => !searchId || String(product.id) === searchId;

    if (!products.some(matches)) {
      showState('empty', 'NOT_FOUND', `nenhum produto com id ${searchId}.`);
      knownIds = new Set(products.map(p => String(p.id)));
      return;
    }

    productList.innerHTML = '';
    products.forEach((product, i) => {
      if (!matches(product)) return;
      const isNew = knownIds !== null && !knownIds.has(String(product.id));
      productList.appendChild(createCard(product, i, isNew)); // i original mantém o código do card
    });
    knownIds = new Set(products.map(p => String(p.id)));
  } catch (err) {
    console.error(err);
    updateStats([], 'OFFLINE');
    showState('error', 'CONNECTION_LOST', 'não foi possível conectar ao servidor.');
  }
}
// ---------- remover (anima a saída e depois recarrega) ----------
async function removeCard(id, card) {
  card.classList.add('is-leaving');
  if (updateProductId.value === String(id)) stopEditing();

  try {
    await Promise.all([
      deleteProduct(id),
      new Promise(resolve => setTimeout(resolve, 300)) // tempo da animação
    ]);
    showToast('// product deleted');
  } catch (err) {
    console.error(err);
    showToast(`// delete failed: ${err.message}`, true);
  }
  await fetchProducts(); // se falhou, o card volta
}

function deleteProduct(id) {
  return request(`${API_URL}/${id}`, { method: 'DELETE' });
}

// ---------- adicionar ----------
function addProduct(name, description, price) {
  return request(API_URL, {
    method: 'POST',
    body: JSON.stringify({ name, description, price })
  });
}

// ---------- atualizar ----------
function updateProduct(id, name, description, price) {
  return request(`${API_URL}/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name, description, price })
  });
}

// o mesmo formulário vira "Update Product" ao clicar em Update
function startEditing(product, card) {
  document.querySelectorAll('.card.is-editing').forEach(c => c.classList.remove('is-editing'));
  card.classList.add('is-editing');

  updateProductId.value = product.id;
  productForm.elements['name'].value = product.name;
  productForm.elements['price'].value = product.price;
  productForm.elements['description'].value = product.description || '';

  formTitle.textContent = 'Update Product';
  formBarLabel.textContent = `» update.product_#${product.id}`;
  formSubmit.textContent = '> Update Product_';
  formCancel.hidden = false;
  productForm.classList.add('is-editing');
  productForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  productForm.elements['name'].focus({ preventScroll: true });
}

function stopEditing() {
  productForm.reset();
  updateProductId.value = '';
  formTitle.textContent = 'Add Product';
  formBarLabel.textContent = '» add.product_form';
  formSubmit.textContent = '> Add Product_';
  formCancel.hidden = true;
  productForm.classList.remove('is-editing');
  document.querySelectorAll('.card.is-editing').forEach(c => c.classList.remove('is-editing'));
}

formCancel.addEventListener('click', stopEditing);

// ---------- busca por ID ----------
searchForm.addEventListener('submit', event => {
  event.preventDefault();
  searchId = searchInput.value.trim();
  searchClear.hidden = false;
  fetchProducts();
});

searchClear.addEventListener('click', () => {
  searchId = null;
  searchForm.reset();
  searchClear.hidden = true;
  fetchProducts();
});

// ---------- envio do formulário (Add ou Update) ----------
productForm.addEventListener('submit', async event => {
  event.preventDefault();
  const name = productForm.elements['name'].value.trim();
  const price = Number(productForm.elements['price'].value);
  const description = productForm.elements['description'].value.trim();
  const id = updateProductId.value;

  formSubmit.disabled = true; // evita clique duplo criando 2 produtos
  try {
    if (id) {
      await updateProduct(id, name, description, price);
      showToast('// product updated');
    } else {
      await addProduct(name, description, price);
      showToast('// product added');
    }
    stopEditing();
    await fetchProducts();
  } catch (err) {
    console.error(err);
    showToast(`// save failed: ${err.message}`, true); // mantém o que foi digitado
  } finally {
    formSubmit.disabled = false;
  }
});

// carrega a lista ao abrir a página
fetchProducts();
