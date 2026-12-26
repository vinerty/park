const $ = selector => document.querySelector(selector)
const form = $('#editor')
let rides, admin

// Собираем поля формы по их name. После изменения запрашиваем свежую страницу.
async function post(url, source) {
  const body = source ? new URLSearchParams(new FormData(source)) : null
  const response = await fetch(url, {method:'POST', body})
  if (response.ok || (response.status === 401 && url !== '/login')) location.reload()
  else alert(await response.text())
}

for (const item of document.forms) {
  item.onsubmit = event => {
    event.preventDefault()
    post(item.getAttribute('action'), item)
  }
}

async function start() {
  const response = await fetch('/rides')
  if (response.status === 401) return // Гость видит только форму входа.
  if (!response.ok) return alert('Ошибка загрузки')
  const data = await response.json()
  rides = data.rides
  admin = data.user.role === 'admin'
  $('#login').hidden = true
  $('main').hidden = false
  $('#profile').textContent = data.user.name + (admin ? ' · Администратор' : ' · Пользователь')
  $('#create').hidden = $('#repair').hidden = !admin
  show()
}

// Открытие включаем, закрытие исключаем. Вторая ветка нужна для работы после полуночи.
function inSchedule(ride, time) {
  if (ride.opens < ride.closes) return time >= ride.opens && time < ride.closes
  return time >= ride.opens || time < ride.closes
}

function show() {
  const kind = $('#kind').value
  const time = $('#time').value
  const repair = admin && $('#repair input').checked
  const list = $('ul')
  list.replaceChildren()

  for (const ride of rides) {
    // Если хотя бы один фильтр не подходит, переходим к следующей записи.
    if (kind && ride.kind !== kind) continue
    if (time && !inSchedule(ride, time)) continue
    if (repair && ride.state !== 'В ремонте') continue

    const row = document.createElement('li')
    const button = document.createElement('button')
    for (const value of [ride.title, ride.kind, ride.opens + '–' + ride.closes, ride.state]) {
      const cell = document.createElement('span')
      cell.textContent = value
      button.append(cell)
    }
    if (ride.state === 'В ремонте') button.lastChild.className = 'repair'
    button.onclick = () => edit(ride)
    row.append(button)
    list.append(row)
  }
  if (!list.children.length) list.textContent = 'Аттракционы не найдены'
}

function resetFilters() {
  $('#kind').value = $('#time').value = ''
  $('#repair input').checked = false
  show()
}

function edit(ride = {}) {
  form.reset()
  $('h2').textContent = ride.id ? 'Аттракцион' : 'Новый аттракцион'
  // Имена полей совпадают с колонками БД. Пользователь может только читать.
  for (const field of form.querySelectorAll('[name]')) {
    if (field.name in ride) field.value = ride[field.name]
    field.disabled = !admin
  }
  form.elements.id.value = ride.id || ''
  $('#remove').hidden = !admin || !ride.id
  $('#save').hidden = !admin
  $('dialog').showModal()
}

function removeRide() {
  if (confirm('Удалить аттракцион?')) post('/delete', form)
}

start().catch(() => alert('Нет связи с сервером'))

