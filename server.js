import express from 'express'
import { readFileSync } from 'node:fs'
import { randomUUID, pbkdf2Sync, timingSafeEqual } from 'node:crypto'

// Один набор запросов для SQLite и PostgreSQL. Значения передаются отдельно от SQL.
let sql = readFileSync('schema.sql', 'utf8')
let query
if (process.env.DATABASE_URL) {
  const { Client } = await import('pg')
  const db = new Client({connectionString: process.env.DATABASE_URL})
  await db.connect()
  sql = sql.replace('/*identity*/', 'GENERATED ALWAYS AS IDENTITY')
  await db.query('BEGIN;\n' + sql + '\nCOMMIT;')
  query = async (text, ...params) => (await db.query(text, params)).rows
} else {
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync('park.db')
  db.exec('PRAGMA foreign_keys=ON; BEGIN;\n' + sql + '\nCOMMIT;')
  query = (text, ...params) => db.prepare(text.replace(/\$\d+/g, '?')).all(...params)
}

const app = express()
app.use(express.static('public'))
app.use(express.urlencoded({extended:false}))
const now = () => Math.floor(Date.now()/1000)
const token = req => req.headers.cookie?.match(/(?:^|; *)park_key=([^;]+)/)?.[1] || ''

app.post('/login', async (req,res) => {
  const {login,password} = req.body
  const [user] = await query('SELECT * FROM users WHERE login=$1', login)
  // Хешируем введённый пароль с той же солью, что и при создании пользователя.
  const hash = pbkdf2Sync(password, user?.salt || '', 600000, 32, 'sha256')
  if (!user || !timingSafeEqual(hash, Buffer.from(user.password_hash,'hex'))) {
    return res.status(401).send('Неверный логин или пароль')
  }
  const key = randomUUID()
  await query('INSERT INTO sessions VALUES($1,$2,$3)', key, user.id, now()+8*3600)
  res.cookie('park_key', key, {httpOnly:true, sameSite:'strict'}).end()
})

app.post('/logout', async (req,res) => {
  await query('DELETE FROM sessions WHERE token=$1 OR expires<=$2', token(req), now())
  res.clearCookie('park_key').end()
})

// Все маршруты ниже требуют сессию. Роль читаем из базы при каждом запросе.
app.use(async (req,res,next) => {
  const [user] = await query('SELECT id,name,role FROM users JOIN sessions ON users.id=sessions.uid WHERE token=$1 AND expires>$2', token(req), now())
  if (!user) return res.sendStatus(401)
  req.user = user
  next()
})

app.get('/rides', async (req,res) => {
  const rides = await query('SELECT * FROM rides ORDER BY id')
  res.set('Cache-Control','no-store').json({user:req.user, rides})
})

// Список видят все вошедшие. Менять его может только администратор.
app.use((req,res,next) => {
  if (req.user.role !== 'admin') return res.status(403).send('Недостаточно прав')
  next()
})

app.post('/save', async (req,res) => {
  const {id,title,kind,opens,closes,state} = req.body
  const time = /^([01]\d|2[0-3]):[0-5]\d$/
  if (!title.trim() || !time.test(opens) || !time.test(closes) || opens === closes) {
    return res.status(400).send('Проверьте название и часы работы')
  }

  // У новой записи нет номера. Для существующей обновляем только её строку.
  const values = [title.trim(),kind,opens,closes,state]
  if (id) {
    await query('UPDATE rides SET title=$1,kind=$2,opens=$3,closes=$4,state=$5 WHERE id=$6', ...values,id)
  } else {
    await query('INSERT INTO rides(title,kind,opens,closes,state) VALUES($1,$2,$3,$4,$5)', ...values)
  }
  res.end()
})

app.post('/delete', async (req,res) => {
  await query('DELETE FROM rides WHERE id=$1', req.body.id)
  res.end()
})

app.use((err,req,res,next) => {
  console.error(err.message)
  res.status(400).send('Проверьте данные')
})
const port = process.env.PORT || 3000
app.listen(port,'127.0.0.1',() => console.log('http://127.0.0.1:' + port))
