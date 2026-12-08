const STORAGE_KEY = 'lumiere-cinema-demo-v1';
const sessions = [
  { id: '1830', time: '18:30', title: 'Там, где свет', details: 'Драма · 1 ч 48 мин · 16+', format: '2D', startsIn: 'Через 35 минут', price: { A: 620, B: 620, C: 540, D: 490 }, occupied: [3, 8, 14, 21, 22] },
  { id: '2115', time: '21:15', title: 'Орбита тишины', details: 'Фантастика · 2 ч 06 мин · 12+', format: '2D', startsIn: 'Поздний сеанс', price: { A: 650, B: 650, C: 560, D: 510 }, occupied: [2, 5, 9, 12, 17, 24] }
];
const seats = Array.from({ length: 24 }, (_, index) => {
  const row = String.fromCharCode(65 + Math.floor(index / 6));
  const number = index % 6 + 1;
  return { id: `${row}${number}`, row, number, aisle: number === 1 || number === 6 };
});
const state = { sessionId: '1830', selected: new Set(), aisleOnly: false, maxPrice: 'all', bookings: [], storageAvailable: true };
const $ = (selector) => document.querySelector(selector);
const sessionList = $('#session-list');
const seatMap = $('#seat-map');
const seatDirectory = $('#seat-directory');
const liveMessage = $('#live-message');
const feedback = $('#feedback');

