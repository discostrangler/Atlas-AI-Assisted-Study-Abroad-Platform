from django.urls import path

from . import views

urlpatterns = [
    path("api/planning/overview", views.planning_overview),
    path("api/planning/current", views.current_plan),
    path("api/planning/generate", views.generate_plan),
    path("api/planning/save", views.save_plan),
    path("api/planning/assistant", views.planning_assistant),
    path("api/planning/export.ics", views.export_plan),
]
