"""Django settings for the migrated Atlas backend."""
from __future__ import annotations

import os
from pathlib import Path
from urllib.parse import unquote, urlparse

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent
load_dotenv(REPO_ROOT / ".env")


def _path_from_env(value: str | None, *, default: Path, root: Path) -> Path:
    raw_value = (value or "").strip()
    if not raw_value:
        return default.resolve()
    path = Path(raw_value).expanduser()
    if not path.is_absolute():
        path = (root / path).resolve()
    return path


def _sqlite_name_from_url(database_url: str) -> Path:
    prefix = "sqlite:///"
    raw_path = database_url[len(prefix):] if database_url.startswith(prefix) else str(BASE_DIR / "db.sqlite3")
    if raw_path.startswith("./"):
        return (REPO_ROOT / raw_path[2:]).resolve()
    return Path(raw_path).expanduser().resolve()


def _database_config_from_env() -> dict:
    database_url = (os.getenv("DJANGO_DATABASE_URL") or "").strip()
    if not database_url:
        return {
            "default": {
                "ENGINE": "django.db.backends.sqlite3",
                "NAME": BASE_DIR / "db.sqlite3",
            }
        }

    normalized = database_url
    if normalized.startswith("postgres://"):
        normalized = normalized.replace("postgres://", "postgresql://", 1)

    if normalized.startswith("postgresql+asyncpg://"):
        normalized = normalized.replace("postgresql+asyncpg://", "postgresql://", 1)

    if normalized.startswith("postgresql://"):
        parsed = urlparse(normalized)
        return {
            "default": {
                "ENGINE": "django.db.backends.postgresql",
                "NAME": parsed.path.lstrip("/") or "postgres",
                "USER": unquote(parsed.username or ""),
                "PASSWORD": unquote(parsed.password or ""),
                "HOST": parsed.hostname or "",
                "PORT": parsed.port or "",
            }
        }

    if normalized.startswith("sqlite:///"):
        return {
            "default": {
                "ENGINE": "django.db.backends.sqlite3",
                "NAME": _sqlite_name_from_url(normalized),
            }
        }

    raise ValueError(f"Unsupported DATABASE_URL for Django backend: {database_url}")

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "atlas-django-dev-secret-key")
DEBUG = os.getenv("DEBUG", "true").lower() == "true"

_default_hosts = "127.0.0.1,localhost,testserver"
ALLOWED_HOSTS = [h.strip() for h in os.getenv("ALLOWED_HOSTS", _default_hosts).split(",") if h.strip()]

_default_csrf = "http://127.0.0.1:5173,http://localhost:5173"
CSRF_TRUSTED_ORIGINS = [o.strip() for o in os.getenv("CSRF_TRUSTED_ORIGINS", _default_csrf).split(",") if o.strip()]

CORS_ALLOWED_ORIGINS = [o.strip() for o in os.getenv("CORS_ALLOWED_ORIGINS", _default_csrf).split(",") if o.strip()]
CORS_ALLOW_CREDENTIALS = True

if not DEBUG:
    SESSION_COOKIE_SAMESITE = "None"
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SAMESITE = "None"
    CSRF_COOKIE_SECURE = True

APP_NAME = "Atlas Abroad"
APP_TAGLINE = "Intelligent Study-Abroad Planning & Tracking Platform"
DEMO_USER_ID = int(os.getenv("DEMO_USER_ID", "1"))
FRONTEND_APP_URL = os.getenv("FRONTEND_APP_URL", "http://127.0.0.1:5173")
ALLOW_FIRST_LOGIN_CLAIM = os.getenv("ALLOW_FIRST_LOGIN_CLAIM", "false").lower() == "true"
UPLOAD_ROOT = _path_from_env(os.getenv("UPLOAD_DIR"), default=REPO_ROOT / "uploads", root=REPO_ROOT)
UPLOAD_ROOT.mkdir(parents=True, exist_ok=True)

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "apps.accounts.apps.AccountsConfig",
    "apps.tracking.apps.TrackingConfig",
    "apps.planning.apps.PlanningConfig",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "apps.accounts.middleware.SessionFromAuthHeaderMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

DATABASES = _database_config_from_env()

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "America/New_York"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATICFILES_DIRS = [BASE_DIR / "static"]
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_STORAGE = "whitenoise.storage.CompressedManifestStaticFilesStorage"

MEDIA_URL = "/uploads/"
MEDIA_ROOT = UPLOAD_ROOT

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
