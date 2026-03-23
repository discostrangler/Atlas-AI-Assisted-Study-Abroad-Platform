from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from . import views

urlpatterns = [
    path("admin/", admin.site.urls),
    path("", views.home),
    path("healthz", views.healthz),
    path("", include("apps.accounts.urls")),
    path("", include("apps.planning.urls")),
    path("", include("apps.tracking.urls")),
    path("tabs/<slug:slug>", views.tab_page),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