function safeReadBookings() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed) || parsed.some((item) => !item || typeof item.id !== 'string' || !Array.isArray(item.seats) || typeof item.sessionId !== 'string')) {
      throw new Error('Invalid booking data');
    }
    return parsed;
  } catch (error) {
    state.storageAvailable = false;
    feedback.textContent = 'Не удалось прочитать сохранённые билеты. Проверьте настройки хранения браузера.';
    feedback.style.color = '#b45237';
    return [];
  }
}
function saveBookings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.bookings));
    state.storageAvailable = true;
    return true;
  } catch (error) {
    state.storageAvailable = false;
    feedback.textContent = 'Браузер не разрешил сохранить билет. Разрешите локальное хранилище и попробуйте снова.';
    feedback.style.color = '#b45237';
    return false;
  }
}
function currentSession() { return sessions.find((session) => session.id === state.sessionId); }
function priceFor(seat, session = currentSession()) { return session.price[seat.row]; }
function labelFor(seat) { return `${seat.row} ряд, место ${seat.number}`; }
function bookedSeatIds(sessionId = state.sessionId) {
  const initial = sessions.find((item) => item.id === sessionId)?.occupied ?? [];
  const fromBookings = state.bookings.filter((booking) => booking.sessionId === sessionId).flatMap((booking) => booking.seats);
  return new Set([...initial.map((number) => `${String.fromCharCode(65 + Math.floor((number - 1) / 6))}${(number - 1) % 6 + 1}`), ...fromBookings]);
}
function visibleSeats() {
  return seats.filter((seat) => (!state.aisleOnly || seat.aisle) && (state.maxPrice === 'all' || priceFor(seat) <= Number(state.maxPrice)));
}
function announce(message) { liveMessage.textContent = ''; window.setTimeout(() => { liveMessage.textContent = message; }, 20); }
function showFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.style.color = isError ? '#b45237' : '#66836f';
  if (message && !isError) window.setTimeout(() => { if (feedback.textContent === message) feedback.textContent = ''; }, 4500);
}
function renderSessions() {
  sessionList.innerHTML = sessions.map((session) => {
    const isCurrent = session.id === state.sessionId;
    const baseUnavailable = session.occupied.length;
    return `<button class="session-card" type="button" data-session="${session.id}" aria-pressed="${isCurrent}" aria-label="Сеанс ${session.time}, ${session.title}, ${session.details}">
      <span class="session-time">${session.time}</span><span class="session-pill">${session.format}</span>
      <div class="session-title">${session.title}</div><div class="session-sub">${session.details}</div>
      <span class="session-remaining">Свободно ${24 - baseUnavailable - state.bookings.filter((b) => b.sessionId === session.id).reduce((n, b) => n + b.seats.length, 0)} мест</span>
    </button>`;
  }).join('');
  sessionList.querySelectorAll('[data-session]').forEach((button) => button.addEventListener('click', () => {
    if (state.sessionId === button.dataset.session) return;
    state.sessionId = button.dataset.session;
    state.selected.clear();
    showFeedback('Сеанс изменён. Выберите места для нового времени.');
    renderAll();
    announce(`Выбран сеанс ${currentSession().time}. Выбор мест сброшен.`);
  }));
}
function seatStatus(seat) {
  if (bookedSeatIds().has(seat.id)) return 'occupied';
  if (state.selected.has(seat.id)) return 'selected';
  return 'available';
}
function seatButtonMarkup(seat, list = false) {
  const status = seatStatus(seat);
  const isHidden = !visibleSeats().some((visible) => visible.id === seat.id);
  const statusText = status === 'occupied' ? 'занято' : status === 'selected' ? 'выбрано' : 'свободно';
  const price = priceFor(seat);
  if (list) return `<button class="seat-list-button" type="button" data-seat="${seat.id}" aria-label="${labelFor(seat)}, ${statusText}, ${price} рублей" aria-pressed="${status === 'selected'}" ${status === 'occupied' ? 'disabled' : ''}>
    <span>${seat.id} <span class="seat-list-price">· ${statusText}</span></span><span class="seat-list-price">${price} ₽</span></button>`;
  const classNames = ['seat', status === 'selected' ? 'is-selected' : '', status === 'occupied' ? 'is-occupied' : '', isHidden ? 'is-hidden' : ''].filter(Boolean).join(' ');
  return `<button class="${classNames}" type="button" data-seat="${seat.id}" aria-label="${labelFor(seat)}, ${statusText}, ${price} рублей" aria-pressed="${status === 'selected'}" ${status === 'occupied' ? 'disabled' : ''} tabindex="${isHidden ? '-1' : '0'}">${seat.number}</button>`;
}
function renderSeats() {
  seatMap.innerHTML = ['A', 'B', 'C', 'D'].map((row) => `<div class="seat-row" role="group" aria-label="Ряд ${row}"><span class="row-label" aria-hidden="true">${row}</span>${seats.filter((seat) => seat.row === row).map((seat) => seatButtonMarkup(seat)).join('')}</div>`).join('');
  seatDirectory.innerHTML = visibleSeats().length ? visibleSeats().map((seat) => seatButtonMarkup(seat, true)).join('') : '<div class="directory-empty">Подходящих мест нет. Измените условия фильтра.</div>';
  document.querySelectorAll('[data-seat]').forEach((button) => button.addEventListener('click', () => toggleSeat(button.dataset.seat)));
}
function renderMovieMini() {
  const session = currentSession();
  $('#movie-mini').innerHTML = `<div class="movie-mini-top"><h3>${session.title}</h3><span class="movie-rating">★ 8.7</span></div><p>${session.details}</p><div class="movie-mini-meta"><span>${session.time}</span><span class="rating-dot">·</span><span>Сегодня, 9 дек.</span><span class="rating-dot">·</span><span>Зал 2</span></div>`;
}
function renderSummary() {
  const selectedSeats = seats.filter((seat) => state.selected.has(seat.id));
  $('#seat-summary-count').textContent = `${selectedSeats.length} ${pluralize(selectedSeats.length, 'место', 'места', 'мест')}`;
  $('#selected-chips').innerHTML = selectedSeats.length ? selectedSeats.map((seat) => `<span class="selected-chip">${seat.id}</span>`).join('') : '<span class="empty-selection">Нажмите на свободное место</span>';
  const total = selectedSeats.reduce((sum, seat) => sum + priceFor(seat), 0);
  $('#total-price').textContent = `${total.toLocaleString('ru-RU')} ₽`;
  $('#book-button').disabled = !state.storageAvailable;
}
function pluralize(number, one, few, many) {
  const mod100 = number % 100;
  const mod10 = number % 10;
  if (mod100 >= 11 && mod100 <= 14) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}
