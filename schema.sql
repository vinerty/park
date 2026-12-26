-- Пользователи и ключи входа. Пароли здесь хранятся в виде хешей.
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  login TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','user')),
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  uid INTEGER NOT NULL REFERENCES users(id),
  expires BIGINT NOT NULL
);

-- Время хранится в формате ЧЧ:ММ. Сервер проверяет его до записи.
CREATE TABLE IF NOT EXISTS rides (
  id INTEGER /*identity*/ PRIMARY KEY,
  title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 100),
  kind TEXT NOT NULL CHECK(kind IN ('Семейный','Экстремальный')),
  opens TEXT NOT NULL,
  closes TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('Работает','В ремонте')),
  CHECK(opens <> closes)
);

INSERT INTO users VALUES
(1,'admin','Олег','admin','6944c6f3232950b57ed873b86c42b045','672637c62010e9bdfc65a217300fd5e32d058297785d55641d69a48d11b8f992'),
(2,'user','Анна','user','3664f57f2cbbdbd953fe83ab827e3ab4','cbcd7066d05a73584dd8ba681000843ae48d8debaf5303ddf1c4cf6ed009f52a')
ON CONFLICT DO NOTHING;

-- Отметка защищает от повторного добавления примеров после удаления.
CREATE TABLE IF NOT EXISTS seed (version INTEGER PRIMARY KEY);
INSERT INTO rides(title,kind,opens,closes,state)
SELECT * FROM (
  SELECT 'Колесо обозрения' AS title,'Семейный' AS kind,'10:00' AS opens,'22:00' AS closes,'Работает' AS state
  UNION ALL SELECT 'Американские горки','Экстремальный','12:00','20:00','В ремонте'
  UNION ALL SELECT 'Карусель','Семейный','09:00','19:00','Работает'
  UNION ALL SELECT 'Башня падения','Экстремальный','13:00','23:00','Работает'
  UNION ALL SELECT 'Паровозик','Семейный','10:00','18:00','В ремонте'
) AS examples WHERE NOT EXISTS (SELECT 1 FROM seed);
INSERT INTO seed VALUES (1) ON CONFLICT DO NOTHING;
