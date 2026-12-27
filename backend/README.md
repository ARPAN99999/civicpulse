# CivicPulse Backend

Django 5.2 + Django REST Framework backend for CivicPulse, backed by PostgreSQL.

## Requirements

- Python 3.10+ (verified on 3.13)
- PostgreSQL

## Setup

1. Create and activate a virtual environment, then install dependencies:

   ```powershell
   python -m venv .venv
   .venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. Copy `.env.example` to `.env` and adjust the values for your environment
   (at minimum the PostgreSQL credentials).

3. Ensure the PostgreSQL database and user exist, then apply migrations:

   ```powershell
   python manage.py migrate
   ```

4. Optional: create an admin user for `/admin/`:

   ```powershell
   python manage.py createsuperuser
   ```

5. Start the development server:

   ```powershell
   python manage.py runserver
   ```

## Environment variables

| Variable               | Default                  | Description                                      |
| ---------------------- | ------------------------ | ------------------------------------------------ |
| `DJANGO_DEBUG`         | `True`                   | Set to `False` in production.                    |
| `DJANGO_SECRET_KEY`    | insecure dev key         | Required (non-placeholder) when `DEBUG=False`.   |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1`    | Comma-separated list of allowed hosts.           |
| `DJANGO_TIME_ZONE`     | `UTC`                    | Django `TIME_ZONE`.                              |
| `POSTGRES_DB`          | `civicpulse`             | PostgreSQL database name.                        |
| `POSTGRES_USER`        | `civicpulse`             | PostgreSQL user.                                 |
| `POSTGRES_PASSWORD`    | empty                    | PostgreSQL password.                             |
| `POSTGRES_HOST`        | `localhost`              | PostgreSQL host.                                 |
| `POSTGRES_PORT`        | `5432`                   | PostgreSQL port.                                 |

## Endpoints

| Method | Path           | Auth   | Description                                            |
| ------ | -------------- | ------ | ------------------------------------------------------ |
| `GET`  | `/api/health/` | Public | Returns `{"status": "ok", "service": "civicpulse-api"}`. |
| —      | `/admin/`      | Staff  | Django admin.                                          |

DRF defaults: `IsAuthenticated` permission, session/basic authentication,
and page-number pagination (20 items per page).

## Project layout

```text
backend/
├── manage.py
├── requirements.txt
├── .env.example
├── config/              # Project configuration
│   ├── settings.py      # Env-driven settings, PostgreSQL, DRF
│   ├── urls.py
│   ├── views.py         # Health check
│   ├── wsgi.py
│   └── asgi.py
└── accounts/            # Custom email-based User model
    ├── models.py        # User model and UserManager
    ├── admin.py
    ├── forms.py
    ├── tests.py
    └── migrations/0001_initial.py
```

## Tests

```powershell
python manage.py test
```

The `accounts` tests require a reachable PostgreSQL database (Django creates a
separate test database).
