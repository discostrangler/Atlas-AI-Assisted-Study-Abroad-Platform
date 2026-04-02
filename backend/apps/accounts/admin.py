from django.contrib import admin

from .models import AccountProfile, RecruiterApplicationDetail, RecruiterProfile, StudentProfile

admin.site.register(AccountProfile)
admin.site.register(StudentProfile)
admin.site.register(RecruiterProfile)
admin.site.register(RecruiterApplicationDetail)