function renderBookings() {
  const count = state.bookings.length;
  $('#ticket-count').textContent = String(count);
  $('#tickets-heading-count').textContent = String(count);
  if (!count) {
    $('#bookings-list').innerHTML = '<div class="tickets-empty">Пока здесь пусто.<br />Ваши билеты появятся после бронирования.</div>';
  } else {
    $('#bookings-list').innerHTML = [...state.bookings].reverse().map((booking) => {
      const session = sessions.find((item) => item.id === booking.sessionId);
      const seatsText = booking.seats.join(', ');
      return `<article class="booking-item"><h4>${escapeHtml(booking.movie)}</h4><p>${session?.time ?? '—'} · ${booking.seats.length} ${pluralize(booking.seats.length, 'место', 'места', 'мест')}</p><p>${escapeHtml(booking.guest)} · ${seatsText}</p><div class="booking-item-bottom"><strong>${Number(booking.total).toLocaleString('ru-RU')} ₽</strong><button class="cancel-booking" type="button" data-cancel="${booking.id}">Отменить</button></div></article>`;
    }).join('');
    $('#bookings-list').querySelectorAll('[data-cancel]').forEach((button) => button.addEventListener('click', () => cancelBooking(button.dataset.cancel)));
  }
}
function renderAll() { renderSessions(); renderMovieMini(); renderSeats(); renderSummary(); renderBookings(); }
function toggleSeat(id) {
  const seat = seats.find((item) => item.id === id);
  if (!seat || bookedSeatIds().has(id)) return;
  if (state.selected.has(id)) {
    state.selected.delete(id);
    announce(`${labelFor(seat)} снято с выбора.`);
  } else {
    state.selected.add(id);
    announce(`${labelFor(seat)} добавлено. ${priceFor(seat)} рублей.`);
  }
  showFeedback('');
  renderSeats();
  renderSummary();
}
function applyFilters() {
  state.aisleOnly = $('#aisle-filter').checked;
  state.maxPrice = $('#price-filter').value;
  const allowed = new Set(visibleSeats().map((seat) => seat.id));
  const hiddenSelected = [...state.selected].filter((id) => !allowed.has(id));
  if (hiddenSelected.length) {
    hiddenSelected.forEach((id) => state.selected.delete(id));
    showFeedback('Фильтр изменён — выбранные места, которые ему не подходят, сняты.');
    announce('Фильтр изменён, часть выбранных мест снята.');
  }
  renderSeats();
  renderSummary();
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function submitBooking(event) {
  event.preventDefault();
  const name = $('#guest-name').value.trim();
  $('#name-error').textContent = '';
  if (!state.selected.size) {
    showFeedback('Сначала выберите хотя бы одно свободное место.', true);
    announce('Ошибка. Выберите хотя бы одно свободное место.');
    return;
  }
  if (name.length < 2) {
    $('#name-error').textContent = 'Введите имя (не менее двух символов).';
    $('#guest-name').focus();
    showFeedback('Проверьте имя на билете.', true);
    return;
  }
  const takenNow = bookedSeatIds();
  if ([...state.selected].some((id) => takenNow.has(id))) {
    state.selected.clear();
    showFeedback('Одно из выбранных мест уже занято. Выберите свободные места снова.', true);
    renderAll();
    return;
  }
  const selectedSeats = seats.filter((seat) => state.selected.has(seat.id));
  const booking = {
    id: `LM-${Date.now().toString(36).toUpperCase()}`,
    sessionId: state.sessionId,
    movie: currentSession().title,
    guest: name,
    seats: selectedSeats.map((seat) => seat.id),
    total: selectedSeats.reduce((sum, seat) => sum + priceFor(seat), 0),
    createdAt: new Date().toISOString()
  };
  state.bookings.push(booking);
  if (!saveBookings()) { state.bookings.pop(); return; }
  state.selected.clear();
  $('#guest-name').value = '';
  showFeedback(`Билет ${booking.id} сохранён. Приятного просмотра!`);
  renderAll();
  announce(`Бронирование готово. Код билета ${booking.id}.`);
}
function cancelBooking(id) {
  const index = state.bookings.findIndex((booking) => booking.id === id);
  if (index < 0) return;
  const [removed] = state.bookings.splice(index, 1);
  if (!saveBookings()) { state.bookings.splice(index, 0, removed); return; }
  showFeedback(`Билет ${id} отменён. Места снова свободны.`);
  renderAll();
  announce('Билет отменён. Места освобождены.');
}
function resetDemo() {
  state.bookings = [];
  state.selected.clear();
  try { localStorage.removeItem(STORAGE_KEY); state.storageAvailable = true; }
  catch (error) { state.storageAvailable = false; showFeedback('Браузер не разрешил очистить данные демо.', true); }
  $('#reset-dialog').close();
  renderAll();
  showFeedback('Демо-данные очищены. Изначально занятые места остались занятыми.');
}

state.bookings = safeReadBookings();
renderAll();
$('#booking-form').addEventListener('submit', submitBooking);
$('#aisle-filter').addEventListener('change', applyFilters);
$('#price-filter').addEventListener('change', applyFilters);
$('#reset-filters').addEventListener('click', () => {
  $('#aisle-filter').checked = false;
  $('#price-filter').value = 'all';
  applyFilters();
  showFeedback('Фильтры сброшены.');
});
$('#my-tickets-link').addEventListener('click', () => {
  $('#my-tickets').scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('#tickets-title').setAttribute('tabindex', '-1');
  $('#tickets-title').focus({ preventScroll: true });
});
$('#reset-demo').addEventListener('click', () => $('#reset-dialog').showModal());
$('#dialog-cancel').addEventListener('click', () => $('#reset-dialog').close());
$('#dialog-confirm').addEventListener('click', resetDemo);
$('#reset-dialog').addEventListener('click', (event) => { if (event.target === $('#reset-dialog')) $('#reset-dialog').close(); });
