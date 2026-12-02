# SnegPM — рабочая среда отдела

Веб-кабинет с **личным пространством** (заметки Obsidian-like + текущие дела) и **пространством отдела** (задачи, занятость, подключение к задачам). Вход через Active Directory (LDAP) или локального администратора.

## Состав

| Сервис | Порт | Описание |
|--------|------|----------|
| `web`  | 3030 | Next.js UI |
| `api`  | 4000 | NestJS API + LDAP |
| `db`   | 5432 | PostgreSQL |

Роли: `admin`, `rukovoditel`, `nachalnik`, `specialist`.

## Быстрый старт (Docker Desktop на Windows)

1. Установите [Docker Desktop](https://www.docker.com/products/docker-desktop/) и дождитесь статуса Running.
2. Скопируйте конфиг:

```powershell
cd C:\FFFM
Copy-Item .env.example .env
```

3. Поднимите стек:

```powershell
docker compose up -d --build
```

4. Откройте http://localhost:3030  

Локальная учётная запись администратора создаётся при первом запуске:

| Логин | Пароль | Роль |
|-------|--------|------|
| `admin` | задаётся в `.env` (`ADMIN_PASSWORD`) | админ |

Перед первым запуском обязательно смените `ADMIN_PASSWORD` в `.env`.

Остановка:

```powershell
docker compose down
```

Данные БД сохраняются в volume `postgres_data`.

## Active Directory (LDAP)

В `.env`:

```env
LDAP_ENABLED=true
LDAP_URL=ldaps://dc.example.local:636
LDAP_BASE_DN=OU=Users,DC=example,DC=local
LDAP_BIND_DN=CN=snegpm-bind,OU=Service Accounts,DC=example,DC=local
LDAP_BIND_PASSWORD=********
LDAP_SEARCH_FILTER=(&(objectClass=user)(sAMAccountName={{username}}))
LDAP_GROUP_ADMIN=SnegPM-Admin
LDAP_GROUP_RUCOVODITEL=SnegPM-Rukovoditel
LDAP_GROUP_NACHALNIK=SnegPM-Nachalnik
LDAP_GROUP_SPECIALIST=SnegPM-Specialist
```

Нужно от ИТ:

- bind-учётка с правом поиска пользователей;
- доступ с рабочего ПК до контроллера домена (389/636);
- группы AD; маппинг идёт по вхождению имени группы в `memberOf`.

После правки `.env`:

```powershell
docker compose up -d --force-recreate api
```

Локальный `admin` продолжает работать даже при включённом LDAP.

## Возможности

### Личное пространство
- Markdown-заметки (TipTap), автосохранение, ссылки `[[Название заметки]]`
- Личные дела с флагом «видно руководителю»

### Пространство отдела
- Руководитель/начальник назначает задачи и исполнителей
- Специалист видит задачи, **подключается** или **берёт в работу**
- Экран занятости: нагрузка по людям (dept + открытые личные)
- Дашборд «Мои дела»

Права на API: чужие личные заметки недоступны; руководитель видит только личные дела с `visibleToManagers=true` своего отдела.

## Бэкап PostgreSQL

```powershell
docker compose exec -T db pg_dump -U snegpm snegpm > backup_snegpm.sql
```

Восстановление:

```powershell
Get-Content backup_snegpm.sql | docker compose exec -T db psql -U snegpm snegpm
```

## Разработка без Docker (опционально)

Нужны Node 20+ и локальный PostgreSQL (или только `db` из compose).

```powershell
Copy-Item .env.example .env
# DATABASE_URL=postgresql://snegpm:snegpm_secret@localhost:5432/snegpm
docker compose up -d db
npm install
npm run build -w @snegpm/shared
npm run start:dev -w @snegpm/api
npm run dev -w @snegpm/web
```

## Расширение на другие отделы

В модели уже есть сущность `Department` и привязка пользователей. Сейчас сидится один отдел (`DEFAULT_DEPARTMENT_NAME`). Дальше: UI переключения отдела и админка создания отделов.

## Смена пароля админа

Задайте новые `ADMIN_USERNAME` / `ADMIN_PASSWORD` **до первого запуска** (сид создаёт админа один раз). Для смены у существующего админа обновите `passwordHash` в БД или пересоздайте volume (сотрёт данные):

```powershell
docker compose down -v
docker compose up -d --build
```
